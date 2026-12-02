import { watch, type FSWatcher } from "node:fs"
import type { WatchTarget } from "../discovery/locations.ts"

export type StopWatching = () => void

/** Calls `onChange` once things settle after a change in any target. Missing folders are skipped. */
export function watchFolders(targets: readonly WatchTarget[], onChange: () => void, delayMs = 300): StopWatching {
  let timer: NodeJS.Timeout | undefined
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(onChange, delayMs)
  }
  const watchers = targets.flatMap(({ path, recursive }): FSWatcher[] => {
    try {
      return [watch(path, { recursive }, schedule)]
    } catch {
      return []
    }
  })
  return () => {
    clearTimeout(timer)
    watchers.forEach((watcher) => {
      watcher.close()
    })
  }
}
