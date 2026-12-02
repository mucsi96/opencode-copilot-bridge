import { join } from "node:path"
import { readTextFile } from "../shared/files.ts"
import { readList } from "../shared/markdown.ts"
import { loadMarkdownFiles, type Discovered } from "./documents.ts"
import { displayPath, type CopilotLocations } from "./locations.ts"
import type { Instruction } from "./model.ts"

const MATCH_EVERYTHING = new Set(["**", "**/*", "*"])

export async function discoverInstructions(locations: CopilotLocations): Promise<Discovered<Instruction>> {
  const [alwaysOn, scoped] = await Promise.all([
    alwaysOnInstructions(locations),
    loadMarkdownFiles(
      locations.configRoots.map((root) => join(root, "instructions")),
      [".instructions.md"],
    ),
  ])
  const items = [...alwaysOn]
  for (const doc of scoped.items) {
    const applyTo = readList(doc.frontmatter, "applyTo")
    // Copilot only attaches files without `applyTo` when asked to explicitly.
    if (applyTo === undefined || doc.body === "") continue
    items.push({
      id: displayPath(locations, doc.path),
      path: doc.path,
      content: doc.body,
      applyTo: applyTo.some((pattern) => MATCH_EVERYTHING.has(pattern)) ? [] : applyTo,
    })
  }
  return { items, warnings: scoped.warnings }
}

async function alwaysOnInstructions(locations: CopilotLocations): Promise<Instruction[]> {
  const paths = locations.configRoots.map((root) => join(root, "copilot-instructions.md"))
  const loaded = await Promise.all(paths.map(async (path) => ({ path, content: (await readTextFile(path))?.trim() })))
  return loaded.flatMap(({ path, content }) =>
    content ? [{ id: displayPath(locations, path), path, content, applyTo: [] }] : [],
  )
}
