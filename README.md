![NPM Downloads](https://img.shields.io/npm/d18m/opencode-autoconfig-local-provider)

# opencode-autoconfig-local-provider

Add a local OpenAI-compatible server to OpenCode from the command palette: type an address, models are discovered over `/v1/models`, and the provider is written to `opencode.jsonc` for you.

Works with any server that exposes an OpenAI-compatible model list at `GET /v1/models`, for example LM Studio, llama.cpp server, Ollama (OpenAI-compatible endpoint), vLLM, or LocalAI.

License: MIT (see [LICENSE](LICENSE)).

## Requirements

- OpenCode with plugin support (current plugin API, `@opencode/plugin`)
- A running OpenAI-compatible server reachable from this machine

Bun is only needed if you want to hack on this repo itself (see Development).

## Install

### auto-magically from the cli

```bash
opencode plugin add opencode-autoconfig-local-provider
```

### manually from npm

Add the package to `plugins` in `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "opencode-autoconfig-local-provider"
  ]
}
```

Pin the version if you want.

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "opencode-autoconfig-local-provider@0.1.0"
  ]
}
```

### From GitHub

Clone this repo anywhere you like:

```sh
git clone https://github.com/Drewlius/opencode-autoconfig-local-provider.git
```

Then point `plugins` at the clone. Replace the path with wherever you cloned it:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "/path/to/opencode-local-provider"
  ]
}
```

## Usage

1. Restart or reload OpenCode if it was already running.
2. Open the command palette with `Ctrl+P` and run **Local Provider: Add from server address**. The slash form works too: `/local-provider`.
3. Type your server address. Bare `127.0.0.1:1234`, `http://127.0.0.1:1234`, and `http://127.0.0.1:1234/v1` all work. Trailing `/v1/models` or `/v1/chat/completions` suffixes are stripped and normalized to the `/v1` base.
4. Enter an API key if your server needs one, or leave it empty.

The plugin fetches `GET /v1/models`, derives a provider ID from the host (`local-1234` for loopback with a port, `local` for loopback without one, otherwise the first DNS label with `www` and `api` dropped), and writes one provider entry. Running it again against the same server refreshes the model list in place.

Agents can also call it directly through the `local_provider.add` tool with `address`, and if necessary `apiKey` skip if not configured.

Example of what gets written:

```jsonc
{
  "providers": {
    "local-1234": {
      "name": "Local (127.0.0.1:1234)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": {
        "baseURL": "http://127.0.0.1:1234/v1"
      },
      "models": {
        "some-model-ID": {
          "name": "some-model-ID",
          "limit": {
            "context": 1048576
          },
          "capabilities": {
            "input": [
              "text",
              "image"
            ],
            "output": [
              "text"
            ],
            "tools": true
          },
          "variants": [
            {
              "id": "low",
              "settings": {
                "reasoningEffort": "low"
              }
            },
            {
              "id": "medium",
              "settings": {
                "reasoningEffort": "medium"
              }
            },
            {
              "id": "high",
              "settings": {
                "reasoningEffort": "high"
              }
            }
          ],
          "type": "chat"
        }
      }
    }
  }
}
```

Details worth knowing:

- Model list parsing accepts `{ data: [{ id }] }`, a bare array, or `{ models: [...] }`. When the server reports them, `context_length` becomes `limit.context` and architecture modalities become model capabilities.
- Refresh preserves your hand edits: a custom model name, extra limits, custom variants, and an explicit tools capability survive. A legacy `modelID` field on a refreshed model is dropped, since the model key is now the real ID.
- Existing config is never rewritten blindly. The file is parsed as JSONC first, comments and unrelated keys are preserved, a backup copy is written next to the config as `opencode.jsonc.local-provider.bak`, and the new content is swapped in through a temp file. If the config cannot be parsed, the plugin refuses to touch it and tells you why.

## Options

Plugin options go in the object form of the `plugins` entry (not required for functionality):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "opencode-autoconfig-local-provider",
      "options": {
        "timeoutMs": 10000
        "configPath": ~/.config/opencode/opencode.jsonc
      }
    }
  ]
}
```

| Option | Default | Meaning |
| --- | --- | --- |
| `timeoutMs` | `5000` | Timeout for the `GET /v1/models` request, in milliseconds |
| `configPath` | `~/.config/opencode/opencode.jsonc` (or `~/opencode.json` if that file already exists there) | Config file the provider entry is written to. `$XDG_CONFIG_HOME/opencode` is honored when set |

## Security note: API keys

If you type an API key, it is written as plain text into `opencode.jsonc` under the provider settings, and the pre-write backup copy (`.local-provider.bak`) holds whatever the config contained before, keys included. No restrictive file permissions are set on either file.

Practical guidance:

- For keyless local servers (the common case), leave the key empty and nothing is stored.
- If your server requires a key, either accept the plain text storage in your own config file, or hand-write the `apiKey` to a file and point your `opencode.jsonc` `"apiKey": /path/to/file/containing/only/apiKey`. alternatively you can set and env variable and point `"apiKey": {env:YOUR_VARIABLE_NAME}` so OpenCode substitutes it at load time.
- Do not type `{env:...}` into the API key prompt itself. The value is used as-is for the discovery request.

## Platform note

The plugin writes the global user config at `~/.config/opencode/opencode.json(c)`, which is the global config location OpenCode uses on every platform. We do not write to the Managed system config (`/etc/opencode` on Linux, `%ProgramData%\opencode` on Windows, `/Library/Application Support/opencode` on macOS).

Developed and tested on Linux. Other platforms follow the OpenCode global config path above and are untested.

## Development

```sh
bun install
bun test
bun run typecheck
```

Tests live in `test/` and cover address normalization, provider ID derivation, model parsing, and config writing.

## License

MIT. See [LICENSE](LICENSE).
