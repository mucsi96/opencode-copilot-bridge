import { afterEach, describe, expect, it } from "vitest"
import { cleanUp, startWithFiles } from "./support/environment.ts"

afterEach(cleanUp)

describe("instructions", () => {
  it("adds the repository instructions to every request", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/copilot-instructions.md": "Use tabs for indentation." },
    })

    expect(await openCode.systemPrompt()).toContain("Use tabs for indentation.")
  })

  it("adds the user's personal instructions too", async () => {
    const { openCode } = await startWithFiles({
      home: { ".copilot/copilot-instructions.md": "Answer in British English." },
    })

    expect(await openCode.systemPrompt()).toContain("Answer in British English.")
  })

  it("leaves personal instructions out when user config is turned off", async () => {
    const { openCode } = await startWithFiles({
      home: { ".copilot/copilot-instructions.md": "Answer in British English." },
      options: { userConfig: false },
    })

    expect(await openCode.systemPrompt()).toBe("")
  })

  it("treats applyTo: '**' as always on", async () => {
    const { openCode } = await startWithFiles({
      workspace: {
        ".github/instructions/general.instructions.md": "---\napplyTo: '**'\n---\nKeep functions small.",
      },
    })

    expect(await openCode.systemPrompt()).toContain("Keep functions small.")
  })

  it("attaches path-specific instructions once the session works on a matching file", async () => {
    const { openCode, workspace } = await startWithFiles({
      workspace: {
        ".github/instructions/typescript.instructions.md": "---\napplyTo: 'src/**/*.ts'\n---\nPrefer type over interface.",
      },
    })

    expect(await openCode.systemPrompt()).not.toContain("Prefer type over interface.")
    await openCode.completeTool("read", { path: `${workspace}/README.md` })
    expect(openCode.sessionInstructions()).toEqual({})

    await openCode.completeTool("edit", { filePath: "src/app/main.ts" })
    expect(Object.values(openCode.sessionInstructions())).toEqual([
      expect.stringContaining("Prefer type over interface."),
    ])
  })

  it("supports several comma-separated applyTo patterns", async () => {
    const { openCode } = await startWithFiles({
      workspace: {
        ".github/instructions/web.instructions.md": "---\napplyTo: '**/*.css, **/*.html'\n---\nUse BEM class names.",
      },
    })

    await openCode.completeTool("read", { path: "styles/site.css" })

    expect(Object.values(openCode.sessionInstructions())).toEqual([expect.stringContaining("Use BEM class names.")])
  })

  it("ignores instruction files without applyTo, as Copilot only attaches those by hand", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/instructions/manual.instructions.md": "Only when asked." },
    })

    await openCode.completeTool("read", { path: "anything.ts" })

    expect(await openCode.systemPrompt()).toBe("")
    expect(openCode.sessionInstructions()).toEqual({})
  })

  it("picks up changed instructions without a restart", async () => {
    const { openCode, changeFiles } = await startWithFiles({
      workspace: { ".github/copilot-instructions.md": "Old rule." },
    })

    await changeFiles({ workspace: { ".github/copilot-instructions.md": "New rule." } })

    const prompt = await openCode.systemPrompt()
    expect(prompt).toContain("New rule.")
    expect(prompt).not.toContain("Old rule.")
  })
})
