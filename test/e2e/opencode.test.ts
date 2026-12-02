import { spawn, type ChildProcess } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

const PASSWORD = "copilot-bridge-e2e"
const PLUGIN = resolve(import.meta.dirname, "../..")

const project: Record<string, string> = {
  "opencode.json": JSON.stringify({ plugins: [PLUGIN] }),
  ".github/agents/reviewer.agent.md": "---\ndescription: Reviews code\ntools: [read]\n---\nYou review code.",
  ".github/prompts/greet.prompt.md": "---\ndescription: Greet someone\n---\nSay hi to ${input:name}.",
  ".github/skills/release/SKILL.md": "---\nname: release\ndescription: Cut a release\n---\nTag and publish.",
  ".vscode/mcp.json": JSON.stringify({ servers: { docs: { type: "http", url: "http://127.0.0.1:9/mcp" } } }),
}

/** Runs the plugin inside a real `opencode serve`. Enable with `npm run test:e2e`. */
describe.runIf(process.env.E2E)("in a real OpenCode server", () => {
  let root: string
  let server: ChildProcess
  let get: (path: string) => Promise<unknown>

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "copilot-bridge-e2e-"))
    for (const [path, content] of Object.entries(project)) {
      await mkdir(dirname(join(root, path)), { recursive: true })
      await writeFile(join(root, path), content)
    }
    const port = await freePort()
    server = spawn("opencode", ["serve", "--port", String(port)], {
      cwd: root,
      env: { ...process.env, OPENCODE_PASSWORD: PASSWORD },
      stdio: "ignore",
    })
    const auth = `Basic ${Buffer.from(`opencode:${PASSWORD}`).toString("base64")}`
    get = async (path) => {
      const url = `http://127.0.0.1:${port}${path}?location[directory]=${encodeURIComponent(root)}`
      const response = await fetch(url, { headers: { authorization: auth } })
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`)
      return ((await response.json()) as { data: unknown }).data
    }
    await eventually(async () => {
      expect(await get("/api/command")).toContainEqual(expect.objectContaining({ name: "greet" }))
    })
  }, 60_000)

  afterAll(async () => {
    server.kill()
    await rm(root, { recursive: true, force: true })
  })

  it("adds prompt files as commands", async () => {
    expect(await get("/api/command")).toContainEqual({ name: "greet", description: "Greet someone" })
  })

  it("adds the custom agent with its tool permissions", async () => {
    expect(await get("/api/agent/reviewer")).toMatchObject({
      description: "Reviews code",
      mode: "all",
      permissions: expect.arrayContaining([
        { action: "*", resource: "*", effect: "deny" },
        { action: "read", resource: "*", effect: "allow" },
      ]) as unknown,
    })
  })

  it("adds the skill", async () => {
    expect(await get("/api/skill")).toContainEqual(
      expect.objectContaining({ id: "release", path: join(root, ".github/skills/release/SKILL.md") }),
    )
  })

  it("adds the MCP server", async () => {
    expect(await get("/api/mcp")).toContainEqual(expect.objectContaining({ name: "docs" }))
  })
})

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const probe = createServer().listen(0, () => {
      const address = probe.address()
      probe.close(() => {
        if (address && typeof address === "object") resolvePort(address.port)
        else reject(new Error("No free port"))
      })
    })
  })
}

async function eventually(assertion: () => Promise<void>, timeoutMs = 45_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      await assertion()
      return
    } catch (error) {
      if (Date.now() > deadline) throw error
      await new Promise((wait) => setTimeout(wait, 500))
    }
  }
}
