![NPM Downloads](https://img.shields.io/npm/d18m/opencode-autoconfig-local-provider)

# opencode-autoconfig-local-provider

Add an OpenAI-compatible server to OpenCode.
Desigend for local but remote should also work. 
In theory Any endpoint that exposes `/v1/models` should work.
Open the command pallete in opencode usually `ctrl + p` 
You type the server address and ab apiKey (if needed, skip otherwise, just press enter).
The plugin discovers the models and writes the entries into your global `opencode.jsonc`. Thats it, No more manual entries required.

## Requirements

- `opencode-desktop` 2.6.4 or newer. 
- Any older versions will only work with the oepncode-tui `opencode`
- An OpenAI-compatible endpoint to connect to. Designed for Local. 
> However, may work with a remote OpenAI compatible endpoint that opencode has not pre configured, you can try. I ahve not tried that specfici use case but in theory it should work.

## Install

```bash
opencode plugin add opencode-autoconfig-local-provider
```

This registers the plugin in your global config.

- Desktop and the TUI both run the same command from the command palette `ctrp + p`:
- **Local Provider: Add from server address**


## Using it

### OpenCode Desktop (GUI) 
- `opencode-desktop`

- On the first launch after installing, `opencode-desktop` asks you to confirm the plugin. It states that the plugin wants to use `server-rpc`. That capability allows the plugin communication with the server. Approve it for the plugin to function.
- Open the command palette `ctrl + p` and search for **Local Provider: Add from server address**. it will be listed there.
- Enter the server address. Then enter an API key, or leave it empty if there is not one confiugred on the server.

### Terminal TUI 
- `opencode`

1. Open the command pallete `ctrl + p` and run **Local Provider: Add from server address**.
2. Enter the server address. Then enter an API key or leave it empty if there is not one configured on the server.

### Acceptable Server Addresses'
 
- `127.0.0.1:1234`
- `http://127.0.0.1:1234`, 
- `http://127.0.0.1:1234/v1`
- `localhost:1234`
- `http://localhost:1234`
- `http://localhost:1234/v1`
> A trailing `/v1/models` or `/v1/chat/completions` is normalized to the `/v1` base.
>> you can also try with a remote server that has /v1/models this is unverified though and has not been tested.

## Under the Hood

- Plugin reaches out to any OpenAI compatible server that has `/v1/models`. It accepts three response shapes: 
> `{ data: [{ id }] }`, a bare array, and `{ models: [...] }`.
- Plugin reads and sets: `context_length` and input/output modes when the server reports them.
- Plugin sets providerID from the host. localhost:1234 gives you `local-1234` in your providers list.
- Plugin also write low, medium, and high reasoning variants.
- Verifies your config before wrtiing, Comments and unrelated settings are preserved. If the config cannot be parsed, it refuses to write to it.
- Before writing, a backup is saved as `opencode.jsonc.local-provider.bak`.
- Running it again for the same server is idempotent and updates the model list in place without damaging any manual changes or tweaks you may have had to make manually.
- The point of this conifg however is so you do not have to go in there and make any hand changes. If you experience issues where you are forced to make a manual change please provide me an issue report and I will promptly address it.

## API keys

Leave the key empty `press enter` for local servers if you did not explicitly configure one for your server, you would know if you did. If you enter a key, it is written as plain text into your `opencode.jsonc` config. you can mitigate this if you want to, by setting the apiKey in `opencode.jsonc` to → `"apiKey": /path/to/file/containing/only/apiKey`. alternatively you can set an exported env variable like this → `"apiKey": {env:YOUR_VARIABLE_NAME}` so OpenCode substitutes it at load time.

## Notes

- Discovery requests time out after 5 seconds by default.
- Developed and tested on Linux. Other platforms are untested.
- Should work on other platforms though. If it doesn't make an issue report or contribute a PR :)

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
