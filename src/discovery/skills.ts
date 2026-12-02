import { basename, dirname, join } from "node:path"
import { readString } from "../shared/markdown.ts"
import { firstByKey, loadMarkdownFiles, type Discovered } from "./documents.ts"
import type { CopilotLocations } from "./locations.ts"
import type { SkillFile } from "./model.ts"

export async function discoverSkills(locations: CopilotLocations): Promise<Discovered<SkillFile>> {
  const docs = await loadMarkdownFiles(
    locations.configRoots.map((root) => join(root, "skills")),
    ["/skill.md"],
  )
  const skills = docs.items.map(
    (doc): SkillFile => ({
      name: readString(doc.frontmatter, "name") ?? basename(dirname(doc.path)),
      path: doc.path,
      description: readString(doc.frontmatter, "description"),
      content: doc.body,
    }),
  )
  return { items: firstByKey(skills, (skill) => skill.name), warnings: docs.warnings }
}
