import { afterEach, describe, expect, it } from "vitest"
import { cleanUp, startWithFiles } from "./support/environment.ts"

afterEach(cleanUp)

const skill = (name: string, body: string) => `---\nname: ${name}\ndescription: ${name} skill\n---\n${body}`

describe("skills", () => {
  it("adds project and personal skills", async () => {
    const { openCode, workspace, home } = await startWithFiles({
      workspace: { ".github/skills/release/SKILL.md": skill("release", "Cut a release.") },
      home: { ".copilot/skills/notes/SKILL.md": skill("notes", "Write notes.") },
    })

    expect(openCode.skills()).toEqual([
      expect.objectContaining({
        id: "release",
        description: "release skill",
        content: "Cut a release.",
        path: `${workspace}/.github/skills/release/SKILL.md`,
      }),
      expect.objectContaining({ id: "notes", path: `${home}/.copilot/skills/notes/SKILL.md` }),
    ])
  })

  it("names a skill after its folder when the frontmatter has no name", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/skills/deploy/SKILL.md": "Deploy the app." },
    })

    expect(openCode.skills().map((found) => found.id)).toEqual(["deploy"])
  })

  it("keeps an existing OpenCode skill with the same name", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/skills/release/SKILL.md": skill("release", "Copilot version.") },
      skills: ["release"],
    })

    expect(openCode.skills()).toEqual([expect.objectContaining({ id: "release", content: "native" })])
  })

  it("can be turned off", async () => {
    const { openCode } = await startWithFiles({
      workspace: { ".github/skills/release/SKILL.md": skill("release", "Cut a release.") },
      options: { disable: ["skills"] },
    })

    expect(openCode.skills()).toEqual([])
  })
})
