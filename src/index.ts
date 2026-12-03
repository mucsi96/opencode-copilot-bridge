import type { Plugin } from "@opencode/plugin"
import { startBridge } from "./bridge.ts"

// A plain object rather than `Plugin.define`, so the plugin needs nothing from `@opencode/plugin` at runtime.
const plugin: Plugin.Plugin = {
  id: "copilot-bridge",
  setup: (context) => startBridge(context),
}

export default plugin
