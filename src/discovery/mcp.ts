import type { BridgeOptions } from "../options.ts"
import { readTextFile } from "../shared/files.ts"
import { parseJsonc } from "../shared/jsonc.ts"
import { isRecord } from "../shared/markdown.ts"
import { expandVariables, type VariableContext } from "../shared/variables.ts"
import { errorMessage, type Discovered } from "./documents.ts"
import { displayPath, type CopilotLocations } from "./locations.ts"
import type { McpServer } from "./model.ts"

type Entry = Record<string, unknown>

interface ConfigFile {
  readonly path: string
  /** Where the servers live: VS Code uses `servers`, the Copilot CLI `mcpServers`. */
  readonly serversKey: "servers" | "mcpServers"
}

export async function discoverMcpServers(
  locations: CopilotLocations,
  options: Pick<BridgeOptions, "inputs">,
  env: Readonly<Record<string, string | undefined>>,
): Promise<Discovered<[string, McpServer]>> {
  const files: ConfigFile[] = [
    ...locations.vscodeMcpFiles.map((path) => ({ path, serversKey: "servers" as const })),
    ...locations.cliMcpFiles.map((path) => ({ path, serversKey: "mcpServers" as const })),
  ]
  const result: Discovered<[string, McpServer]> = { items: [], warnings: [] }
  const seen = new Set<string>()

  for (const file of files) {
    const config = await readConfig(file.path, result.warnings, locations)
    const servers = config?.[file.serversKey]
    if (!config || !isRecord(servers)) continue

    const defaults = inputDefaults(config)
    const variables: VariableContext = {
      workspace: locations.workspace,
      home: locations.home,
      env,
      input: (id) => options.inputs[id] ?? env[inputEnvName(id)] ?? defaults.get(id),
    }
    for (const [name, entry] of Object.entries(servers)) {
      if (seen.has(name)) continue
      const translated = isRecord(entry) ? translateServer(entry, variables) : { warning: "invalid entry" }
      if ("warning" in translated) {
        result.warnings.push(`Skipped MCP server "${name}" in ${displayPath(locations, file.path)}: ${translated.warning}`)
        continue
      }
      seen.add(name)
      result.items.push([name, translated.server])
      for (const variable of translated.missing) {
        result.warnings.push(`MCP server "${name}": \${${variable}} is not set`)
      }
    }
  }
  return result
}

/** Environment variable that can provide a value for `${input:id}`. */
export function inputEnvName(id: string): string {
  return `COPILOT_BRIDGE_INPUT_${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`
}

async function readConfig(path: string, warnings: string[], locations: CopilotLocations): Promise<Entry | undefined> {
  const source = await readTextFile(path)
  if (source === undefined) return undefined
  try {
    const parsed = parseJsonc(source)
    return isRecord(parsed) ? parsed : undefined
  } catch (error) {
    warnings.push(`Skipped ${displayPath(locations, path)}: ${errorMessage(error)}`)
    return undefined
  }
}

function inputDefaults(config: Entry): Map<string, string> {
  const inputs = Array.isArray(config.inputs) ? config.inputs.filter(isRecord) : []
  return new Map(
    inputs.flatMap((input) =>
      typeof input.id === "string" && typeof input.default === "string" ? [[input.id, input.default] as const] : [],
    ),
  )
}

type Translation = { server: McpServer; missing: string[] } | { warning: string }

function translateServer(entry: Entry, variables: VariableContext): Translation {
  const type = typeof entry.type === "string" ? entry.type : undefined
  if (typeof entry.url === "string" && (type === undefined || type === "http" || type === "sse")) {
    return translateRemote(entry.url, entry, variables)
  }
  if (typeof entry.command === "string" && (type === undefined || type === "stdio" || type === "local")) {
    return translateLocal(entry.command, entry, variables)
  }
  return { warning: type ? `unsupported type "${type}"` : "it needs a command or a url" }
}

function translateLocal(command: string, entry: Entry, variables: VariableContext): Translation {
  const expander = new Expander(variables)
  const args = Array.isArray(entry.args) ? entry.args.filter((arg) => typeof arg === "string") : []
  const environment = stringRecord(entry.env)
  const server: McpServer = {
    type: "local",
    command: [command, ...args].map((part) => expander.expand(part)),
    ...(environment && { environment: expander.expandRecord(environment) }),
    ...(typeof entry.cwd === "string" && { cwd: expander.expand(entry.cwd) }),
  }
  return expander.result(server)
}

function translateRemote(url: string, entry: Entry, variables: VariableContext): Translation {
  const expander = new Expander(variables)
  const headers = stringRecord(entry.headers)
  const server: McpServer = {
    type: "remote",
    url: expander.expand(url),
    ...(headers && { headers: expander.expandRecord(headers) }),
  }
  return expander.result(server)
}

/** Expands variables across a server's fields and collects what could not be resolved. */
class Expander {
  private readonly missing = new Set<string>()

  constructor(private readonly variables: VariableContext) {}

  expand(text: string): string {
    const { value, missing } = expandVariables(text, this.variables)
    missing.forEach((name) => this.missing.add(name))
    return value
  }

  expandRecord(record: Record<string, string>): Record<string, string> {
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, this.expand(value)]))
  }

  result(server: McpServer): Translation {
    const missing = [...this.missing]
    const input = missing.find((name) => name.startsWith("input:"))
    // VS Code would prompt for the value; without it the server cannot work.
    if (input) return { warning: `no value for \${${input}} (set it in the plugin's "inputs" option)` }
    return { server, missing }
  }
}

function stringRecord(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) return undefined
  const entries = Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string")
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}
