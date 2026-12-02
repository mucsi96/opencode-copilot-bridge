import { existsSync } from "node:fs"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import type { FeatureContext, FeatureHandle } from "../host.ts"
import { renderPrompt } from "../translate/prompt.ts"

/** Each `.prompt.md` file becomes a slash command. */
export async function registerPrompts({ host, store, locations }: FeatureContext): Promise<FeatureHandle> {
  await host.command.transform((editor) => {
    for (const prompt of store.current.prompts) {
      editor.add({
        name: prompt.name,
        ...(prompt.description && { description: prompt.description }),
        execute: async ({ sessionID, prompt: input, delivery }) => {
          const rendered = renderPrompt(prompt.template, input.text, {
            workspace: locations.workspace,
            promptDir: dirname(prompt.path),
          })
          const linked = rendered.files.filter((file) => existsSync(fileURLToPath(file.uri)))
          if (prompt.agent) await host.session.switchAgent({ sessionID, agent: prompt.agent })
          await host.session.prompt({
            sessionID,
            text: rendered.text,
            // Mention offsets point into the typed text, which the template replaces.
            files: [...(input.files ?? []).map(({ uri }) => ({ uri })), ...linked],
            delivery,
          })
        },
      })
    }
  })
  return { reload: () => host.command.reload() }
}
