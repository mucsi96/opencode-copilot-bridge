export interface VariableContext {
  readonly workspace: string
  readonly home: string
  readonly env: Readonly<Record<string, string | undefined>>
  /** Resolves `${input:id}`; `undefined` when the input has no value. */
  readonly input: (id: string) => string | undefined
}

export interface Expanded {
  readonly value: string
  readonly missing: readonly string[]
}

const VARIABLE = /\$\{([^}]+)\}/g

/**
 * Expands the variables VS Code and the Copilot CLI support in MCP configs:
 * `${workspaceFolder}`, `${userHome}`, `${env:NAME}`, `${input:id}` and plain `${NAME}`.
 * Unknown variables are left as written and reported in `missing`.
 */
export function expandVariables(text: string, context: VariableContext): Expanded {
  const missing: string[] = []
  const value = text.replace(VARIABLE, (whole, name: string) => {
    const resolved = resolveVariable(name, context)
    if (resolved === undefined) missing.push(name)
    return resolved ?? whole
  })
  return { value, missing }
}

function resolveVariable(name: string, context: VariableContext): string | undefined {
  if (name === "workspaceFolder") return context.workspace
  if (name === "userHome") return context.home
  if (name.startsWith("env:")) return context.env[name.slice("env:".length)]
  if (name.startsWith("input:")) return context.input(name.slice("input:".length))
  return context.env[name]
}
