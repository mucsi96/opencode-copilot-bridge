import type { Plugin } from "@opencode/plugin"
import type { Catalog } from "./discovery/model.ts"
import type { CopilotLocations } from "./discovery/locations.ts"
import type { BridgeOptions } from "./options.ts"
import type { Logger } from "./shared/logger.ts"

/** The parts of the OpenCode plugin context the bridge uses. */
export type Host = Pick<Plugin.Context, "location" | "options" | "agent" | "command" | "skill" | "mcp" | "session" | "tool">

/** Holds the latest catalog; transforms read it every time OpenCode replays them. */
export interface CatalogStore {
  readonly current: Catalog
}

export interface FeatureContext {
  readonly host: Host
  readonly store: CatalogStore
  readonly locations: CopilotLocations
  readonly options: BridgeOptions
  readonly logger: Logger
}

/** One kind of Copilot configuration, wired into OpenCode. */
export interface FeatureHandle {
  /** Applies the latest catalog after files changed. */
  reload(): Promise<void>
}
