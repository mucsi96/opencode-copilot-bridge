import { findFiles, readTextFile } from "../shared/files.ts"
import { parseMarkdown, type MarkdownDocument } from "../shared/markdown.ts"

export interface LoadedDocument extends MarkdownDocument {
  readonly path: string
}

export interface Discovered<T> {
  readonly items: T[]
  readonly warnings: string[]
}

export async function loadMarkdownFiles(
  dirs: readonly string[],
  suffixes: readonly string[],
): Promise<Discovered<LoadedDocument>> {
  const paths = (await Promise.all(dirs.map((dir) => findFiles(dir, suffixes)))).flat()
  const result: Discovered<LoadedDocument> = { items: [], warnings: [] }
  for (const path of paths) {
    const source = await readTextFile(path)
    if (source === undefined) continue
    try {
      result.items.push({ path, ...parseMarkdown(source) })
    } catch (error) {
      result.warnings.push(`Skipped ${path}: invalid frontmatter (${errorMessage(error)})`)
    }
  }
  return result
}

/** Keeps the first item per key, so project files win over user files. */
export function firstByKey<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Map<string, T>()
  for (const item of items) {
    const id = key(item)
    if (!seen.has(id)) seen.set(id, item)
  }
  return [...seen.values()]
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function fileStem(path: string, suffix: string): string {
  const base = path.split(/[\\/]/).pop() ?? path
  return base.toLowerCase().endsWith(suffix) ? base.slice(0, -suffix.length) : base
}
