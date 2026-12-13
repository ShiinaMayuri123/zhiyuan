export type McpSnippets = {
  claudeCode: string;
  cursor: string;
};

export function mcpClientSnippets(origin: string, apiKey: string): McpSnippets {
  const url = `${origin.replace(/\/$/, "")}/api/mcp`;
  const claudeCode = {
    mcpServers: {
      zhiyuan: {
        type: "http",
        url,
        headers: { Authorization: `Bearer ${apiKey}` },
      },
    },
  };
  const cursor = {
    mcpServers: {
      zhiyuan: {
        url,
        headers: { Authorization: `Bearer ${apiKey}` },
      },
    },
  };
  return {
    claudeCode: JSON.stringify(claudeCode, null, 2),
    cursor: JSON.stringify(cursor, null, 2),
  };
}
