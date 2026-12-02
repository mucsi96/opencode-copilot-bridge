import { Mcp } from "@opencode/plugin"
import type { McpServer } from "../discovery/model.ts"
import type { FeatureContext, FeatureHandle } from "../host.ts"

/** MCP servers from VS Code and the Copilot CLI; servers already configured in OpenCode win. */
export async function registerMcpServers({ host, store }: FeatureContext): Promise<FeatureHandle> {
  await host.mcp.transform((editor) => {
    for (const [name, server] of store.current.mcpServers) {
      if (editor.get(name)) continue
      editor.set(name, toServerConfig(server))
    }
  })
  return { reload: () => host.mcp.reload() }
}

function toServerConfig(server: McpServer): Mcp.ServerConfig {
  return server.type === "local"
    ? new Mcp.LocalConfig({ ...server, command: [...server.command] })
    : new Mcp.RemoteConfig(server)
}
