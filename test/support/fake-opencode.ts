import { Agent, Skill, type Mcp } from "@opencode/plugin"
import type { Host } from "../../src/host.ts"

type Editor<Name extends keyof TransformDomains> = Parameters<Parameters<Host[Name]["transform"]>[0]>[0]
type TransformDomains = Pick<Host, "agent" | "command" | "skill" | "mcp">
type AgentInfo = ReturnType<Editor<"agent">["list"]>[number]
type SkillInfo = ReturnType<Editor<"skill">["list"]>[number]
type CommandDefinition = Parameters<Editor<"command">["add"]>[0]
/** The part of the `context` hook event the bridge uses. */
interface ContextEvent {
  system: { type: "text"; text: string }[]
}

export interface SentPrompt {
  readonly sessionID: string
  readonly text: string
  readonly files: readonly string[]
}

export interface FakeOpenCodeSetup {
  readonly directory: string
  readonly options?: Record<string, unknown>
  readonly agents?: readonly string[]
  readonly skills?: readonly string[]
  readonly mcpServers?: Readonly<Record<string, Mcp.ServerConfig>>
}

/**
 * A stand-in for the OpenCode server with the same transform semantics:
 * every read replays all registered transforms onto fresh state.
 */
export class FakeOpenCode {
  readonly sentPrompts: SentPrompt[] = []
  readonly agentSwitches: { sessionID: string; agent: string }[] = []
  readonly reloads: string[] = []
  private readonly instructionEntries = new Map<string, Map<string, string>>()
  private readonly transforms = { agent: [], command: [], skill: [], mcp: [] } as {
    [Name in keyof TransformDomains]: ((editor: Editor<Name>) => void)[]
  }
  private readonly contextHooks: ((event: ContextEvent) => Promise<void> | void)[] = []
  private readonly toolHooks: ((event: unknown) => Promise<void> | void)[] = []

  constructor(private readonly setup: FakeOpenCodeSetup) {}

  get host(): Host {
    const register =
      <Name extends keyof TransformDomains>(name: Name) =>
      (callback: (editor: Editor<Name>) => void) => {
        this.transforms[name].push(callback)
        return Promise.resolve({ dispose: () => Promise.resolve() })
      }
    const reload = (name: string) => () => {
      this.reloads.push(name)
      return Promise.resolve()
    }
    const registration = { dispose: () => Promise.resolve() }

    const host = {
      location: { directory: this.setup.directory },
      options: this.setup.options ?? {},
      agent: { transform: register("agent"), reload: reload("agent") },
      command: { transform: register("command"), reload: reload("command") },
      skill: { transform: register("skill"), reload: reload("skill") },
      mcp: { transform: register("mcp"), reload: reload("mcp") },
      tool: {
        hook: (name: string, callback: (event: unknown) => Promise<void> | void) => {
          if (name === "execute.after") this.toolHooks.push(callback)
          return Promise.resolve(registration)
        },
      },
      session: {
        hook: (name: string, callback: (event: ContextEvent) => Promise<void> | void) => {
          if (name === "context") this.contextHooks.push(callback)
          return Promise.resolve(registration)
        },
        prompt: (input: { sessionID: string; text: string; files?: readonly { uri: string }[] }) => {
          this.sentPrompts.push({
            sessionID: input.sessionID,
            text: input.text,
            files: (input.files ?? []).map((file) => file.uri),
          })
          return Promise.resolve()
        },
        switchAgent: (input: { sessionID: string; agent: string }) => {
          this.agentSwitches.push(input)
          return Promise.resolve()
        },
        instructions: {
          entry: {
            put: ({ sessionID, key, value }: { sessionID: string; key: string; value: string }) => {
              const entries = this.instructionEntries.get(sessionID) ?? new Map<string, string>()
              entries.set(key, value)
              this.instructionEntries.set(sessionID, entries)
              return Promise.resolve()
            },
          },
        },
      },
    }
    // The fake implements only what the bridge calls.
    return host as unknown as Host
  }

  agents(): AgentInfo[] {
    const agents = new Map<string, AgentInfo>(
      (this.setup.agents ?? ["build", "plan"]).map((id) => [id, structuredClone(Agent.Info.default(Agent.ID.make(id)))]),
    )
    const editor: Editor<"agent"> = {
      list: () => [...agents.values()],
      get: (id) => agents.get(id),
      default: () => undefined,
      update: (id, update) => {
        const agent = agents.get(id) ?? structuredClone(Agent.Info.default(Agent.ID.make(id)))
        update(agent)
        agents.set(id, agent)
      },
      remove: (id) => agents.delete(id),
    }
    this.transforms.agent.forEach((transform) => {
      transform(editor)
    })
    return [...agents.values()]
  }

  agent(id: string): AgentInfo | undefined {
    return this.agents().find((agent) => agent.id === id)
  }

  commands(): CommandDefinition[] {
    const commands: CommandDefinition[] = []
    this.transforms.command.forEach((transform) => {
      transform({ add: (definition) => commands.push(definition) })
    })
    return commands
  }

  async runCommand(name: string, text: string, sessionID = "session-1"): Promise<void> {
    const command = this.commands().find((candidate) => candidate.name === name)
    if (!command) throw new Error(`No command named ${name}`)
    await command.execute({
      sessionID: sessionID as never,
      prompt: { text },
      delivery: "steer",
    })
  }

  skills(): SkillInfo[] {
    const skills = new Map<string, SkillInfo>(
      (this.setup.skills ?? []).map((name) => [
        name,
        {
          id: Skill.ID.make(name),
          name: Skill.Name.make(name),
          path: Skill.Info.fields.path.make(`/native/${name}/SKILL.md`),
          content: "native",
        },
      ]),
    )
    this.transforms.skill.forEach((transform) => {
      transform({
        list: () => [...skills.values()],
        get: (id) => skills.get(id),
        add: (skill) => skills.set(skill.id, structuredClone(skill)),
        update: (id, update) => {
          const skill = skills.get(id)
          if (skill) update(skill)
        },
        remove: (id) => skills.delete(id),
      })
    })
    return [...skills.values()]
  }

  mcpServers(): Record<string, Mcp.ServerConfig> {
    const servers = new Map(Object.entries(this.setup.mcpServers ?? {}))
    this.transforms.mcp.forEach((transform) => {
      transform({
        list: () => [...servers.entries()],
        get: (name) => servers.get(name),
        set: (name, config) => servers.set(name, config),
        update: () => undefined,
        remove: (name) => servers.delete(name),
      } as Editor<"mcp">)
    })
    return Object.fromEntries(servers)
  }

  /** The system prompt parts plugins add to a model request. */
  async systemPrompt(): Promise<string> {
    const event: ContextEvent = { system: [] }
    for (const hook of this.contextHooks) await hook(event)
    return event.system.map((part) => part.text).join("\n")
  }

  async completeTool(tool: string, input: unknown, sessionID = "session-1"): Promise<void> {
    for (const hook of this.toolHooks) {
      await hook({ tool, input, sessionID, status: "completed", result: { content: "" } })
    }
  }

  sessionInstructions(sessionID = "session-1"): Record<string, string> {
    return Object.fromEntries(this.instructionEntries.get(sessionID) ?? [])
  }
}
