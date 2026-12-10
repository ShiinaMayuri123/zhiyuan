import { randomUUID } from "node:crypto";
import { clientKey, consumeRateLimit } from "@/server/auth/rate-limit";
import { authenticateApiKey } from "@/server/repositories/access";
import { handleMcpBody } from "@/server/services/mcp";

export const maxDuration = 120;

function rpcTooMany(): Response {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32029, message: "请求过多，请稍后再试" } },
    { status: 429, headers: { "cache-control": "no-store" } },
  );
}

function sessionId(request: Request): string {
  const incoming = request.headers.get("mcp-session-id") ?? "";
  if (/^[A-Za-z0-9-]{8,80}$/.test(incoming)) return incoming;
  return randomUUID();
}

function rpcUnauthorized(): Response {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message: "API key 无效" } },
    { status: 401, headers: { "cache-control": "no-store" } },
  );
}

function wantsSse(request: Request): boolean {
  return (request.headers.get("accept") ?? "").includes("text/event-stream");
}

function respond(request: Request, body: unknown, session: string): Response {
  const headers = {
    "cache-control": "no-store",
    "mcp-session-id": session,
  };
  if (wantsSse(request)) {
    const payload = Array.isArray(body) ? body : [body];
    const stream = payload.map((item) => `event: message\ndata: ${JSON.stringify(item)}\n\n`).join("");
    return new Response(stream, {
      headers: { ...headers, "content-type": "text/event-stream; charset=utf-8", "x-accel-buffering": "no" },
    });
  }
  return Response.json(body, { headers: { ...headers, "content-type": "application/json; charset=utf-8" } });
}

export async function POST(request: Request): Promise<Response> {
  const ip = clientKey(request);
  if (!consumeRateLimit(`mcp:ip:${ip}`, 120, 60_000)) return rpcTooMany();
  const auth = await authenticateApiKey(request.headers.get("authorization"));
  if (!auth) return rpcUnauthorized();
  if (!consumeRateLimit(`mcp:key:${auth.id}`, 60, 60_000)) return rpcTooMany();
  const session = sessionId(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return respond(request, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, session);
  }
  try {
    const result = await handleMcpBody(auth, body);
    if (result === null) return new Response(null, { status: 202, headers: { "mcp-session-id": session } });
    return respond(request, result, session);
  } catch (error) {
    console.error(error);
    return respond(request, { jsonrpc: "2.0", id: null, error: { code: -32603, message: "服务器出错了" } }, session);
  }
}

export async function GET(request: Request): Promise<Response> {
  const auth = await authenticateApiKey(request.headers.get("authorization"));
  if (!auth) return rpcUnauthorized();
  const session = sessionId(request);
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(`: connected\n\n`));
      timer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          if (timer) clearInterval(timer);
        }
      }, 15000);
      request.signal.addEventListener("abort", () => {
        if (timer) clearInterval(timer);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    cancel() {
      if (timer) clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      "mcp-session-id": session,
      "x-accel-buffering": "no",
    },
  });
}
