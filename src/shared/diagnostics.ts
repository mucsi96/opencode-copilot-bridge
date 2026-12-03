import { appendFileSync, mkdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

export type WriteDiagnostics = (lines: readonly string[]) => void

const MAX_BYTES = 1024 * 1024

/** `$XDG_STATE_HOME/opencode/copilot-bridge.log`, which defaults to `~/.local/state/opencode/copilot-bridge.log`. */
export function defaultLogFile(home: string, env: Readonly<Record<string, string | undefined>>): string {
  return join(env.XDG_STATE_HOME || join(home, ".local", "state"), "opencode", "copilot-bridge.log")
}

/** Appends timestamped lines to `path`, starting over once it grows past 1 MB. Failures never break the plugin. */
export function fileDiagnostics(path: string): WriteDiagnostics {
  return (lines) => {
    try {
      mkdirSync(dirname(path), { recursive: true })
      const text = lines.map((line) => `${new Date().toISOString()} ${line}\n`).join("")
      if (fileSize(path) > MAX_BYTES) writeFileSync(path, text)
      else appendFileSync(path, text)
    } catch {
      // Diagnostics are best effort.
    }
  }
}

function fileSize(path: string): number {
  try {
    return statSync(path).size
  } catch {
    return 0
  }
}
