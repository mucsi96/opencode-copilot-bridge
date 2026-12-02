import { isAbsolute, join, relative } from "node:path"

/** The folders Copilot reads its configuration from, for one project. */
export interface CopilotLocations {
  readonly workspace: string
  readonly home: string
  /** Project `.github` folders first, then `~/.copilot` when user config is enabled. */
  readonly configRoots: readonly string[]
  readonly vscodeMcpFiles: readonly string[]
  readonly cliMcpFiles: readonly string[]
}

export function resolveLocations(input: { workspace: string; home: string; userConfig: boolean }): CopilotLocations {
  const { workspace, home, userConfig } = input
  const userRoot = join(home, ".copilot")
  return {
    workspace,
    home,
    configRoots: [join(workspace, ".github"), ...(userConfig ? [userRoot] : [])],
    vscodeMcpFiles: [join(workspace, ".vscode", "mcp.json")],
    cliMcpFiles: userConfig ? [join(userRoot, "mcp-config.json")] : [],
  }
}

/** A short, readable form of `path` for ids and log messages. */
export function displayPath(locations: CopilotLocations, path: string): string {
  const fromWorkspace = relative(locations.workspace, path)
  if (!fromWorkspace.startsWith("..") && !isAbsolute(fromWorkspace)) return fromWorkspace
  const fromHome = relative(locations.home, path)
  if (!fromHome.startsWith("..") && !isAbsolute(fromHome)) return `~/${fromHome}`
  return path
}

export interface WatchTarget {
  readonly path: string
  readonly recursive: boolean
}

const CONFIG_FOLDERS = ["instructions", "prompts", "skills", "agents", "chatmodes"]

/** What to watch for changes. Config roots are watched shallowly, as `~/.copilot` also holds logs and sessions. */
export function watchTargets(locations: CopilotLocations): WatchTarget[] {
  return [
    ...locations.configRoots.flatMap((root) => [
      { path: root, recursive: false },
      ...CONFIG_FOLDERS.map((folder) => ({ path: join(root, folder), recursive: true })),
    ]),
    { path: join(locations.workspace, ".vscode"), recursive: false },
  ]
}
