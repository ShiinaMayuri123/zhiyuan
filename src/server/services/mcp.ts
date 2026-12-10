import "server-only";
import { z } from "zod";
import type { OwnerViewer } from "../auth/viewer";
import { AppError } from "../errors";
import type { ApiKeyAuth } from "../repositories/access";
import { ownerViewerOf } from "../repositories/access";
import { searchChunks } from "../repositories/chunks";
import { findDomainIdBySlug } from "../repositories/domains";
import { createMcpDraft, getOwnedNote, listNotesForOwner } from "../repositories/notes";
import { requireActiveOwner } from "../repositories/users";
import { embedTexts } from "./llm";

type RpcId = string | number | null;

type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

const draftArgs = z.object({
  title: z.string().trim().min(1, "请填写标题").max(120),
  content: z.string().max(200_000).optional(),
  domainSlug: z.string().trim().min(1).max(80).optional(),
});

export function parseCreateDraftArgs(raw: unknown): { title: string; content: string; domainSlug: string | null } {
  const record: Record<string, unknown> = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [key, value] of Object.entries(raw)) {
      if (key === "is_published" || key === "isPublished" || key === "published" || key === "status") continue;
      record[key] = value;
    }
  }
  const parsed = draftArgs.parse(record);
  return { title: parsed.title, content: parsed.content ?? "", domainSlug: parsed.domainSlug ?? null };
}

function textResult(text: string, isError = false): ToolResult {
  return { content: [{ type: "text", text }], isError: isError || undefined };
}

function rpcError(id: RpcId, code: number, message: string): unknown {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function rpcResult(id: RpcId, result: unknown): unknown {
  return { jsonrpc: "2.0", id, result };
}

function asRequest(value: unknown): { id: RpcId | undefined; method: string; params: unknown } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!("method" in value) || typeof value.method !== "string") return null;
  const id = "id" in value ? value.id : undefined;
  if (id !== undefined && id !== null && typeof id !== "string" && typeof id !== "number") return null;
  return { id: id as RpcId | undefined, method: value.method, params: "params" in value ? value.params : {} };
}

async function ownerViewer(): Promise<OwnerViewer> {
  return ownerViewerOf(await requireActiveOwner());
}

async function searchTool(query: string, limit: number): Promise<ToolResult> {
  const owner = await ownerViewer();
  let queryVector: number[] | null = null;
  try {
    const embedded = await embedTexts([query]);
    queryVector = embedded?.[0] ?? null;
  } catch (error: unknown) {
    console.error("mcp embed failed", error instanceof Error ? error.message : "error");
  }
  const hits = await searchChunks(owner, query, { domainId: null, limit, queryVector });
  const notes = hits.map((hit) => ({
    title: hit.title,
    slug: hit.slug,
    heading: hit.headingPath,
    excerpt: hit.content.slice(0, 280),
  }));
  return textResult(JSON.stringify({ notes }));
}

async function callTool(auth: ApiKeyAuth, name: string, args: unknown): Promise<ToolResult> {
  if (name === "search_notes") {
    const parsed = z.object({
      query: z.string().trim().min(1).max(500),
      limit: z.number().int().min(1).max(20).optional(),
    }).parse(args ?? {});
    return searchTool(parsed.query, parsed.limit ?? 6);
  }
  if (name === "get_note") {
    const parsed = z
      .object({
        slug: z.string().trim().min(1).max(80).optional(),
        title: z.string().trim().min(1).max(120).optional(),
      })
      .parse(args ?? {});
    if (!parsed.slug && !parsed.title) return textResult("需要 slug 或 title", true);
    const note = await getOwnedNote(await ownerViewer(), parsed);
    if (!note) return textResult("没有找到这篇文章", true);
    return textResult(JSON.stringify({
      title: note.title,
      slug: note.slug,
      status: note.status,
      excerpt: note.excerpt,
      content: note.content,
    }));
  }
  if (name === "list_notes") {
    const parsed = z
      .object({
        domainSlug: z.string().trim().min(1).max(80).optional(),
        status: z.enum(["draft", "published", "all"]).optional(),
      })
      .parse(args ?? {});
    const notes = await listNotesForOwner(await ownerViewer(), {
      status: parsed.status ?? "all",
      domainSlug: parsed.domainSlug ?? null,
    });
    return textResult(JSON.stringify({ notes }));
  }
  if (name === "create_draft") {
    if (auth.scope !== "read_write_draft") return textResult("这把密钥只能读取，不能新建草稿", true);
    const parsed = parseCreateDraftArgs(args ?? {});
    const owner = await ownerViewer();
    const domainId = parsed.domainSlug ? await findDomainIdBySlug(owner, parsed.domainSlug) : null;
    if (parsed.domainSlug && !domainId) return textResult("领域不存在", true);
    const note = await createMcpDraft(owner, { title: parsed.title, content: parsed.content, domainId });
    return textResult(JSON.stringify({ id: note.id, title: note.title, slug: note.slug, status: note.status }));
  }
  return textResult(`未知工具 ${name}`, true);
}

const tools = [
  {
    name: "search_notes",
    description: "搜索主人的公开笔记和私密草稿，混合关键词与向量。Search public and private notes.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
      required: ["query"],
    },
  },
  {
    name: "get_note",
    description: "按 slug 或标题读取一篇笔记全文，包含私密草稿。Read one note, including drafts.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string" },
        title: { type: "string" },
      },
    },
  },
  {
    name: "list_notes",
    description: "按领域或公开状态列出笔记。List notes by domain or status.",
    inputSchema: {
      type: "object",
      properties: {
        domainSlug: { type: "string" },
        status: { type: "string", enum: ["draft", "published", "all"] },
      },
    },
  },
  {
    name: "create_draft",
    description: "新建一篇私密草稿。服务端强制不公开，并忽略客户端的发布字段。Creates a private draft and never publishes it.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        content: { type: "string" },
        domainSlug: { type: "string" },
      },
      required: ["title"],
    },
  },
];

export async function handleMcpMessage(auth: ApiKeyAuth, message: unknown): Promise<unknown | null> {
  const request = asRequest(message);
  if (!request) return rpcError(null, -32600, "Invalid Request");
  const { id, method, params } = request;
  if (id === undefined) return null;
  if (method === "initialize") {
    const requested =
      params && typeof params === "object" && "protocolVersion" in params && typeof params.protocolVersion === "string"
        ? params.protocolVersion
        : "2025-03-26";
    const protocolVersion = /^202\d-\d{2}-\d{2}$/.test(requested) ? requested : "2025-03-26";
    return rpcResult(id, {
      protocolVersion,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "zhiyuan", version: "0.3.0" },
    });
  }
  if (method === "ping") return rpcResult(id, {});
  if (method === "tools/list") return rpcResult(id, { tools });
  if (method === "tools/call") {
    const name = params && typeof params === "object" && "name" in params && typeof params.name === "string" ? params.name : "";
    const args = params && typeof params === "object" && "arguments" in params ? params.arguments : {};
    if (!name) return rpcError(id, -32602, "Invalid params");
    try {
      const result = await callTool(auth, name, args);
      return rpcResult(id, result);
    } catch (error) {
      if (error instanceof z.ZodError) return rpcResult(id, textResult(error.issues[0]?.message ?? "参数无效", true));
      if (error instanceof AppError) return rpcResult(id, textResult(error.message, true));
      console.error(error);
      return rpcResult(id, textResult("服务器出错了", true));
    }
  }
  return rpcError(id, -32601, "Method not found");
}

export async function handleMcpBody(auth: ApiKeyAuth, body: unknown): Promise<unknown | null> {
  if (Array.isArray(body)) {
    const results: unknown[] = [];
    for (const item of body) {
      const result = await handleMcpMessage(auth, item);
      if (result !== null) results.push(result);
    }
    return results.length > 0 ? results : null;
  }
  return handleMcpMessage(auth, body);
}
