import { ZodError } from "zod";
import { AppError } from "./errors";

export function jsonError(status: number, message: string): Response {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}

export function jsonOk(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const hostHeader = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new AppError(403, "请求来源无效");
    }
    if (!hostHeader || originHost !== hostHeader) throw new AppError(403, "请求来源无效");
    return;
  }
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return;
  const cookie = request.headers.get("cookie") ?? "";
  if (cookie.includes("kb_session=")) throw new AppError(403, "请求来源无效");
}

type RouteContext = { params: Promise<Record<string, string>> };

export function api(
  handler: (request: Request, context: RouteContext) => Promise<Response>,
): (request: Request, context: RouteContext) => Promise<Response> {
  return async (request, context) => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") assertSameOrigin(request);
      return await handler(request, context);
    } catch (error) {
      if (error instanceof AppError) return jsonError(error.status, error.message);
      if (error instanceof ZodError) {
        return jsonError(400, error.issues[0]?.message ?? "输入无效");
      }
      console.error(error);
      return jsonError(500, "服务器出错了");
    }
  };
}
