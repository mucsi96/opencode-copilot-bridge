import { homedir } from "node:os"
import { loadCatalog, summarize } from "./discovery/catalog.ts"
import { resolveLocations, watchTargets, type WatchTarget } from "./discovery/locations.ts"
import { EMPTY_CATALOG, type Catalog } from "./discovery/model.ts"
import { registerAgents } from "./features/agents.ts"
import { registerInstructions } from "./features/instructions.ts"
import { registerMcpServers } from "./features/mcp.ts"
import { registerPrompts } from "./features/prompts.ts"
import { registerSkills } from "./features/skills.ts"
import type { FeatureContext, FeatureHandle, Host } from "./host.ts"
import { parseOptions, type Feature } from "./options.ts"
import { createConsoleLogger, type Logger } from "./shared/logger.ts"
import { watchFolders, type StopWatching } from "./shared/watch.ts"

export interface BridgeDependencies {
  readonly home: string
  readonly env: Readonly<Record<string, string | undefined>>
  readonly logger: Logger
  readonly watch: (targets: readonly WatchTarget[], onChange: () => void) => StopWatching
}

const defaultDependencies: BridgeDependencies = {
  home: homedir(),
  env: process.env,
  logger: createConsoleLogger("copilot-bridge"),
  watch: watchFolders,
}

const FEATURES: Readonly<Record<Feature, (context: FeatureContext) => Promise<FeatureHandle>>> = {
  instructions: registerInstructions,
  prompts: registerPrompts,
  skills: registerSkills,
  agents: registerAgents,
  mcp: registerMcpServers,
}

/** Loads the Copilot configuration, wires it into OpenCode and keeps it current. Returns a cleanup function. */
export async function startBridge(host: Host, overrides: Partial<BridgeDependencies> = {}): Promise<() => void> {
  const { home, env, logger, watch } = { ...defaultDependencies, ...overrides }
  const options = parseOptions(host.options)
  const locations = resolveLocations({ workspace: host.location.directory, home, userConfig: options.userConfig })

  const store: { current: Catalog } = { current: EMPTY_CATALOG }
  const refresh = async () => {
    store.current = await loadCatalog(locations, options, env)
    store.current.warnings.forEach((warning) => {
      logger.warn(warning)
    })
    logger.info(summarize(store.current))
  }
  await refresh()

  const context: FeatureContext = { host, store, locations, options, logger }
  const enabled = (Object.keys(FEATURES) as Feature[]).filter((feature) => !options.disabled.has(feature))
  const handles = await Promise.all(enabled.map((feature) => FEATURES[feature](context)))

  if (!options.watch) return () => undefined
  return watch(watchTargets(locations), () => {
    void refresh()
      .then(() => Promise.all(handles.map((handle) => handle.reload())))
      .catch((error: unknown) => {
        logger.warn(`Reload failed: ${error instanceof Error ? error.message : String(error)}`)
      })
  })
}
