import { join } from "node:path"
import { readString } from "../shared/markdown.ts"
import { fileStem, firstByKey, loadMarkdownFiles, type Discovered } from "./documents.ts"
import type { CopilotLocations } from "./locations.ts"
import type { PromptFile } from "./model.ts"

const SUFFIX = ".prompt.md"
/** Copilot's built-in chat modes; they have no matching custom agent. */
const BUILT_IN_MODES = new Set(["ask", "edit", "agent"])

export async function discoverPrompts(locations: CopilotLocations): Promise<Discovered<PromptFile>> {
  const docs = await loadMarkdownFiles(
    locations.configRoots.map((root) => join(root, "prompts")),
    [SUFFIX],
  )
  const prompts = docs.items.map((doc): PromptFile => {
    const agent = readString(doc.frontmatter, "agent") ?? readString(doc.frontmatter, "mode")
    return {
      name: readString(doc.frontmatter, "name") ?? fileStem(doc.path, SUFFIX),
      path: doc.path,
      description: readString(doc.frontmatter, "description"),
      agent: agent && !BUILT_IN_MODES.has(agent) ? agent : undefined,
      template: doc.body,
    }
  })
  return { items: firstByKey(prompts, (prompt) => prompt.name), warnings: docs.warnings }
}
