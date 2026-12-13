import "server-only";
import { buildGroundedMessages, citationsFrom, type GroundedMessage, type PromptChunk } from "@/lib/ai-prompt";
import type { Viewer } from "../auth/viewer";
import { requireAccount } from "../auth/viewer";
import { AppError } from "../errors";
import { searchChunks } from "../repositories/chunks";
import { priorMessages, releaseQuestion, reserveQuestion, saveAssistantMessage } from "../repositories/chat";
import { findUserById } from "../repositories/users";
import { embedTexts, llmConfigured, streamChat, type LlmMessage } from "./llm";

export type ChatInput = {
  sessionId: string | null;
  message: string;
  domainId: string | null;
};

function encodeEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function chatResponse(viewer: Viewer, input: ChatInput, signal: AbortSignal): Promise<Response> {
  requireAccount(viewer);
  const user = await findUserById(viewer.userId);
  if (!user || user.status !== "active") throw new AppError(401, "请先登录");
  if (user.role !== "owner" && user.role !== "member") throw new AppError(403, "需要主人权限");
  if (!llmConfigured()) throw new AppError(503, "尚未配置大模型接口");
  const reserved = await reserveQuestion({ user, sessionId: input.sessionId, message: input.message });
  const audience: Viewer =
    user.role === "owner"
      ? { role: "owner", userId: user.id, name: user.name, email: user.email }
      : { role: "member", userId: user.id, name: user.name, email: user.email };

  let turns: Array<GroundedMessage | LlmMessage> | null = null;
  let citations: ReturnType<typeof citationsFrom> = [];

  try {
    let queryVector: number[] | null = null;
    try {
      const embedded = await embedTexts([input.message]);
      queryVector = embedded?.[0] ?? null;
    } catch (error: unknown) {
      console.error("query embed failed", error instanceof Error ? error.message : "error");
    }
    const found = await searchChunks(audience, input.message, {
      domainId: input.domainId,
      limit: 6,
      queryVector,
    });
    const prompts: PromptChunk[] = found.map((chunk) => ({
      noteId: chunk.noteId,
      title: chunk.title,
      slug: chunk.slug,
      headingPath: chunk.headingPath,
      content: chunk.content,
    }));
    citations = citationsFrom(prompts);
    const history = await priorMessages(user.id, reserved.sessionId, reserved.messageId);
    const grounded = buildGroundedMessages(input.message, prompts);
    const system = grounded[0];
    const question = grounded[1];
    if (!system || !question) throw new AppError(500, "服务器出错了");
    turns = [system, ...history, question];
  } catch (error: unknown) {
    try {
      await releaseQuestion(reserved.messageId);
    } catch (releaseError: unknown) {
      console.error("quota release failed", releaseError instanceof Error ? releaseError.message : "error");
    }
    throw error;
  }

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(encodeEvent(event, data));
      let produced = false;
      try {
        send("meta", { sessionId: reserved.sessionId, remaining: reserved.remaining, citations });
        let full = "";
        for await (const token of streamChat(turns!, signal)) {
          produced = true;
          full += token;
          send("token", { text: token });
        }
        await saveAssistantMessage({
          userId: user.id,
          sessionId: reserved.sessionId,
          content: full,
          citations,
        });
        send("done", {});
        controller.close();
      } catch (error: unknown) {
        if (!produced) {
          try {
            await releaseQuestion(reserved.messageId);
          } catch (releaseError: unknown) {
            console.error("quota release failed", releaseError instanceof Error ? releaseError.message : "error");
          }
        }
        const message = error instanceof AppError ? error.message : "回答生成失败";
        send("error", { message });
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}
