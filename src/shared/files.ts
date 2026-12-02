import { readdir, readFile, stat } from "node:fs/promises"
import { join } from "node:path"

export async function readTextFile(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8")
  } catch {
    return undefined
  }
}

/** Lists files under `dir` (recursively) whose names end with one of `suffixes`, sorted for stable output. */
export async function findFiles(dir: string, suffixes: readonly string[]): Promise<string[]> {
  let names: string[]
  try {
    names = await readdir(dir, { recursive: true })
  } catch {
    return []
  }
  const lowered = suffixes.map((suffix) => suffix.toLowerCase())
  const matches = names.filter((name) => {
    const normalized = name.replaceAll("\\", "/").toLowerCase()
    return lowered.some((suffix) => normalized.endsWith(suffix))
  })
  const files = await Promise.all(
    matches.map(async (name) => {
      const path = join(dir, name)
      return (await isFile(path)) ? path : undefined
    }),
  )
  return files.filter((file) => file !== undefined).sort()
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}
