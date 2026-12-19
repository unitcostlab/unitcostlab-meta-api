import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createAppRuntime } from '../core/runtime.js';
import { createStudioMcpServer } from './mcp-server.js';

async function main(): Promise<void> {
  const runtime = createAppRuntime();
  const mcpServer = createStudioMcpServer(runtime, { channel: 'open_dev' });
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
