/** What was found on disk, already in Copilot's own terms. */

export interface Instruction {
  readonly id: string
  readonly path: string
  readonly content: string
  /** Glob patterns from `applyTo`; empty means the instruction always applies. */
  readonly applyTo: readonly string[]
}

export interface PromptFile {
  readonly name: string
  readonly path: string
  readonly description: string | undefined
  readonly agent: string | undefined
  readonly template: string
}

export interface SkillFile {
  readonly name: string
  readonly path: string
  readonly description: string | undefined
  readonly content: string
}

export interface CopilotAgent {
  readonly name: string
  readonly path: string
  readonly description: string
  readonly instructions: string
  /** `undefined` when the agent can use every tool. */
  readonly tools: readonly string[] | undefined
  /** `undefined` when the agent can call every subagent. */
  readonly subagents: readonly string[] | undefined
  readonly model: string | undefined
  readonly userInvocable: boolean
  readonly modelInvocable: boolean
}

export type McpServer =
  | {
      readonly type: "local"
      readonly command: readonly string[]
      readonly environment?: Readonly<Record<string, string>>
      readonly cwd?: string
    }
  | {
      readonly type: "remote"
      readonly url: string
      readonly headers?: Readonly<Record<string, string>>
    }

export interface Catalog {
  readonly instructions: readonly Instruction[]
  readonly prompts: readonly PromptFile[]
  readonly skills: readonly SkillFile[]
  readonly agents: readonly CopilotAgent[]
  readonly mcpServers: ReadonlyMap<string, McpServer>
  readonly warnings: readonly string[]
}

export const EMPTY_CATALOG: Catalog = {
  instructions: [],
  prompts: [],
  skills: [],
  agents: [],
  mcpServers: new Map(),
  warnings: [],
}
