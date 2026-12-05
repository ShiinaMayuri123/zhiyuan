import assert from "node:assert/strict";
import test from "node:test";
import { mcpClientSnippets } from "./mcp-config";

test("client snippets point at the streamable HTTP endpoint", () => {
  const snippets = mcpClientSnippets("https://kb.example/", "kb_live_example");
  const claude: unknown = JSON.parse(snippets.claudeCode);
  const cursor: unknown = JSON.parse(snippets.cursor);
  assert.equal(readUrl(claude), "https://kb.example/api/mcp");
  assert.equal(readUrl(cursor), "https://kb.example/api/mcp");
  assert.equal(readAuthorization(claude), "Bearer kb_live_example");
  assert.equal(readAuthorization(cursor), "Bearer kb_live_example");
  assert.match(snippets.claudeCode, /"type": "http"/);
});

function readUrl(value: unknown): string {
  const server = serverOf(value);
  return server && typeof server.url === "string" ? server.url : "";
}

function readAuthorization(value: unknown): string {
  const server = serverOf(value);
  const headers = server && "headers" in server ? server.headers : null;
  if (!headers || typeof headers !== "object" || !("Authorization" in headers)) return "";
  return typeof headers.Authorization === "string" ? headers.Authorization : "";
}

function serverOf(value: unknown): { url?: unknown; headers?: unknown } | null {
  if (!value || typeof value !== "object" || !("mcpServers" in value)) return null;
  const servers = value.mcpServers;
  if (!servers || typeof servers !== "object" || !("zhiyuan" in servers)) return null;
  const server = servers.zhiyuan;
  if (!server || typeof server !== "object") return null;
  return server;
}
