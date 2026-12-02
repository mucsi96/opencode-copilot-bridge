import { parse } from "yaml"

export type Frontmatter = Readonly<Record<string, unknown>>

export interface MarkdownDocument {
  readonly frontmatter: Frontmatter
  readonly body: string
}

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

export function parseMarkdown(source: string): MarkdownDocument {
  const match = FRONTMATTER.exec(source)
  if (!match) return { frontmatter: {}, body: source.trim() }

  const data: unknown = parse(match[1] ?? "")
  return {
    frontmatter: isRecord(data) ? data : {},
    body: source.slice(match[0].length).trim(),
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function readString(frontmatter: Frontmatter, key: string): string | undefined {
  const value = frontmatter[key]
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined
}

/** Copilot accepts lists both as YAML arrays and as comma-separated strings. */
export function readList(frontmatter: Frontmatter, key: string): string[] | undefined {
  const value = frontmatter[key]
  if (typeof value === "string") return splitList(value)
  if (Array.isArray(value)) return value.filter((item) => typeof item === "string").flatMap(splitList)
  return undefined
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "")
}
