import { Skill } from "@opencode/plugin"
import type { FeatureContext, FeatureHandle } from "../host.ts"

/** Copilot skills are added to OpenCode's skills, unless a skill with the same name already exists. */
export async function registerSkills({ host, store }: FeatureContext): Promise<FeatureHandle> {
  await host.skill.transform((editor) => {
    for (const skill of store.current.skills) {
      if (editor.get(skill.name)) continue
      editor.add({
        id: Skill.ID.make(skill.name),
        name: Skill.Name.make(skill.name),
        ...(skill.description && { description: skill.description }),
        path: Skill.Info.fields.path.make(skill.path),
        content: skill.content,
      })
    }
  })
  return { reload: () => host.skill.reload() }
}
