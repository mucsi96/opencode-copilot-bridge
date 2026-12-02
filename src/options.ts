import { isRecord } from "./shared/markdown.ts"

export const FEATURES = ["instructions", "prompts", "skills", "agents", "mcp"] as const
export type Feature = (typeof FEATURES)[number]

export interface BridgeOptions {
  /** Load from `~/.copilot` as well as the project. */
  readonly userConfig: boolean
  readonly disabled: ReadonlySet<Feature>
  /** Values for `${input:id}` placeholders in MCP configs. */
  readonly inputs: Readonly<Record<string, string>>
  /** Copilot model names mapped to OpenCode `provider/model` references. */
  readonly models: Readonly<Record<string, string>>
  readonly watch: boolean
}

export function parseOptions(raw: unknown): BridgeOptions {
  const options = isRecord(raw) ? raw : {}
  return {
    userConfig: options.userConfig !== false,
    disabled: new Set(stringArray(options.disable).filter(isFeature)),
    inputs: stringRecord(options.inputs),
    models: stringRecord(options.models),
    watch: options.watch !== false,
  }
}

function isFeature(value: string): value is Feature {
  return (FEATURES as readonly string[]).includes(value)
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : []
}

function stringRecord(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {}
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
}
