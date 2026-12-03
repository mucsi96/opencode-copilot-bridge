import type { Mcp } from "@opencode/plugin"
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

/**
 * Plain data rather than `Mcp.LocalConfig`/`Mcp.RemoteConfig` instances, so the plugin needs nothing from
 * `@opencode/plugin` at runtime. OpenCode decodes the config with its own schema.
 */
function toServerConfig(server: McpServer): Mcp.ServerConfig {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  return server.type === "local" ? { ...server, command: [...server.command] } : { ...server }
}
