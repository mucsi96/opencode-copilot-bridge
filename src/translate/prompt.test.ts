import { describe, expect, it } from "vitest"
import { renderPrompt } from "./prompt.ts"

const context = { workspace: "/work/app", promptDir: "/work/app/.github/prompts" }

describe("renderPrompt", () => {
  it("uses each argument once and adds leftovers after the prompt", () => {
    const rendered = renderPrompt("Rename ${input:from} to ${input:to}, then ${input:from} again.", "a b extra words", context)

    expect(rendered.text).toBe("Rename a to b, then a again.\n\nextra words")
  })

  it("keeps quoted values together", () => {
    expect(renderPrompt("Title: ${input:title}", '"Hello world"', context).text).toBe("Title: Hello world")
  })

  it("ignores links to websites and anchors", () => {
    const rendered = renderPrompt("[site](https://example.com) [top](#top) [file](./a%20b.md#part)", "", context)

    expect(rendered.files).toEqual([{ uri: "file:///work/app/.github/prompts/a%20b.md" }])
  })
})
