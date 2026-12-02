import { Plugin } from "@opencode/plugin"
import { startBridge } from "./bridge.ts"

export default Plugin.define({
  id: "copilot-bridge",
  setup: (context) => startBridge(context),
})
