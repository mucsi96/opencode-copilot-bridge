# opencode-copilot-bridge

[![npm](https://img.shields.io/npm/v/@mucsi96/opencode-copilot-bridge)](https://www.npmjs.com/package/@mucsi96/opencode-copilot-bridge)

Use your GitHub Copilot setup in [OpenCode 2](https://opencode.ai) without copying anything.

The plugin reads the files Copilot already uses (instructions, prompt files, skills, custom agents and MCP servers) and adds them to OpenCode in memory. Nothing is written to disk, and edits are picked up without a restart.

📖 **Docs: [mucsi96.github.io/opencode-copilot-bridge](https://mucsi96.github.io/opencode-copilot-bridge/)**: [installing](https://mucsi96.github.io/opencode-copilot-bridge/guides/install/), [how it works](https://mucsi96.github.io/opencode-copilot-bridge/guides/how-it-works/) and [everything it loads](https://mucsi96.github.io/opencode-copilot-bridge/guides/features/).

## Install

```jsonc
// opencode.json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@mucsi96/opencode-copilot-bridge"]
}
```

Options are described [on the site](https://mucsi96.github.io/opencode-copilot-bridge/guides/install/#options).

## Development

```sh
npm install
npm run check      # types, lint, tests and the bundle in dist/
npm run test:e2e   # needs opencode installed
```

The website is in `docs/` (`cd docs && npm install && npm run dev`) and deploys from `main`.

To release, bump `version` in `package.json`, merge, and publish a GitHub release tagged `v<version>`. The `Publish` workflow pushes it to npm with trusted publishing.

## Credits

Ideas came from [opencode-rosetta](https://github.com/willem445/opencode-rosetta), [opencode-repo-instructions](https://github.com/twostone/opencode-repo-instructions), [opencode-copilot-plugin](https://github.com/brandonburrus/opencode-copilot-plugin), [opencode-copilot-instructions](https://github.com/ekroon/opencode-copilot-instructions) and open-copilot-bridge.

## License

MIT
