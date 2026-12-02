import { isAbsolute, resolve } from "node:path"
import { pathToFileURL } from "node:url"

export interface PromptContext {
  readonly workspace: string
  /** Folder of the prompt file; relative links are resolved from here. */
  readonly promptDir: string
}

export interface RenderedPrompt {
  readonly text: string
  /** Files linked from the prompt, attached so the model can read them. */
  readonly files: readonly { readonly uri: string }[]
}

const INPUT = /\$\{input:([\w-]+)(?::([^}]*))?\}/g
const MARKDOWN_LINK = /\[[^\]]*\]\(([^)\s]+)\)/g

/**
 * Renders a prompt file for a command run.
 *
 * Arguments like `name=value` fill `${input:name}`; other words fill the remaining inputs in order.
 * Text that fills no input is added after the prompt, so nothing the user typed is lost.
 */
export function renderPrompt(template: string, args: string, context: PromptContext): RenderedPrompt {
  const { named, positional } = parseArguments(args)
  const inputs = uniqueInputs(template)
  const values = new Map<string, string>()
  for (const name of inputs) {
    const value = named.get(name) ?? positional.shift()
    if (value !== undefined) values.set(name, value)
  }

  const text = replaceWorkspaceVariables(template, context.workspace).replace(
    INPUT,
    (_whole, name: string, placeholder?: string) => values.get(name) ?? `<${placeholder?.trim() || name}>`,
  )
  const unused = inputs.length > 0 ? positional.join(" ") : args.trim()
  return {
    text: unused === "" ? text : `${text}\n\n${unused}`,
    files: linkedFiles(template, context.promptDir),
  }
}

function parseArguments(args: string): { named: Map<string, string>; positional: string[] } {
  const named = new Map<string, string>()
  const positional: string[] = []
  for (const token of args.match(/(?:[^\s"]+|"[^"]*")+/g) ?? []) {
    const match = /^([\w-]+)=(.*)$/.exec(token)
    if (match?.[1] && match[2] !== undefined) named.set(match[1], unquote(match[2]))
    else positional.push(unquote(token))
  }
  return { named, positional }
}

function unquote(value: string): string {
  return value.replace(/^"(.*)"$/, "$1")
}

function uniqueInputs(template: string): string[] {
  return [...new Set([...template.matchAll(INPUT)].map((match) => match[1] ?? ""))]
}

function replaceWorkspaceVariables(template: string, workspace: string): string {
  const basename = workspace.split(/[\\/]/).pop() ?? workspace
  return template.replaceAll("${workspaceFolder}", workspace).replaceAll("${workspaceFolderBasename}", basename)
}

function linkedFiles(template: string, promptDir: string): { uri: string }[] {
  const targets = [...template.matchAll(MARKDOWN_LINK)]
    .map((match) => match[1] ?? "")
    .filter((target) => target !== "" && !target.startsWith("#") && !/^[a-z][a-z0-9+.-]*:/i.test(target))
    .map((target) => decodeURI(target.split("#")[0] ?? target))
  return [...new Set(targets)].map((target) => ({
    uri: pathToFileURL(isAbsolute(target) ? target : resolve(promptDir, target)).href,
  }))
}
