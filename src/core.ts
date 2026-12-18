import { modify, applyEdits, parse as parseJsonc, type ParseError } from "jsonc-parser"

export type DiscoveredModel = {
  id: string
  name: string
  contextLength?: number
  input?: string[]
  output?: string[]
}

export type ExistingModel = {
  name?: string
  modelID?: string
  limit?: {
    context?: number
    input?: number
    output?: number
    [key: string]: unknown
  }
  capabilities?: {
    input?: string[]
    output?: string[]
    [key: string]: unknown
  }
  [key: string]: unknown
}

export type NormalizedAddress = {
  baseURL: string
  modelsURL: string
}

const MODEL_SUFFIXES = ["/v1/chat/completions", "/chat/completions", "/v1/models", "/models"]

export function normalizeAddress(input: string): NormalizedAddress {
  const raw = input.trim()
  if (!raw) throw new Error("Server address is empty")
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    throw new Error(`Not a valid address: ${input}`)
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new Error(`Only http(s) addresses are supported: ${input}`)
  url.username = ""
  url.password = ""
  url.hash = ""
  url.search = ""

  let path = url.pathname.replace(/\/+$/, "")
  for (const suffix of MODEL_SUFFIXES) {
    if (path.endsWith(suffix)) {
      path = path.slice(0, -suffix.length).replace(/\/+$/, "")
      if (suffix.startsWith("/v1")) path += "/v1"
      else if (!path.endsWith("/v1") && path !== "" && !path.split("/").includes("v1")) path += "/v1"
      break
    }
  }
  if (path === "") path = "/v1"
  url.pathname = path

  const baseURL = url.toString().replace(/\/+$/, "")
  return { baseURL, modelsURL: `${baseURL}/models` }
}

function sanitizeID(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function deriveProviderID(baseURL: string): string {
  const url = new URL(baseURL)
  const host = url.hostname
  const isIP = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")
  const isLocal = isIP || host === "localhost" || host.endsWith(".local")
  if (isLocal) return url.port ? `local-${url.port}` : "local"
  const labels = host
    .split(".")
    .map(sanitizeID)
    .filter((label) => label && label !== "www" && label !== "api")
  return labels[0] ?? "local"
}

export function deriveProviderName(baseURL: string): string {
  const url = new URL(baseURL)
  const host = url.hostname
  const isIP = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")
  if (isIP || host === "localhost" || host.endsWith(".local"))
    return url.port ? `Local (${host}:${url.port})` : `Local (${host})`
  return host
}

export function resolveProviderID(
  baseURL: string,
  requested: string | undefined,
  existing: Record<string, { settings?: { baseURL?: string } } | undefined>,
): string {
  if (requested?.trim()) {
    const id = sanitizeID(requested.trim())
    if (!id) throw new Error(`Not a valid provider ID: ${requested}`)
    return id
  }
  const candidate = deriveProviderID(baseURL)
  let id = candidate
  let n = 2
  while (existing[id]) {
    const existingURL = existing[id]?.settings?.baseURL
    if (existingURL && sameServer(existingURL, baseURL)) break
    if (!existingURL) break
    id = `${candidate}-${n}`
    n += 1
  }
  return id
}

function sameServer(a: string, b: string): boolean {
  if (a === b) return true
  try {
    const ua = new URL(a)
    const ub = new URL(b)
    const loopback = (host: string) =>
      host === "localhost" || host === "127.0.0.1" || host === "::1" ? "loopback" : host
    return (
      ua.protocol === ub.protocol &&
      loopback(ua.hostname) === loopback(ub.hostname) &&
      ua.port === ub.port &&
      ua.pathname === ub.pathname
    )
  } catch {
    return false
  }
}

function displayName(id: string): string {
  const segment = id.split("/").pop() ?? id
  return segment.split(":")[0] || segment
}

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const items = value.filter((item): item is string => typeof item === "string" && item.trim() !== "")
  return items.length > 0 ? items : undefined
}

export function parseModels(payload: unknown): DiscoveredModel[] {
  const rows: unknown[] = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? ((payload as { data: unknown[] }).data)
      : Array.isArray((payload as { models?: unknown })?.models)
        ? ((payload as { models: unknown[] }).models)
        : []
  const models: DiscoveredModel[] = []
  for (const row of rows) {
    if (!row || typeof row !== "object") continue
    const id = (row as { id?: unknown }).id
    if (typeof id !== "string" || !id.trim()) continue
    const trimmed = id.trim()
    if (models.some((m) => m.id === trimmed)) continue
    const name = (row as { name?: unknown }).name
    const rawContext = (row as { context_length?: unknown }).context_length
    const meta = (row as { meta?: unknown }).meta
    const actualContext =
      meta && typeof meta === "object" ? (meta as { n_ctx?: unknown }).n_ctx : undefined
    const contextLength =
      typeof actualContext === "number" && actualContext > 0 ? actualContext : rawContext
    const architecture = (row as { architecture?: unknown }).architecture
    const modalities =
      architecture && typeof architecture === "object"
        ? (architecture as { input_modalities?: unknown; output_modalities?: unknown })
        : undefined
    models.push({
      id: trimmed,
      name: typeof name === "string" && name.trim() ? name.trim() : displayName(trimmed),
      ...(typeof contextLength === "number" && contextLength > 0 ? { contextLength } : {}),
      ...(modalities && stringList(modalities.input_modalities)
        ? { input: stringList(modalities.input_modalities) }
        : {}),
      ...(modalities && stringList(modalities.output_modalities)
        ? { output: stringList(modalities.output_modalities) }
        : {}),
    })
  }
  if (models.length === 0)
    throw new Error("No models returned. Expected an OpenAI-compatible GET /v1/models response ({ data: [{ id }] }).")
  return models
}

export async function fetchModels(
  modelsURL: string,
  apiKey: string | undefined,
  timeoutMs: number,
  doFetch: typeof fetch = fetch,
): Promise<DiscoveredModel[]> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    let response: Response
    try {
      response = await doFetch(modelsURL, {
        headers: {
          Accept: "application/json",
          ...(apiKey?.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : {}),
        },
        signal: controller.signal,
      })
    } catch (error) {
      throw new Error(
        `Could not reach ${modelsURL} (${error instanceof Error ? error.message : String(error)}). Is the server running?`,
      )
    }
    let text: string
    try {
      text = await response.text()
    } catch (error) {
      if (controller.signal.aborted) throw new Error(`GET ${modelsURL} timed out after ${timeoutMs} ms`)
      throw error
    }
    if (!response.ok)
      throw new Error(`GET ${modelsURL} failed with HTTP ${response.status}: ${text.slice(0, 200)}`)
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      throw new Error(`GET ${modelsURL} did not return JSON: ${text.slice(0, 200)}`)
    }
    return parseModels(json)
  } finally {
    clearTimeout(timer)
  }
}

export function buildProviderEntry(input: {
  name: string
  baseURL: string
  apiKey?: string
  existingApiKey?: string
  existingModels?: Record<string, ExistingModel>
  models: DiscoveredModel[]
}) {
  const apiKey = input.apiKey?.trim() ? input.apiKey : input.existingApiKey
  const existingModels = input.existingModels ?? {}
  const models: Record<string, ExistingModel> = {}
  for (const model of input.models) {
    const discovered: ExistingModel = {
      name: model.name,
      type: "chat",
      variants: [
        { id: "low", settings: { reasoningEffort: "low" } },
        { id: "medium", settings: { reasoningEffort: "medium" } },
        { id: "high", settings: { reasoningEffort: "high" } },
      ],
    }
    if (model.contextLength) discovered.limit = { context: model.contextLength }
    if (model.input || model.output) {
      discovered.capabilities = {
        tools: true,
        ...(model.input ? { input: model.input } : {}),
        ...(model.output ? { output: model.output } : {}),
      }
    }
    const oldKey = Object.keys(existingModels).find(
      (key) => key === model.id || existingModels[key]?.modelID === model.id,
    )
    const old = oldKey ? existingModels[oldKey] : undefined
    if (!old) {
      models[model.id] = discovered
      continue
    }
    const merged: ExistingModel = { ...old, ...discovered }
    if (old.name && old.name !== model.id && old.name !== old.modelID) merged.name = old.name
    if (old.limit || discovered.limit) merged.limit = { ...(old.limit ?? {}), ...(discovered.limit ?? {}) }
    if (Array.isArray(old.variants) && old.variants.length > 0) merged.variants = old.variants
    if (old.capabilities || discovered.capabilities) {
      merged.capabilities = { ...(old.capabilities ?? {}), ...(discovered.capabilities ?? {}) }
      if (typeof old.capabilities?.tools === "boolean") merged.capabilities.tools = old.capabilities.tools
    }
    if (typeof old.type === "string") merged.type = old.type
    delete merged.modelID
    models[model.id] = merged
  }
  return {
    name: input.name,
    package: "@opencode/ai/providers/openai-compatible",
    settings: {
      baseURL: input.baseURL,
      ...(apiKey ? { apiKey } : {}),
    },
    models,
  }
}

export function upsertProvider(text: string, providerID: string, entry: ReturnType<typeof buildProviderEntry>): string {
  const source = text.trim() ? text : '{\n  "$schema": "https://opencode.ai/config.json"\n}\n'
  const errors: ParseError[] = []
  const parsed = parseJsonc(source, errors, { allowTrailingComma: true })
  if (errors.length > 0)
    throw new Error(
      `Config file has JSONC syntax errors (first at offset ${errors[0].offset}); fix it before adding a provider.`,
    )
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw new Error("Config file root is not a JSON object; refusing to overwrite it.")
  const providers = (parsed as { providers?: unknown }).providers
  if (providers !== undefined && (!providers || typeof providers !== "object" || Array.isArray(providers)))
    throw new Error("Config file providers is not a JSON object; refusing to overwrite it.")
  // Remove any existing entry first, repeating while the parsed config still
  // has the key, so duplicated keys from earlier writes cannot survive.
  let out = source
  for (let i = 0; i < 10; i++) {
    const current = parseJsonc(out, [], { allowTrailingComma: true }) as
      | { providers?: Record<string, unknown> }
      | undefined
    if (!current?.providers || !(providerID in current.providers)) break
    out = applyEdits(
      out,
      modify(out, ["providers", providerID], undefined, {
        formattingOptions: { tabSize: 2, insertSpaces: true },
      }),
    )
  }
  const edits = modify(out, ["providers", providerID], entry, {
    formattingOptions: { tabSize: 2, insertSpaces: true },
  })
  return applyEdits(out, edits)
}

export type ExistingProvider = {
  name?: string
  settings?: { baseURL?: string; apiKey?: string }
  models?: Record<string, ExistingModel>
}

export function existingProviders(text: string): Record<string, ExistingProvider> {
  if (!text.trim()) return {}
  const errors: ParseError[] = []
  const parsed = parseJsonc(text, errors, { allowTrailingComma: true })
  if (errors.length > 0 || !parsed || typeof parsed !== "object") return {}
  const providers = (parsed as { providers?: unknown }).providers
  if (!providers || typeof providers !== "object" || Array.isArray(providers)) return {}
  return providers as Record<string, ExistingProvider>
}
