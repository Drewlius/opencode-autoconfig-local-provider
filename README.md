![NPM Downloads](https://img.shields.io/npm/d18m/opencode-autoconfig-local-provider)

# opencode-autoconfig-local-provider

Add a local OpenAI-compatible server to OpenCode from the Desktop app or the terminal TUI. You type an address, and that is your whole job. You never edit `opencode.jsonc`.

Setting up a provider by hand means normalizing the address, calling `/v1/models`, parsing whatever shape your server returns, deriving a provider ID and names, picking up context limits and capabilities, and splicing the result into a JSONC config file without breaking comments or existing settings. That parsing and config writing is the fiddly part, and it is already done here. Your only input is the server address, plus an API key if your server needs one.

Works with any server that exposes an OpenAI-compatible model list at `GET /v1/models`, for example LM Studio, llama.cpp server, Ollama (OpenAI-compatible endpoint), vLLM, or LocalAI.

License: MIT (see [LICENSE](LICENSE)).

## Requirements

- Current OpenCode 2.x, Desktop app and/or terminal TUI
- A running OpenAI-compatible endpoint

## Install

One command. It registers the plugin in your global config for you:

```bash
opencode plugin add opencode-autoconfig-local-provider
```

## Using it

Both interfaces run the same command: **Local Provider: Add from server address**.

### OpenCode Desktop (GUI)

1. On the first Desktop launch after installing, Desktop asks you to confirm the plugin's GUI part. It lists one capability, `server-rpc`, which lets the GUI call the plugin's own server part. Approve it.
2. Open the command palette and run **Local Provider: Add from server address**, or type `/local-provider 127.0.0.1:1234` in a session.
3. The prompts ask for the address (skipped when given as the slash argument), then an optional API key. Key entry is masked in Desktop.
4. Manage or reload the GUI part any time in Settings > Extensions > Plugins.

### Terminal TUI

1. Press `Ctrl+P` and run **Local Provider: Add from server address**, or type `/local-provider 127.0.0.1:1234`.
2. Same prompts as above: address if not given, then an optional API key.

### From an agent

Both interfaces also expose a `local_provider.add` tool, so you can just tell your agent "add my LM Studio at 127.0.0.1:1234" and it will call the tool with the address (and an `apiKey` only if one is needed).

Address forms accepted: bare `127.0.0.1:1234`, `http://127.0.0.1:1234`, `http://127.0.0.1:1234/v1`. Trailing `/v1/models` or `/v1/chat/completions` suffixes are normalized to the `/v1` base.

## What the plugin handles for you

- Discovery and parsing: fetches `GET /v1/models` and accepts the common response shapes (`{ data: [{ id }] }`, a bare array, or `{ models: [...] }`), including `context_length` and architecture modalities when the server reports them.
- Provider entry construction: derives the provider ID from the host (`local-1234` for loopback with a port, `local` without one, otherwise the first DNS label), and writes name, base URL, models, context limits, capabilities, and low/medium/high reasoning variants.
- Safe config writing: your config is parsed as JSONC first, comments and unrelated settings are preserved, a backup copy is written next to the config as `opencode.jsonc.local-provider.bak`, and the update is swapped in atomically. If the config cannot be parsed, the plugin refuses to touch it and tells you why.
- Refresh: running it again against the same server updates the model list in place and preserves your custom model names, extra limits, custom variants, and tools capability.

## API keys

Leave the key empty for keyless local servers, which is the common case, and nothing secret is stored. If you enter a key, it is written as plain text into your config and into the backup copy. Know that before typing one.

## Notes

- Discovery requests time out after 5 seconds by default.
- Developed and tested on Linux. Other platforms use the same OpenCode global config location and are untested.

## Development

```sh
git clone https://github.com/Drewlius/opencode-autoconfig-local-provider.git
bun install
bun test
bun run typecheck
```

Tests in `test/` cover address normalization, provider ID derivation, model parsing, and config writing.

## License

MIT. See [LICENSE](LICENSE).
