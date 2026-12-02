import { Model, Provider } from "@opencode/plugin"
import type { CopilotAgent } from "../discovery/model.ts"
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
      const model = resolveModel(agent, options.models)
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

/** Uses the `models` option, or the name itself when it is already a `provider/model` reference. */
function resolveModel(agent: CopilotAgent, models: Readonly<Record<string, string>>) {
  if (!agent.model) return undefined
  const reference = models[agent.model] ?? agent.model
  const slash = reference.indexOf("/")
  if (slash <= 0 || /\s/.test(reference)) return undefined
  return {
    providerID: Provider.ID.make(reference.slice(0, slash)),
    id: Model.ID.make(reference.slice(slash + 1)),
  }
}
