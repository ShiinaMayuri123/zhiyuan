import "server-only";
import { EMBEDDING_DIM } from "@/lib/vector";
import type { GroundedMessage } from "@/lib/ai-prompt";
import { AppError } from "../errors";
import { getEnv } from "../env";

export type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

export function llmConfigured(): boolean {
  return getEnv().LLM_API_KEY.trim().length > 0;
}

function endpoint(path: string): string {
  return `${getEnv().LLM_BASE_URL.replace(/\/$/, "")}${path}`;
}

function authHeaders(): HeadersInit {
  return {
    "content-type": "application/json",
    authorization: `Bearer ${getEnv().LLM_API_KEY}`,
  };
}

function numberArray(value: unknown): number[] | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "number" && Number.isFinite(item))) return null;
  return value;
}

export async function embedTexts(texts: string[]): Promise<number[][] | null> {
  if (!llmConfigured()) return null;
  if (texts.length === 0) return [];
  const response = await fetch(endpoint("/embeddings"), {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ model: getEnv().EMBEDDING_MODEL, input: texts }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new AppError(502, "向量接口暂时不可用");
  const body: unknown = await response.json().catch(() => null);
  if (!body || typeof body !== "object" || !("data" in body) || !Array.isArray(body.data)) {
    throw new AppError(502, "向量接口返回无法解析");
  }
  const vectors: Array<number[] | undefined> = new Array(texts.length);
  for (const item of body.data) {
    if (!item || typeof item !== "object" || !("index" in item) || !("embedding" in item)) continue;
    const index = item.index;
    const embedding = numberArray(item.embedding);
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= texts.length || !embedding) continue;
    vectors[index] = embedding;
  }
  const ready = vectors.filter((vector): vector is number[] => Array.isArray(vector));
  if (ready.length !== texts.length) throw new AppError(502, "向量接口返回不完整");
  for (const vector of ready) {
    if (vector.length !== EMBEDDING_DIM) throw new AppError(502, "向量维度不是 1536");
  }
  return ready;
}

function deltaText(payload: unknown): string {
  if (!payload || typeof payload !== "object" || !("choices" in payload) || !Array.isArray(payload.choices)) return "";
  const choice: unknown = payload.choices[0];
  if (!choice || typeof choice !== "object") return "";
  const carrier = "delta" in choice ? choice.delta : "message" in choice ? choice.message : null;
  if (!carrier || typeof carrier !== "object" || !("content" in carrier)) return "";
  return typeof carrier.content === "string" ? carrier.content : "";
}

export async function* streamChat(messages: Array<GroundedMessage | LlmMessage>, signal: AbortSignal): AsyncGenerator<string> {
  if (!llmConfigured()) throw new AppError(503, "尚未配置大模型接口");
  const response = await fetch(endpoint("/chat/completions"), {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      model: getEnv().CHAT_MODEL,
      messages,
      stream: true,
      temperature: 0.2,
    }),
    signal,
  });
  if (!response.ok) throw new AppError(502, "大模型接口暂时不可用");
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text/event-stream")) {
    const body: unknown = await response.json().catch(() => null);
    const text = deltaText(body);
    if (text) yield text;
    return;
  }
  const reader = response.body?.getReader();
  if (!reader) throw new AppError(502, "大模型接口暂时不可用");
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const text = deltaText(JSON.parse(data) as unknown);
        if (text) yield text;
      } catch {
        continue;
      }
    }
  }
}
