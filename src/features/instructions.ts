import { relative, resolve } from "node:path"
import picomatch from "picomatch"
import type { Instruction } from "../discovery/model.ts"
import type { FeatureContext, FeatureHandle } from "../host.ts"
import { isRecord } from "../shared/markdown.ts"

const FILE_TOOLS = new Set(["read", "edit", "write"])
const PATH_KEYS = ["path", "filePath", "file_path"]

/**
 * Always-on instructions go into every request's system prompt.
 * `applyTo` instructions are attached to the session the first time it touches a matching file.
 */
export async function registerInstructions({ host, store, locations }: FeatureContext): Promise<FeatureHandle> {
  const attached = new Map<string, Set<string>>()

  await host.session.hook("context", (event) => {
    const alwaysOn = store.current.instructions.filter((instruction) => instruction.applyTo.length === 0)
    if (alwaysOn.length > 0) event.system.push({ type: "text", text: formatAlwaysOn(alwaysOn) })
  })

  await host.tool.hook("execute.after", async (event) => {
    if (event.status !== "completed" || !FILE_TOOLS.has(event.tool)) return
    const path = filePath(event.input)
    if (path === undefined) return

    const file = relative(locations.workspace, resolve(locations.workspace, path)).replaceAll("\\", "/")
    const sessionAttached = attached.get(event.sessionID) ?? new Set<string>()
    attached.set(event.sessionID, sessionAttached)

    for (const instruction of store.current.instructions) {
      if (sessionAttached.has(instruction.id) || !matches(instruction, file)) continue
      sessionAttached.add(instruction.id)
      await host.session.instructions.entry.put({
        sessionID: event.sessionID,
        key: `copilot:${instruction.id}`,
        value: formatScoped(instruction),
      })
    }
  })

  return {
    reload: () => {
      // Instructions may have changed, so sessions get the new text on their next matching file.
      attached.clear()
      return Promise.resolve()
    },
  }
}

function matches(instruction: Instruction, file: string): boolean {
  return instruction.applyTo.length > 0 && !file.startsWith("..") && picomatch.isMatch(file, [...instruction.applyTo], { dot: true })
}

function filePath(input: unknown): string | undefined {
  if (!isRecord(input)) return undefined
  const value = PATH_KEYS.map((key) => input[key]).find((candidate) => typeof candidate === "string")
  return typeof value === "string" ? value : undefined
}

function formatAlwaysOn(instructions: readonly Instruction[]): string {
  const sections = instructions.map((instruction) => `## ${instruction.id}\n\n${instruction.content}`)
  return ["# GitHub Copilot instructions", "Follow these project instructions.", ...sections].join("\n\n")
}

function formatScoped(instruction: Instruction): string {
  return `Instructions for files matching ${instruction.applyTo.join(", ")} (from ${instruction.id}):\n\n${instruction.content}`
}
