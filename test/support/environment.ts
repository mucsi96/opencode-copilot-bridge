import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { startBridge, type BridgeDependencies } from "../../src/bridge.ts"
import type { Logger } from "../../src/shared/logger.ts"
import { FakeOpenCode, type FakeOpenCodeSetup } from "./fake-opencode.ts"

export type Files = Readonly<Record<string, string>>

export interface TestEnvironment {
  readonly workspace: string
  readonly home: string
  readonly openCode: FakeOpenCode
  readonly warnings: string[]
  /** Lines written to the diagnostics log. */
  readonly diagnostics: string[]
  /** Simulates a file change; the bridge reloads as it would after the watcher fires. */
  readonly changeFiles: (files: { workspace?: Files; home?: Files }) => Promise<void>
}

interface StartOptions extends Omit<FakeOpenCodeSetup, "directory"> {
  readonly workspace?: Files
  /** Files in the folder that holds the workspace; `.git` there makes it the repository root. */
  readonly parent?: Files
  /** Where OpenCode runs, relative to the workspace. */
  readonly directory?: string
  readonly home?: Files
  readonly env?: Record<string, string>
}

const cleanups: (() => Promise<void>)[] = []

export async function cleanUp(): Promise<void> {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()))
}

/** Writes the given files into a fresh workspace and home folder, then starts the bridge against a fake OpenCode. */
export async function startWithFiles(options: StartOptions = {}): Promise<TestEnvironment> {
  const root = await mkdtemp(join(tmpdir(), "copilot-bridge-"))
  cleanups.push(() => rm(root, { recursive: true, force: true }))
  const workspace = join(root, "workspace")
  const home = join(root, "home")
  await mkdir(workspace, { recursive: true })
  await writeFiles(root, options.parent ?? {})
  await writeFiles(workspace, options.workspace ?? {})
  await writeFiles(home, options.home ?? {})

  const warnings: string[] = []
  const diagnostics: string[] = []
  const logger: Logger = { info: () => undefined, warn: (message) => warnings.push(message) }
  let onChange: (() => void) | undefined
  const dependencies: BridgeDependencies = {
    home,
    env: options.env ?? {},
    logger,
    diagnostics: (lines) => diagnostics.push(...lines),
    watch: (_targets, callback) => {
      onChange = callback
      return () => undefined
    },
  }

  const directory = join(workspace, options.directory ?? "")
  await mkdir(directory, { recursive: true })
  const openCode = new FakeOpenCode({ ...options, directory })
  await startBridge(openCode.host, dependencies)

  return {
    workspace,
    home,
    openCode,
    warnings,
    diagnostics,
    changeFiles: async (files) => {
      await writeFiles(workspace, files.workspace ?? {})
      await writeFiles(home, files.home ?? {})
      const reloadsBefore = openCode.reloads.length
      onChange?.()
      await waitFor(() => openCode.reloads.length > reloadsBefore)
    },
  }
}

async function writeFiles(root: string, files: Files): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, content)
  }
}

async function waitFor(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100 && !condition(); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}
