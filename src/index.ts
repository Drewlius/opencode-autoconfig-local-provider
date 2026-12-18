import { Plugin } from "@opencode/plugin"
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import {
  buildProviderEntry,
  deriveProviderName,
  existingProviders,
  fetchModels,
  normalizeAddress,
  resolveProviderID,
  upsertProvider,
} from "./core.js"
import { LocalProvider } from "./rpc.js"

function globalConfigDir(): string {
  const xdg = process.env.XDG_CONFIG_HOME
  return xdg ? join(xdg, "opencode") : join(homedir(), ".config", "opencode")
}

function resolveConfigPath(option: unknown): string {
  if (typeof option === "string" && option.trim()) return option
  const dir = globalConfigDir()
  const jsonc = join(dir, "opencode.jsonc")
  if (existsSync(jsonc)) return jsonc
  const json = join(dir, "opencode.json")
  if (existsSync(json)) return json
  return jsonc
}

export default Plugin.define({
  id: "opencode-local-provider",
  async setup(ctx) {
    const timeoutMs =
      typeof ctx.options.timeoutMs === "number" && ctx.options.timeoutMs > 0 ? ctx.options.timeoutMs : 5000
    const configPath = resolveConfigPath(ctx.options.configPath)

    async function addProvider(input: { address: string; apiKey?: string; providerID?: string }) {
      const { baseURL, modelsURL } = normalizeAddress(input.address)
      const models = await fetchModels(modelsURL, input.apiKey, timeoutMs)

      const text = existsSync(configPath) ? readFileSync(configPath, "utf8") : ""
      const providers = existingProviders(text)
      const providerID = resolveProviderID(baseURL, input.providerID, providers)
      const existing = providers[providerID]
      const entry = buildProviderEntry({
        name: existing?.settings?.baseURL === baseURL && existing.name ? existing.name : deriveProviderName(baseURL),
        baseURL,
        apiKey: input.apiKey,
        existingApiKey: providers[providerID]?.settings?.apiKey,
        existingModels: providers[providerID]?.models,
        models,
      })
      const next = upsertProvider(text, providerID, entry)

      if (existsSync(configPath)) writeFileSync(`${configPath}.local-provider.bak`, text)
      mkdirSync(dirname(configPath), { recursive: true })
      const tmp = `${configPath}.local-provider.tmp`
      writeFileSync(tmp, next.endsWith("\n") ? next : `${next}\n`)
      renameSync(tmp, configPath)

      return {
        providerID,
        name: entry.name,
        baseURL,
        modelsURL,
        configPath,
        models: models.map((m) => ({ id: m.id, name: m.name })),
      }
    }

    await ctx.rpc.register(LocalProvider, {
      add: async (input, context) => {
        const args = input as { address: string; apiKey?: string; providerID?: string }
        try {
          return await addProvider(args)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          return context.error("failed", message, { message })
        }
      },
    })
  },
})
