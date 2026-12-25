![NPM Downloads](https://img.shields.io/npm/d18m/opencode-autoconfig-local-provider)

# opencode-autoconfig-local-provider

- Add a Local OpenAI-compatible server to OpenCode.
- Desigend for local but remote should work (remote not tested).
- In theory Any endpoint that is openai chat/completions compatible and exposes `/v1/models` endpoint should work.
- Open the command pallete in opencode usually `ctrl + p`
- search for **Local Provider: Add from server address**
- input the server address and apiKey (if needed, skip apiKey otherwise, just press enter).
- The plugin discovers the models and writes the entries into your global `opencode.jsonc`. Thats it, No more manual entries required.

## Requirements

- `opencode-desktop` 2.6.4 or newer. 
- Any older versions will only work with the oepncode-tui `opencode`
- An OpenAI-compatible endpoint to connect to. Designed for Local. 
> However, may work with a remote OpenAI compatible endpoint that opencode has not pre configured, you can try. I have not tried that specific use case but in theory it should work.

## Install

```sh
opencode plugin add opencode-autoconfig-local-provider
```

This registers the plugin in your global config.

- Desktop and the TUI both share the same entry point, from the command palette `ctrp + p`:
- search for -> **Local Provider: Add from server address**


## Using it

### OpenCode Desktop (GUI) 
- ```opencode-desktop```

- On the first launch after installing the plugin, `opencode-desktop` asks you to confirm the plugin. It states that the plugin wants to use `server-rpc`. That capability allows the plugin communication with the server. Approve it for the plugin to function.
- Open the command palette `ctrl + p` and search for **Local Provider: Add from server address**. It will be listed in the command palette. If its not present ensure that the plugin got installed properly, reload opencode `opencode reload` && `opencode service restart` && `opencode plugin check`
- Enter the server address. Then enter an API key, or leave it empty if there is not one confiugred on the server.

### Terminal TUI 
 `opencode`

1. Open the command pallete `ctrl + p` and run **Local Provider: Add from server address**. If its not present ensure that the plugin got installed properly you can run these commands after closing opencode ->
   
```sh
opencode reload 
opencode service restart
opencode plugin check`
```

2. Enter the server address. Then enter an API key or leave it empty if there is not one configured on the server.

### Acceptable Server Addresses'
 
- `127.0.0.1:1234`
- `127.0.0.1:1234/v1`
- `http://127.0.0.1:1234`
- `https://127.0.0.1:1234`
- `http://127.0.0.1:1234/v1`
- `https://127.0.0.1:1234/v1`
- `localhost:1234`
- `localhost:1234/v1`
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
- The point of this plugin is to minimize the time spent in the config `.json` and reduce the need to make any hand edits.
- If you experience issues where you are forced to make a manual changes to the config with something this plugin should handle, please create an issue report and I will promptly address it.

## API Keys

- Leave the apiKey entry empty `press enter` for local servers if you did not explicitly configure one for your server, you would know if you did. If you enter a key, it is written as plain text into your `opencode.jsonc` config.

## Notes

- Discovery requests time out after 5 seconds by default.
- Developed and tested on Linux. Other platforms are untested.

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
