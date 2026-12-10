import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { EMBEDDING_DIM } from "../src/lib/vector";

const port = Number(process.env.MOCK_LLM_PORT ?? "44099");

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function vectorFor(text: string): number[] {
  const hash = createHash("sha256").update(text).digest();
  let seed = hash.readUInt32BE(0);
  const values: number[] = [];
  for (let index = 0; index < EMBEDDING_DIM; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    values.push((seed % 2000) / 1000 - 1);
  }
  return values;
}

function answerFrom(messages: unknown): string {
  if (!Array.isArray(messages)) return "当前知识库未记录该内容";
  const system = messages.find((item) => item && typeof item === "object" && "role" in item && item.role === "system");
  const content = system && typeof system === "object" && "content" in system && typeof system.content === "string" ? system.content : "";
  if (!content.includes("正文:") || content.includes("没有检索到相关笔记")) return "当前知识库未记录该内容";
  const start = content.indexOf("知识库片段：");
  return start >= 0 ? content.slice(start) : "当前知识库未记录该内容";
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(payload) });
  response.end(payload);
}

const server = createServer((request, response) => {
  void (async () => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const raw = await readBody(request);
    const body: unknown = raw ? JSON.parse(raw) : {};
    if (url.pathname.endsWith("/embeddings")) {
      const input = body && typeof body === "object" && "input" in body ? body.input : [];
      const texts = Array.isArray(input) ? input.filter((item): item is string => typeof item === "string") : [];
      sendJson(response, 200, {
        data: texts.map((text, index) => ({ index, embedding: vectorFor(text) })),
      });
      return;
    }
    if (url.pathname.endsWith("/chat/completions")) {
      const messages = body && typeof body === "object" && "messages" in body ? body.messages : [];
      const answer = answerFrom(messages);
      response.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store" });
      const size = 24;
      for (let index = 0; index < answer.length; index += size) {
        const piece = answer.slice(index, index + size);
        response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
      }
      response.write("data: [DONE]\n\n");
      response.end();
      return;
    }
    sendJson(response, 404, { error: "not found" });
  })().catch(() => {
    if (!response.headersSent) sendJson(response, 400, { error: "bad request" });
    else response.end();
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`mock llm listening on ${port}`);
});
