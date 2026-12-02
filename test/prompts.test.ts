import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it } from "vitest"
import { cleanUp, startWithFiles } from "./support/environment.ts"

afterEach(cleanUp)

describe("prompt files", () => {
  it("turns each prompt file into a command with its description", async () => {
    const { openCode } = await startWithFiles({
      workspace: {
        ".github/prompts/review.prompt.md": "---\ndescription: Review the current changes\n---\nReview my changes.",
      },
    })

    expect(openCode.commands()).toEqual([
      expect.objectContaining({ name: "review", description: "Review the current changes" }),
    ])
  })

  it("sends the prompt with what the user typed added after it", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/prompts/review.prompt.md": "Review my changes." },
    })

    await openCode.runCommand("review", "focus on security")

    expect(openCode.sentPrompts).toEqual([
      { sessionID: "session-1", text: "Review my changes.\n\nfocus on security", files: [] },
    ])
  })

  it("fills ${input:...} placeholders from name=value and plain arguments", async () => {
    const { openCode } = await startWithFiles({
      workspace: {
        ".github/prompts/component.prompt.md":
          "Create a ${input:kind} component called ${input:name:component name} in ${workspaceFolderBasename}.",
      },
    })

    await openCode.runCommand("component", 'name="Date Picker" form')

    expect(openCode.sentPrompts[0]?.text).toBe("Create a form component called Date Picker in workspace.")
  })

  it("shows a missing input as its placeholder so the model can ask for it", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/prompts/component.prompt.md": "Create ${input:name:component name}." },
    })

    await openCode.runCommand("component", "")

    expect(openCode.sentPrompts[0]?.text).toBe("Create <component name>.")
  })

  it("attaches files the prompt links to, skipping links that do not exist", async () => {
    const { openCode, workspace } = await startWithFiles({
      workspace: {
        ".github/prompts/api.prompt.md": "Follow [the guide](../../docs/api.md) and [old notes](../missing.md).",
        "docs/api.md": "# API guide",
      },
    })

    await openCode.runCommand("api", "")

    expect(openCode.sentPrompts[0]?.files).toEqual([pathToFileURL(`${workspace}/docs/api.md`).href])
  })

  it("switches to the agent the prompt asks for", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/prompts/plan.prompt.md": "---\nagent: planner\n---\nPlan the work." },
    })

    await openCode.runCommand("plan", "")

    expect(openCode.agentSwitches).toEqual([{ sessionID: "session-1", agent: "planner" }])
  })

  it("does not switch agent for Copilot's built-in modes", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/prompts/fix.prompt.md": "---\nmode: agent\n---\nFix it." },
    })

    await openCode.runCommand("fix", "")

    expect(openCode.agentSwitches).toEqual([])
  })

  it("prefers the project prompt over a personal one with the same name", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/prompts/review.prompt.md": "Project review." },
      home: { ".copilot/prompts/review.prompt.md": "Personal review." },
    })

    await openCode.runCommand("review", "")

    expect(openCode.commands()).toHaveLength(1)
    expect(openCode.sentPrompts[0]?.text).toBe("Project review.")
  })

  it("adds commands for new prompt files without a restart", async () => {
    const { openCode, changeFiles } = await startWithFiles()

    await changeFiles({ workspace: { ".github/prompts/new.prompt.md": "Brand new." } })

    expect(openCode.commands().map((command) => command.name)).toEqual(["new"])
  })
})
