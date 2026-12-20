import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createAppRuntime } from '../core/runtime.js';
import { RECIPES } from '../recipes/index.js';
import { createStudioMcpServer } from './mcp-server.js';

async function main(): Promise<void> {
  // stdout belongs to the JSON-RPC transport, including during successful paid calls.
  process.env.LOG_SILENT = '1';
  const runtime = createAppRuntime();
  const recipesOnly = process.argv.includes('--recipes');
  const mcpServer = createStudioMcpServer(runtime, {
    channel: 'open_dev',
    ...(recipesOnly && {
      enabledTools: new Set(RECIPES.map(recipe => recipe.mcpName)),
      serverName: 'unitcostlab-recipes-studio',
    }),
  });
  const transport = new StdioServerTransport();

  const shutdown = async () => {
    try {
      await mcpServer.close();
    } finally {
      runtime.close();
    }
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());

  await mcpServer.connect(transport);
}

main().catch((err) => {
  process.stderr.write(`[mcp-stdio] Fatal: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
