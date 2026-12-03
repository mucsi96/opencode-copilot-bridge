import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { defaultLogFile, fileDiagnostics } from "../src/shared/diagnostics.ts"
import { cleanUp, startWithFiles } from "./support/environment.ts"

afterEach(cleanUp)

const agentFile = (description: string) => `---\ndescription: ${description}\n---\nBody.`

describe("where configuration is found", () => {
  it("searches parent folders up to the Git root, nearest first", async () => {
    const { openCode } = await startWithFiles({
      parent: {
        ".git/HEAD": "ref: refs/heads/main",
        ".github/copilot-instructions.md": "Root rules.",
        ".github/agents/reviewer.agent.md": agentFile("Root reviewer"),
        ".github/agents/root-only.agent.md": agentFile("Only at the root"),
      },
      workspace: { ".github/agents/reviewer.agent.md": agentFile("Package reviewer") },
    })

    expect(await openCode.systemPrompt()).toContain("Root rules.")
    expect(openCode.agent("reviewer")).toMatchObject({ description: "Package reviewer" })
    expect(openCode.agent("root-only")).toMatchObject({ description: "Only at the root" })
  })

  it("does not look above the workspace outside a Git repository", async () => {
    const { openCode } = await startWithFiles({
      parent: { ".github/copilot-instructions.md": "Unrelated rules." },
    })

    expect(await openCode.systemPrompt()).toBe("")
  })

  it("searches from a subfolder of the repository", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".git/HEAD": "", ".github/skills/release/SKILL.md": "---\nname: release\n---\nShip it." },
      directory: "packages/app",
    })

    expect(openCode.skills().map((skill) => skill.name)).toEqual(["release"])
  })

  it("reads .mcp.json and .github/mcp.json", async () => {
    const { openCode } = await startWithFiles({
      workspace: {
        ".mcp.json": JSON.stringify({ mcpServers: { one: { command: "one" } } }),
        ".github/mcp.json": JSON.stringify({ mcpServers: { two: { type: "http", url: "https://two" } } }),
      },
    })

    expect(openCode.mcpServers()).toEqual({
      one: { type: "local", command: ["one"] },
      two: { type: "remote", url: "https://two" },
    })
  })

  it("uses COPILOT_HOME instead of ~/.copilot", async () => {
    const { openCode } = await startWithFiles({
      home: {
        ".copilot/copilot-instructions.md": "Default home.",
        "custom-copilot/copilot-instructions.md": "Custom home.",
        "custom-copilot/mcp-config.json": JSON.stringify({ mcpServers: { custom: { command: "custom" } } }),
      },
      env: { COPILOT_HOME: "~/custom-copilot" },
    })

    const prompt = await openCode.systemPrompt()
    expect(prompt).toContain("Custom home.")
    expect(prompt).not.toContain("Default home.")
    expect(Object.keys(openCode.mcpServers())).toEqual(["custom"])
  })

  it("reads extra skill folders from COPILOT_SKILLS_DIRS", async () => {
    const { openCode } = await startWithFiles({
      home: {
        "team-a/review/SKILL.md": "---\nname: review\n---\nReview.",
        "team-b/deploy/SKILL.md": "---\nname: deploy\n---\nDeploy.",
      },
      env: { COPILOT_SKILLS_DIRS: "~/team-a,~/team-b" },
    })

    expect(openCode.skills().map((skill) => skill.name)).toEqual(["review", "deploy"])
  })

  it("reads extra instruction folders from COPILOT_CUSTOM_INSTRUCTIONS_DIRS", async () => {
    const { openCode } = await startWithFiles({
      home: {
        "shared/AGENTS.md": "Shared agent rules.",
        "shared/.github/copilot-instructions.md": "Shared Copilot rules.",
        "shared/.github/instructions/ts.instructions.md": "---\napplyTo: '**/*.ts'\n---\nUse strict mode.",
      },
      env: { COPILOT_CUSTOM_INSTRUCTIONS_DIRS: "~/shared" },
    })

    const prompt = await openCode.systemPrompt()
    expect(prompt).toContain("Shared agent rules.")
    expect(prompt).toContain("Shared Copilot rules.")
    await openCode.completeTool("read", { filePath: "src/index.ts" })
    expect(Object.values(openCode.sessionInstructions()).join()).toContain("Use strict mode.")
  })
})

describe("diagnostics log", () => {
  it("records what was loaded and skipped", async () => {
    const { diagnostics } = await startWithFiles({
      workspace: {
        ".github/agents/reviewer.agent.md": agentFile("Reviews"),
        ".github/agents/blank.agent.md": "No description.",
      },
    })

    expect(diagnostics).toContainEqual(expect.stringMatching(/^loaded agent reviewer from .github\/agents\/reviewer.agent.md$/))
    expect(diagnostics).toContainEqual(expect.stringMatching(/^warning: Skipped agent .*blank.agent.md/))
    expect(diagnostics).toContain("Loaded 1 agent")
  })

  it("defaults to ~/.local/state/opencode/copilot-bridge.log", () => {
    expect(defaultLogFile("/home/me", {})).toBe("/home/me/.local/state/opencode/copilot-bridge.log")
    expect(defaultLogFile("/home/me", { XDG_STATE_HOME: "/state" })).toBe("/state/opencode/copilot-bridge.log")
  })

  it("appends timestamped lines to the file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "copilot-bridge-log-"))
    try {
      const path = join(dir, "nested", "copilot-bridge.log")
      fileDiagnostics(path)(["first"])
      fileDiagnostics(path)(["second"])
      expect(await readFile(path, "utf8")).toMatch(/^\S+ first\n\S+ second\n$/)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
