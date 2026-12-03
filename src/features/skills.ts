import type { Skill } from "@opencode/plugin"
import type { FeatureContext, FeatureHandle } from "../host.ts"

/** Copilot skills are added to OpenCode's skills, unless a skill with the same name already exists. */
export async function registerSkills({ host, store }: FeatureContext): Promise<FeatureHandle> {
  await host.skill.transform((editor) => {
    for (const skill of store.current.skills) {
      if (editor.get(skill.name)) continue
      editor.add({
        id: skill.name as Skill.ID,
        name: skill.name as Skill.Name,
        ...(skill.description && { description: skill.description }),
        path: skill.path as Skill.Info["path"],
        content: skill.content,
      })
    }
  })
  return { reload: () => host.skill.reload() }
}
