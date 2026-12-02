import { join } from "node:path"
import { readList, readString, type Frontmatter } from "../shared/markdown.ts"
import { fileStem, firstByKey, loadMarkdownFiles, type Discovered } from "./documents.ts"
import { displayPath, type CopilotLocations } from "./locations.ts"
import type { CopilotAgent } from "./model.ts"

const SUFFIXES = [".agent.md", ".chatmode.md"]

export async function discoverAgents(locations: CopilotLocations): Promise<Discovered<CopilotAgent>> {
  const docs = await loadMarkdownFiles(
    locations.configRoots.flatMap((root) => [join(root, "agents"), join(root, "chatmodes")]),
    SUFFIXES,
  )
  const warnings = [...docs.warnings]
  const agents: CopilotAgent[] = []
  for (const doc of docs.items) {
    const description = readString(doc.frontmatter, "description")
    if (!description) {
      warnings.push(`Skipped agent ${displayPath(locations, doc.path)}: it needs a description`)
      continue
    }
    agents.push({
      name: readString(doc.frontmatter, "name") ?? agentFileName(doc.path),
      path: doc.path,
      description,
      instructions: doc.body,
      tools: readList(doc.frontmatter, "tools"),
      subagents: readList(doc.frontmatter, "agents"),
      model: readModel(doc.frontmatter),
      userInvocable: doc.frontmatter["user-invocable"] !== false,
      modelInvocable: doc.frontmatter["disable-model-invocation"] !== true,
    })
  }
  return { items: firstByKey(agents, (agent) => agent.name), warnings }
}

function agentFileName(path: string): string {
  const suffix = SUFFIXES.find((candidate) => path.toLowerCase().endsWith(candidate)) ?? ""
  return fileStem(path, suffix)
}

/** `model` may be a list of fallbacks; the first one is the preferred model. */
function readModel(frontmatter: Frontmatter): string | undefined {
  return readList(frontmatter, "model")?.[0]
}
