import { existsSync } from "node:fs"
import { delimiter, dirname, isAbsolute, join, relative, resolve } from "node:path"

/** The folders Copilot reads its configuration from, for one project. */
export interface CopilotLocations {
  readonly workspace: string
  readonly home: string
  /** The workspace and its parent folders up to the Git root, nearest first. */
  readonly projectDirs: readonly string[]
  /** Project `.github` folders (nearest first), then the user's Copilot home when user config is enabled. */
  readonly configRoots: readonly string[]
  /** Skill folders: `skills` in every config root, then `COPILOT_SKILLS_DIRS`. */
  readonly skillDirs: readonly string[]
  /** Extra instruction folders from `COPILOT_CUSTOM_INSTRUCTIONS_DIRS`. */
  readonly instructionDirs: readonly string[]
  /** MCP config files, nearest first. Each may list servers under `servers` or `mcpServers`. */
  readonly mcpFiles: readonly string[]
}

type Env = Readonly<Record<string, string | undefined>>

export function resolveLocations(input: {
  workspace: string
  home: string
  userConfig: boolean
  env?: Env
}): CopilotLocations {
  const { workspace, home, userConfig, env = {} } = input
  const projectDirs = projectFolders(workspace)
  const userRoot = env.COPILOT_HOME ? resolve(home, expandHome(env.COPILOT_HOME, home)) : join(home, ".copilot")
  const configRoots = [...projectDirs.map((dir) => join(dir, ".github")), ...(userConfig ? [userRoot] : [])]
  return {
    workspace,
    home,
    projectDirs,
    configRoots,
    skillDirs: [...configRoots.map((root) => join(root, "skills")), ...dirList(env.COPILOT_SKILLS_DIRS, workspace, home)],
    instructionDirs: dirList(env.COPILOT_CUSTOM_INSTRUCTIONS_DIRS, workspace, home),
    mcpFiles: [
      ...projectDirs.flatMap((dir) => [
        join(dir, ".vscode", "mcp.json"),
        join(dir, ".mcp.json"),
        join(dir, ".github", "mcp.json"),
      ]),
      ...(userConfig ? [join(userRoot, "mcp-config.json")] : []),
    ],
  }
}

/** `workspace` and each parent up to the folder holding `.git`. Just `workspace` outside a Git repository. */
function projectFolders(workspace: string): string[] {
  const dirs: string[] = []
  let dir = resolve(workspace)
  for (;;) {
    dirs.push(dir)
    if (existsSync(join(dir, ".git"))) return dirs
    const parent = dirname(dir)
    if (parent === dir) return [resolve(workspace)]
    dir = parent
  }
}

/** Splits a list of folders separated by commas or the platform path delimiter. */
function dirList(value: string | undefined, workspace: string, home: string): string[] {
  if (!value) return []
  return value
    .split(new RegExp(`[,${delimiter === ";" ? ";" : ":"}]`))
    .map((item) => item.trim())
    .filter((item) => item !== "")
    .map((item) => resolve(workspace, expandHome(item, home)))
}

function expandHome(path: string, home: string): string {
  return path === "~" || path.startsWith("~/") ? join(home, path.slice(1)) : path
}

/** A short, readable form of `path` for ids and log messages. */
export function displayPath(locations: CopilotLocations, path: string): string {
  const root = locations.projectDirs.at(-1) ?? locations.workspace
  const fromRoot = relative(root, path)
  if (!fromRoot.startsWith("..") && !isAbsolute(fromRoot)) return fromRoot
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
  const targets: WatchTarget[] = [
    ...locations.configRoots.flatMap((root) => [
      { path: root, recursive: false },
      ...CONFIG_FOLDERS.map((folder) => ({ path: join(root, folder), recursive: true })),
    ]),
    ...locations.skillDirs.map((path) => ({ path, recursive: true })),
    ...locations.instructionDirs.flatMap((dir) => [
      { path: dir, recursive: false },
      { path: join(dir, ".github"), recursive: false },
      { path: join(dir, "instructions"), recursive: true },
      { path: join(dir, ".github", "instructions"), recursive: true },
    ]),
    ...locations.mcpFiles.map((file) => ({ path: dirname(file), recursive: false })),
  ]
  const seen = new Set<string>()
  return targets.filter((target) => {
    const key = `${target.path}:${String(target.recursive)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
