import { afterEach, describe, expect, it } from "vitest"
import { cleanUp, startWithFiles } from "./support/environment.ts"

afterEach(cleanUp)

const agentFile = (frontmatter: string, body = "You review code.") => `---\n${frontmatter}\n---\n${body}`

describe("agents", () => {
  it("adds a custom agent with its description and instructions", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/agents/reviewer.agent.md": agentFile("description: Reviews code") },
    })

    expect(openCode.agent("reviewer")).toMatchObject({
      description: "Reviews code",
      instructions: "You review code.",
      mode: "all",
    })
  })

  it("also reads legacy chat modes", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/chatmodes/architect.chatmode.md": agentFile("description: Designs systems") },
    })

    expect(openCode.agent("architect")).toMatchObject({ description: "Designs systems" })
  })

  it("only allows the tools the agent lists", async () => {
    const { openCode } = await startWithFiles({
      workspace: {
        ".github/agents/reader.agent.md": agentFile("description: Reads\ntools: ['search/codebase', 'web/fetch', 'github/*']"),
      },
    })

    const permissions = openCode.agent("reader")?.permissions ?? []
    expect(permissions.slice(-6)).toEqual([
      { action: "*", resource: "*", effect: "deny" },
      { action: "read", resource: "*", effect: "allow" },
      { action: "grep", resource: "*", effect: "allow" },
      { action: "glob", resource: "*", effect: "allow" },
      { action: "webfetch", resource: "*", effect: "allow" },
      { action: "github_*", resource: "*", effect: "allow" },
    ])
  })

  it("limits which subagents the agent can call", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/agents/lead.agent.md": agentFile("description: Leads\nagents: [reviewer]") },
    })

    expect(openCode.agent("lead")?.permissions.slice(-2)).toEqual([
      { action: "subagent", resource: "*", effect: "deny" },
      { action: "subagent", resource: "reviewer", effect: "allow" },
    ])
  })

  it("warns about tools it cannot map, but still adds the agent", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: { ".github/agents/odd.agent.md": agentFile("description: Odd\ntools: [problems]") },
    })

    expect(openCode.agent("odd")).toBeDefined()
    expect(warnings).toContain('Agent "odd": no OpenCode match for tools problems')
  })

  it("maps user-invocable and disable-model-invocation to the agent mode", async () => {
    const { openCode } = await startWithFiles({
      workspace: {
        ".github/agents/helper.agent.md": agentFile("description: Helper\nuser-invocable: false"),
        ".github/agents/manual.agent.md": agentFile("description: Manual\ndisable-model-invocation: true"),
      },
    })

    expect(openCode.agent("helper")?.mode).toBe("subagent")
    expect(openCode.agent("manual")?.mode).toBe("primary")
  })

  it("uses the model mapped in the options", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/agents/fast.agent.md": agentFile("description: Fast\nmodel: GPT-5 mini (copilot)") },
      options: { models: { "GPT-5 mini (copilot)": "github-copilot/gpt-5-mini" } },
    })

    expect(openCode.agent("fast")?.model).toEqual({ providerID: "github-copilot", id: "gpt-5-mini" })
  })

  it("derives a GitHub Copilot model from the display name when there is no mapping", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: {
        ".github/agents/fast.agent.md": agentFile("description: Fast\nmodel: GPT-5 mini (copilot)"),
        ".github/agents/ship.agent.md": agentFile("description: Ships\nmodel: ['GPT-6 Luna', 'Claude Sonnet 4.5']"),
      },
    })

    expect(openCode.agent("fast")?.model).toEqual({ providerID: "github-copilot", id: "gpt-5-mini" })
    expect(openCode.agent("ship")?.model).toEqual({ providerID: "github-copilot", id: "gpt-6-luna" })
    expect(warnings).toEqual([])
  })

  it("uses another provider for derived models when configured", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/agents/ship.agent.md": agentFile("description: Ships\nmodel: GPT-6 Luna") },
      options: { modelProvider: "openai" },
    })

    expect(openCode.agent("ship")?.model).toEqual({ providerID: "openai", id: "gpt-6-luna" })
  })

  it("leaves the model unset and explains how to map it when it cannot be used", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: { ".github/agents/odd.agent.md": agentFile("description: Odd\nmodel: my provider/some model") },
    })

    expect(openCode.agent("odd")?.model).toBeUndefined()
    expect(warnings).toContain('Agent "odd": map model "my provider/some model" in the plugin\'s "models" option to use it')
  })

  it("maps the todo tool to OpenCode's todo list", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: { ".github/agents/planner.agent.md": agentFile("description: Plans\ntools: [read, todo]") },
    })

    expect(openCode.agent("planner")?.permissions).toContainEqual({ action: "todowrite", resource: "*", effect: "allow" })
    expect(warnings).toEqual([])
  })

  it("skips agents without a description, as Copilot does", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: { ".github/agents/blank.agent.md": "Just a body." },
    })

    expect(openCode.agent("blank")).toBeUndefined()
    expect(warnings).toContain("Skipped agent .github/agents/blank.agent.md: it needs a description")
  })

  it("never replaces an existing OpenCode agent", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/agents/plan.agent.md": agentFile("description: Copilot plan") },
    })

    expect(openCode.agent("plan")?.description).toBeUndefined()
  })

  it("reports invalid frontmatter instead of failing", async () => {
    const { openCode, warnings } = await startWithFiles({
      workspace: {
        ".github/agents/broken.agent.md": "---\ndescription: [unclosed\n---\nBody",
        ".github/agents/fine.agent.md": agentFile("description: Fine"),
      },
    })

    expect(openCode.agent("fine")).toBeDefined()
    expect(warnings).toEqual([expect.stringContaining("broken.agent.md: invalid frontmatter")])
  })
})
