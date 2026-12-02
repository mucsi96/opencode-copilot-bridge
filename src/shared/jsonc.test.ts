import { describe, expect, it } from "vitest"
import { parseJsonc } from "./jsonc.ts"

describe("parseJsonc", () => {
  it("removes comments and trailing commas", () => {
    expect(parseJsonc('{ /* block */ "a": [1, 2,], // line\n "b": 3, }')).toEqual({ a: [1, 2], b: 3 })
  })

  it("leaves strings that look like comments alone", () => {
    expect(parseJsonc('{ "url": "https://x//y", "glob": "/* ,}", "quote": "say \\"hi\\" //" }')).toEqual({
      url: "https://x//y",
      glob: "/* ,}",
      quote: 'say "hi" //',
    })
  })
})
