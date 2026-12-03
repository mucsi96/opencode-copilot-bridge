import type { Model, Provider } from "@opencode/plugin"
import type { CopilotAgent } from "../discovery/model.ts"
import type { BridgeOptions } from "../options.ts"
import type { FeatureContext, FeatureHandle } from "../host.ts"
import { translateToolAccess } from "../translate/tool-access.ts"

/**
 * Copilot custom agents become OpenCode agents. Their body is added to the default prompt,
 * and their `tools`/`agents` allowlists become permission rules. Existing agents are left alone.
 */
export async function registerAgents({ host, store, options, logger }: FeatureContext): Promise<FeatureHandle> {
  const reported = new Set<string>()
  const reportOnce = (message: string) => {
    if (reported.has(message)) return
    reported.add(message)
    logger.warn(message)
  }

  await host.agent.transform((editor) => {
    for (const agent of store.current.agents) {
      if (editor.get(agent.name)) continue
      const access = translateToolAccess(agent.tools, agent.subagents)
      if (access.unknownTools.length > 0) {
        reportOnce(`Agent "${agent.name}": no OpenCode match for tools ${access.unknownTools.join(", ")}`)
      }
      const model = resolveModel(agent, options)
      if (agent.model && !model) {
        reportOnce(`Agent "${agent.name}": map model "${agent.model}" in the plugin's "models" option to use it`)
      }

      editor.update(agent.name, (draft) => {
        draft.description = agent.description
        draft.mode = agentMode(agent)
        if (agent.instructions !== "") draft.instructions = agent.instructions
        draft.permissions = [...draft.permissions, ...access.rules]
        if (model) draft.model = model
      })
    }
  })
  return { reload: () => host.agent.reload() }
}

function agentMode(agent: CopilotAgent): "all" | "primary" | "subagent" {
  if (!agent.userInvocable) return "subagent"
  if (!agent.modelInvocable) return "primary"
  return "all"
}

/**
 * Uses the `models` option, the name itself when it is already a `provider/model` reference,
 * or else derives one from Copilot's display name: `GPT-6 Luna (copilot)` becomes `github-copilot/gpt-6-luna`.
 */
export function resolveModel(agent: Pick<CopilotAgent, "model">, options: Pick<BridgeOptions, "models" | "modelProvider">) {
  if (!agent.model) return undefined
  const reference = options.models[agent.model] ?? toReference(agent.model, options.modelProvider)
  const slash = reference.indexOf("/")
  if (slash <= 0 || slash === reference.length - 1 || /\s/.test(reference)) return undefined
  return {
    providerID: reference.slice(0, slash) as Provider.ID,
    id: reference.slice(slash + 1) as Model.ID,
  }
}

function toReference(name: string, provider: string): string {
  if (name.includes("/")) return name
  const id = name
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
  return id === "" ? name : `${provider}/${id}`
}
