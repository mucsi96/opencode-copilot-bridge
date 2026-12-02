import { Mcp } from "@opencode/plugin"
import { afterEach, describe, expect, it } from "vitest"
import { cleanUp, startWithFiles } from "./support/environment.ts"

afterEach(cleanUp)

describe("MCP servers", () => {
  it("reads VS Code's .vscode/mcp.json, comments and all", async () => {
    const { openCode, workspace } = await startWithFiles({
      workspace: {
        ".vscode/mcp.json": `{
          // Local tools
          "servers": {
            "files": { "type": "stdio", "command": "npx", "args": ["server", "\${workspaceFolder}"], "env": { "DEBUG": "1" } },
            "docs": { "type": "http", "url": "https://docs.example.com/mcp", "headers": { "X-Team": "web" } },
          },
        }`,
      },
    })

    expect(openCode.mcpServers()).toEqual({
      files: { type: "local", command: ["npx", "server", workspace], environment: { DEBUG: "1" } },
      docs: { type: "remote", url: "https://docs.example.com/mcp", headers: { "X-Team": "web" } },
    })
  })

  it("reads the Copilot CLI's ~/.copilot/mcp-config.json", async () => {
    const { openCode } = await startWithFiles({
      home: {
        ".copilot/mcp-config.json": JSON.stringify({
          mcpServers: { github: { type: "http", url: "https://api.githubcopilot.com/mcp/" } },
        }),
      },
    })

    expect(openCode.mcpServers()).toEqual({ github: { type: "remote", url: "https://api.githubcopilot.com/mcp/" } })
  })

  it("prefers the project server when both define the same name", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".vscode/mcp.json": JSON.stringify({ servers: { docs: { url: "https://project", type: "http" } } }) },
      home: { ".copilot/mcp-config.json": JSON.stringify({ mcpServers: { docs: { url: "https://user", type: "http" } } }) },
    })

    expect(openCode.mcpServers()).toEqual({ docs: { type: "remote", url: "https://project" } })
  })

  it("fills environment variables and warns about missing ones", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: {
        ".vscode/mcp.json": JSON.stringify({
          servers: {
            api: { type: "http", url: "https://api", headers: { Authorization: "Bearer ${env:TOKEN}", Team: "${env:TEAM}" } },
          },
        }),
      },
      env: { TOKEN: "secret" },
    })

    expect(openCode.mcpServers()).toEqual({
      api: { type: "remote", url: "https://api", headers: { Authorization: "Bearer secret", Team: "${env:TEAM}" } },
    })
    expect(warnings).toEqual(['MCP server "api": ${env:TEAM} is not set'])
  })

  it("fills ${input:...} from options, then the environment, then the input's default", async () => {
    const config = JSON.stringify({
      inputs: [{ id: "region", type: "promptString", default: "eu" }],
      servers: {
        a: { command: "tool", args: ["${input:key}"] },
        b: { command: "tool", args: ["${input:other-key}"] },
        c: { command: "tool", args: ["${input:region}"] },
      },
    })
    const { openCode } = await startWithFiles({
      workspace: { ".vscode/mcp.json": config },
      options: { inputs: { key: "from-options" } },
      env: { COPILOT_BRIDGE_INPUT_OTHER_KEY: "from-env" },
    })

    const commands = Object.values(openCode.mcpServers()).map((server) => server.type === "local" && server.command)
    expect(commands).toEqual([
      ["tool", "from-options"],
      ["tool", "from-env"],
      ["tool", "eu"],
    ])
  })

  it("skips a server whose input has no value, since there is nobody to prompt", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: { ".vscode/mcp.json": JSON.stringify({ servers: { api: { command: "tool", args: ["${input:key}"] } } }) },
    })

    expect(openCode.mcpServers()).toEqual({})
    expect(warnings).toEqual([
      'Skipped MCP server "api" in .vscode/mcp.json: no value for ${input:key} (set it in the plugin\'s "inputs" option)',
    ])
  })

  it("keeps servers already configured in OpenCode", async () => {
    const existing = new Mcp.RemoteConfig({ type: "remote", url: "https://mine" })
    const { openCode } = await startWithFiles({
      workspace: { ".vscode/mcp.json": JSON.stringify({ servers: { docs: { type: "http", url: "https://copilot" } } }) },
      mcpServers: { docs: existing },
    })

    expect(openCode.mcpServers()).toEqual({ docs: existing })
  })

  it("reports a broken config file", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: { ".vscode/mcp.json": "{ not json" },
    })

    expect(openCode.mcpServers()).toEqual({})
    expect(warnings).toEqual([expect.stringMatching(/^Skipped \.vscode\/mcp\.json: /)])
  })
})
