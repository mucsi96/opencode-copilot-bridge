# opencode-copilot-bridge

Use your GitHub Copilot setup in [OpenCode 2](https://opencode.ai) without copying anything.

The plugin reads the files Copilot already uses (instructions, prompt files, skills, custom agents, and MCP servers) and adds them to OpenCode in memory. It doesn't write any files, and when you edit a Copilot file, OpenCode picks up the change without a restart.

## Install

Add it to `opencode.json`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@mucsi96/opencode-copilot-bridge"]
}
```

Requires OpenCode 2.

## What it loads

| Copilot file | In OpenCode |
| --- | --- |
| `.github/copilot-instructions.md`, `~/.copilot/copilot-instructions.md` | Added to every request |
| `.github/instructions/**/*.instructions.md` with `applyTo` | Added to the session the first time it reads or edits a matching file |
| `.github/prompts/*.prompt.md` | Slash commands |
| `.github/skills/*/SKILL.md` | Skills |
| `.github/agents/*.agent.md`, `.github/chatmodes/*.chatmode.md` | Agents |
| `.vscode/mcp.json`, `~/.copilot/mcp-config.json` | MCP servers |

Personal files under `~/.copilot/` (`instructions/`, `prompts/`, `skills/`, `agents/`) are loaded too. When the project and your personal folder have something with the same name, the project version is used.

Anything you have already set up in OpenCode with the same name (an agent, skill or MCP server) is left alone.

### Instructions

Instruction files without `applyTo` are skipped, because Copilot only uses those when you attach them yourself. `applyTo: "**"` means always on.

### Prompt files

Run a prompt file like any command: `/review focus on security`.

- `${input:name}` placeholders are filled from `name=value` arguments first, then from plain words in order. Anything left over is added after the prompt.
- If an input has no value, its placeholder text is shown to the model (`${input:name:component name}` becomes `<component name>`), so the model can ask for it.
- `${workspaceFolder}` and `${workspaceFolderBasename}` are filled in.
- Files the prompt links to (`[guide](../../docs/guide.md)`) are attached.
- If the prompt names an `agent`, the session switches to that agent first.

### Agents

- The agent's body is added to OpenCode's default prompt.
- `tools` becomes permission rules: everything not listed is denied. Built-in tool names (`search/codebase`, `editFiles`, `runInTerminal`, `web/fetch`, …) and MCP tools (`github/*`, `github/get_issue`) are mapped. If a tool can't be mapped, a warning is logged.
- `agents` limits which subagents the agent can call.
- `user-invocable: false` makes it a subagent. `disable-model-invocation: true` makes it a primary agent only.
- `model` is used if you map it in the `models` option, or if it's already a `provider/model` reference.

### MCP servers

`${env:NAME}`, `${workspaceFolder}` and `${userHome}` are filled in. Copilot asks for `${input:id}` values interactively. OpenCode can't do that, so the plugin looks them up in this order:

1. The plugin's `inputs` option
2. The `COPILOT_BRIDGE_INPUT_<ID>` environment variable (for example, `api-key` becomes `COPILOT_BRIDGE_INPUT_API_KEY`)
3. The input's `default` in `mcp.json`

If none of those has a value, the server is skipped and a warning is logged.

## Options

```jsonc
{
  "plugins": [
    {
      "package": "@mucsi96/opencode-copilot-bridge",
      "options": {
        // Load from ~/.copilot as well as the project (default: true)
        "userConfig": true,
        // Turn off parts you don't want: instructions, prompts, skills, agents, mcp
        "disable": ["mcp"],
        // Values for ${input:...} in MCP configs. For secrets, prefer the COPILOT_BRIDGE_INPUT_<ID> environment variable
        "inputs": { "region": "eu-west-1" },
        // Copilot model names to OpenCode models
        "models": { "Claude Sonnet 4.5 (copilot)": "github-copilot/claude-sonnet-4.5" },
        // Reload when files change (default: true)
        "watch": true
      }
    }
  ]
}
```

## Docs site

The website lives in `docs/` (Astro Starlight) and deploys to GitHub Pages on every push to `main`. Run it locally with `cd docs && npm install && npm run dev`.

## Development

```sh
npm install
npm run check      # types, lint and tests
npm run test:e2e   # runs the plugin in a real `opencode serve`; needs opencode installed
```

The tests follow the Testing Trophy:

- **Static checks:** strict TypeScript and type-aware ESLint.
- **Integration tests (most tests):** `test/*.test.ts` start the real plugin on real files in a temporary folder. A fake OpenCode replays transforms the same way OpenCode does, and the tests check what OpenCode would end up with.
- **Unit tests:** next to the code, only for tricky pure logic such as tool mapping, prompt rendering and JSONC parsing.
- **End-to-end:** `test/e2e` starts a real OpenCode server and checks its API.

## Credits

Ideas came from [opencode-rosetta](https://github.com/willem445/opencode-rosetta), [opencode-repo-instructions](https://github.com/twostone/opencode-repo-instructions), [opencode-copilot-plugin](https://github.com/brandonburrus/opencode-copilot-plugin), [opencode-copilot-instructions](https://github.com/ekroon/opencode-copilot-instructions) and open-copilot-bridge.

## License

MIT

## Releasing

Publishing to npm uses [trusted publishing](https://docs.npmjs.com/trusted-publishers) (OIDC), so no npm token is stored in the repository.

1. Bump `version` in `package.json` and merge to `main`.
2. Create a GitHub release with tag `v<version>`; the `Publish` workflow runs the checks and publishes with provenance.
