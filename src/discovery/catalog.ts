import type { BridgeOptions, Feature } from "../options.ts"
import { discoverAgents } from "./agents.ts"
import { discoverInstructions } from "./instructions.ts"
import { displayPath, type CopilotLocations } from "./locations.ts"
import { discoverMcpServers } from "./mcp.ts"
import type { Catalog } from "./model.ts"
import { discoverPrompts } from "./prompts.ts"
import { discoverSkills } from "./skills.ts"

const nothing = Promise.resolve({ items: [], warnings: [] })

/** Reads every enabled kind of Copilot configuration. */
export async function loadCatalog(
  locations: CopilotLocations,
  options: BridgeOptions,
  env: Readonly<Record<string, string | undefined>>,
): Promise<Catalog> {
  const enabled = (feature: Feature) => !options.disabled.has(feature)

  const [instructions, prompts, skills, agents, mcp] = await Promise.all([
    enabled("instructions") ? discoverInstructions(locations) : nothing,
    enabled("prompts") ? discoverPrompts(locations) : nothing,
    enabled("skills") ? discoverSkills(locations) : nothing,
    enabled("agents") ? discoverAgents(locations) : nothing,
    enabled("mcp") ? discoverMcpServers(locations, options, env) : nothing,
  ])

  return {
    instructions: instructions.items,
    prompts: prompts.items,
    skills: skills.items,
    agents: agents.items,
    mcpServers: new Map(mcp.items),
    warnings: [instructions, prompts, skills, agents, mcp].flatMap((found) => found.warnings),
  }
}

export function summarize(catalog: Catalog): string {
  const counts = [
    [catalog.instructions.length, "instruction"],
    [catalog.prompts.length, "prompt"],
    [catalog.skills.length, "skill"],
    [catalog.agents.length, "agent"],
    [catalog.mcpServers.size, "MCP server"],
  ] as const
  const parts = counts.filter(([count]) => count > 0).map(([count, label]) => `${count} ${label}${count === 1 ? "" : "s"}`)
  return parts.length > 0 ? `Loaded ${parts.join(", ")}` : "No Copilot configuration found"
}

/** Everything that was loaded, one line per item, for the diagnostics log. */
export function describeCatalog(catalog: Catalog, locations: CopilotLocations): string[] {
  const show = (path: string) => displayPath(locations, path)
  return [
    ...catalog.instructions.map(
      (item) => `instruction ${item.id}${item.applyTo.length > 0 ? ` (applyTo ${item.applyTo.join(", ")})` : ""}`,
    ),
    ...catalog.prompts.map((item) => `prompt /${item.name} from ${show(item.path)}`),
    ...catalog.skills.map((item) => `skill ${item.name} from ${show(item.path)}`),
    ...catalog.agents.map((item) => `agent ${item.name} from ${show(item.path)}`),
    ...[...catalog.mcpServers].map(([name, server]) => `MCP server ${name} (${server.type})`),
  ]
}
