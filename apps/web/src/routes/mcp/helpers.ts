/** The public MCP endpoint (`apps/api/src/mcp/`). Kept in step with `ard.json`, `llms.txt` and `infra/mcp/server.json`. */
export const MCP_URL = 'https://carsua.app/api/mcp'

/** Page sections: `mcp.<id>.h` is the heading. */
export const MCP_SECTIONS = ['connect', 'tools', 'examples', 'limits'] as const

/** Tool names as the server lists them (`apps/api/src/mcp/tools.ts` `TOOL_NAMES`); the text is `mcp.tool.<name>`. */
export const MCP_TOOLS = [
  'search_knowledge',
  'similar_models',
  'registry_stats',
  'wanted_stats',
  'auction_stats',
  'ownership_stats',
  'theft_stats',
  'auction_prices',
  'catalog_makes',
  'catalog_model'
] as const

export const MCP_EXAMPLE_COUNT = 6
export const MCP_LIMIT_COUNT = 5

/** `snippet` is a command or config to paste; clients that only need clicks in a settings screen have none. */
export type McpClient = { id: string; snippet?: string }

const JSON_URL = JSON.stringify({ mcpServers: { carsua: { url: MCP_URL } } }, null, 2)

export const MCP_CLIENTS: readonly McpClient[] = [
  { id: 'claudeAi', snippet: MCP_URL },
  { id: 'claudeCode', snippet: `claude mcp add --transport http carsua ${MCP_URL}` },
  { id: 'chatgpt', snippet: MCP_URL },
  { id: 'cursor', snippet: JSON_URL },
  { id: 'vscode', snippet: JSON.stringify({ servers: { carsua: { type: 'http', url: MCP_URL } } }, null, 2) },
  {
    id: 'curl',
    snippet:
      `curl -s ${MCP_URL} \\\n` +
      `  -H 'Content-Type: application/json' \\\n` +
      `  -H 'Accept: application/json, text/event-stream' \\\n` +
      `  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`
  }
]
