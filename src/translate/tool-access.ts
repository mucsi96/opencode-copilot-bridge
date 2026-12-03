export interface PermissionRule {
  readonly action: string
  readonly resource: string
  readonly effect: "allow" | "deny" | "ask"
}

/** Copilot tool names and tool sets, mapped to OpenCode permission actions. */
const TOOL_ACTIONS: Readonly<Record<string, readonly string[]>> = {
  read: ["read"],
  readFile: ["read"],
  edit: ["edit"],
  editFiles: ["edit"],
  createFile: ["edit"],
  createDirectory: ["edit"],
  search: ["read", "grep", "glob"],
  codebase: ["read", "grep", "glob"],
  fileSearch: ["glob"],
  textSearch: ["grep"],
  listDirectory: ["glob"],
  usages: ["grep"],
  execute: ["shell"],
  runInTerminal: ["shell"],
  runCommands: ["shell"],
  runTasks: ["shell"],
  web: ["webfetch", "websearch"],
  fetch: ["webfetch"],
  agent: ["subagent"],
  runSubagent: ["subagent"],
  "vscode/askQuestions": ["question"],
  todo: ["todowrite"],
  todos: ["todowrite"],
  manageTodoList: ["todowrite"],
  manage_todo_list: ["todowrite"],
}

export interface ToolTranslation {
  readonly rules: PermissionRule[]
  readonly unknownTools: string[]
}

/**
 * Turns a Copilot agent's `tools` and `agents` allowlists into permission rules.
 * Everything is denied first, then each allowed tool is opened up again; the last matching rule wins.
 */
export function translateToolAccess(
  tools: readonly string[] | undefined,
  subagents: readonly string[] | undefined,
): ToolTranslation {
  const rules: PermissionRule[] = []
  const unknownTools: string[] = []

  if (tools && !tools.includes("*")) {
    rules.push(rule("*", "*", "deny"))
    for (const tool of tools) {
      const actions = toolActions(tool)
      if (actions.length === 0) unknownTools.push(tool)
      actions.forEach((action) => rules.push(rule(action, "*", "allow")))
    }
  }

  if (subagents && !subagents.includes("*")) {
    rules.push(rule("subagent", "*", "deny"))
    subagents.forEach((name) => rules.push(rule("subagent", name, "allow")))
  }

  return { rules, unknownTools }
}

function toolActions(tool: string): readonly string[] {
  const [prefix = "", suffix] = tool.split("/", 2)
  const known =
    TOOL_ACTIONS[tool] ?? (suffix === undefined || suffix === "*" ? TOOL_ACTIONS[prefix] : TOOL_ACTIONS[suffix])
  if (known) return known
  // Built-in tools are grouped as `set/tool` (`search/codebase`); a known set covers its tools.
  if (TOOL_ACTIONS[prefix]) return TOOL_ACTIONS[prefix]
  // Anything else written as `server/tool` or `server/*` is an MCP tool, which OpenCode names `server_tool`.
  if (prefix === "" || suffix === undefined) return []
  return [`${mcpName(prefix)}_${suffix === "*" ? "*" : mcpName(suffix)}`]
}

/** Matches how OpenCode names MCP tool actions: letters, digits, `_` and `-` are kept. */
function mcpName(segment: string): string {
  return segment.replace(/[^A-Za-z0-9_-]/g, "_")
}

function rule(action: string, resource: string, effect: PermissionRule["effect"]): PermissionRule {
  return { action, resource, effect }
}
