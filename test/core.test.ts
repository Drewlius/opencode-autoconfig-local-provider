import { describe, expect, test } from "bun:test"
import {
  buildProviderEntry,
  deriveProviderID,
  existingProviders,
  fetchModels,
  normalizeAddress,
  parseModels,
  resolveProviderID,
  upsertProvider,
} from "../src/core.ts"

describe("normalizeAddress", () => {
  test("bare host:port gets http and /v1", () => {
    expect(normalizeAddress("127.0.0.1:9931")).toEqual({
      baseURL: "http://127.0.0.1:9931/v1",
      modelsURL: "http://127.0.0.1:9931/v1/models",
    })
  })
  test("full /v1/models URL does not duplicate suffixes", () => {
    expect(normalizeAddress("http://127.0.0.1:1234/v1/models").baseURL).toBe("http://127.0.0.1:1234/v1")
  })
  test("trailing slash and chat completions are stripped", () => {
    expect(normalizeAddress("https://api.example.com/v1/").baseURL).toBe("https://api.example.com/v1")
    expect(normalizeAddress("http://host:8000/v1/chat/completions").baseURL).toBe("http://host:8000/v1")
  })
  test("path prefix before /v1 is kept", () => {
    expect(normalizeAddress("http://host/api/v1")).toEqual({
      baseURL: "http://host/api/v1",
      modelsURL: "http://host/api/v1/models",
    })
  })
  test("rejects empty and non-http", () => {
    expect(() => normalizeAddress("  ")).toThrow()
    expect(() => normalizeAddress("ftp://host")).toThrow()
  })
})

describe("provider id derivation", () => {
  test("loopback uses local plus port", () => {
    expect(deriveProviderID("http://127.0.0.1:9931/v1")).toBe("local-9931")
    expect(deriveProviderID("http://localhost/v1")).toBe("local")
  })
  test("remote host drops api label", () => {
    expect(deriveProviderID("https://api.example.com/v1")).toBe("example")
  })
  test("localhost and 127.0.0.1 are the same server", () => {
    const existing = { "local-9931": { settings: { baseURL: "http://127.0.0.1:9931/v1" } } }
    expect(resolveProviderID("http://localhost:9931/v1", undefined, existing)).toBe("local-9931")
    const existingLocalhost = { "local-9931": { settings: { baseURL: "http://localhost:9931/v1" } } }
    expect(resolveProviderID("http://127.0.0.1:9931/v1", undefined, existingLocalhost)).toBe("local-9931")
    expect(resolveProviderID("http://127.0.0.1:1234/v1", undefined, existing)).toBe("local-1234")
  })
  test("same baseURL reuses id, different baseURL suffixes", () => {
    const existing = { "local-1234": { settings: { baseURL: "http://127.0.0.1:1234/v1" } } }
    expect(resolveProviderID("http://127.0.0.1:1234/v1", undefined, existing)).toBe("local-1234")
    expect(resolveProviderID("http://localhost/v1", undefined, existing)).toBe("local") 
  })
})

describe("parseModels", () => {
  test("OpenAI shape with names and dedupe", () => {
    const models = parseModels({ data: [{ id: "a/b:1", name: "A B" }, { id: "a/b:1" }, { id: "c" }, { nope: 1 }] })
    expect(models.map((m) => m.id)).toEqual(["a/b:1", "c"])
    expect(models[0].name).toBe("A B")
    expect(models[1].name).toBe("c")
  })
  test("llama.cpp shape keeps context and modalities", () => {
    const models = parseModels({
      data: [
        {
          id: "Org/Model-GGUF:Q8",
          context_length: 262144,
          architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] },
        },
      ],
    })
    expect(models[0].name).toBe("Model-GGUF")
    expect(models[0].contextLength).toBe(262144)
    expect(models[0].input).toEqual(["text", "image"])
    expect(models[0].output).toEqual(["text"])
  })
  test("loaded llama.cpp model reports actual n_ctx over trained max", () => {
    const models = parseModels({
      data: [{ id: "m", context_length: 262144, meta: { n_ctx: 4096, n_ctx_train: 262144 } }],
    })
    expect(models[0].contextLength).toBe(4096)
  })
  test("bare array and models key", () => {
    expect(parseModels([{ id: "x" }])[0].id).toBe("x")
    expect(parseModels({ models: [{ id: "y" }] })[0].id).toBe("y")
  })
  test("throws when empty", () => {
    expect(() => parseModels({ data: [] })).toThrow()
    expect(() => parseModels({ hello: 1 })).toThrow()
  })
})

describe("fetchModels", () => {
  test("timeout covers a stalled response body", async () => {
    const stalled = (async (_url: string | URL | Request, init?: RequestInit) => {
      const stream = new ReadableStream({
        start(controller) {
          init?.signal?.addEventListener("abort", () => controller.error(new Error("aborted")))
        },
      })
      return new Response(stream, { status: 200 })
    }) as typeof fetch
    await expect(fetchModels("http://127.0.0.1:1234/v1/models", undefined, 20, stalled)).rejects.toThrow(
      "timed out after 20 ms",
    )
  })
})

describe("upsertProvider", () => {
  const entry = buildProviderEntry({
    name: "Local (127.0.0.1:1234)",
    baseURL: "http://127.0.0.1:1234/v1",
    models: [{ id: "Org/Model:Q8", name: "Org/Model:Q8" }],
  })

  test("creates providers in an empty file with schema", () => {
    const out = upsertProvider("", "local-1234", entry)
    const parsed = JSON.parse(out)
    expect(parsed.$schema).toBe("https://opencode.ai/config.json")
    expect(parsed.providers["local-1234"].settings.baseURL).toBe("http://127.0.0.1:1234/v1")
    expect(parsed.providers["local-1234"].models["Org/Model:Q8"].modelID).toBeUndefined()
    expect(parsed.providers["local-1234"].models["Org-Model-Q8"]).toBeUndefined()
    expect(parsed.providers["local-1234"].settings.apiKey).toBeUndefined()
  })

  test("maps endpoint context and modalities without modelID", () => {
    const built = buildProviderEntry({
      name: "Local (127.0.0.1:1234)",
      baseURL: "http://127.0.0.1:1234/v1",
      models: [
        {
          id: "Org/Model-GGUF:Q8",
          name: "Model-GGUF",
          contextLength: 262144,
          input: ["text", "image"],
          output: ["text"],
        },
      ],
    })
    expect(built.models["Org/Model-GGUF:Q8"]).toEqual({
      name: "Model-GGUF",
      type: "chat",
      variants: [
        { id: "low", settings: { reasoningEffort: "low" } },
        { id: "medium", settings: { reasoningEffort: "medium" } },
        { id: "high", settings: { reasoningEffort: "high" } },
      ],
      limit: { context: 262144 },
      capabilities: { tools: true, input: ["text", "image"], output: ["text"] },
    })
  })

  test("preserves existing model detail on refresh and drops modelID", () => {
    const built = buildProviderEntry({
      name: "Local (127.0.0.1:1234)",
      baseURL: "http://127.0.0.1:1234/v1",
      existingModels: {
        "Org-Model-GGUF-Q8": {
          name: "My Model",
          modelID: "Org/Model-GGUF:Q8",
          limit: { context: 1000, output: 4096 },
          capabilities: { tools: true },
          variants: [{ id: "high", settings: { reasoningEffort: "high" } }],
        },
      },
      models: [
        {
          id: "Org/Model-GGUF:Q8",
          name: "Model-GGUF",
          contextLength: 262144,
          input: ["text"],
          output: ["text"],
        },
      ],
    })
    const model = built.models["Org/Model-GGUF:Q8"]
    expect(model.modelID).toBeUndefined()
    expect(model.name).toBe("My Model")
    expect(model.limit).toEqual({ context: 262144, output: 4096 })
    expect(model.capabilities).toEqual({ tools: true, input: ["text"], output: ["text"] })
    expect(model.variants).toEqual([{ id: "high", settings: { reasoningEffort: "high" } }])
  })

  test("refresh removes duplicated keys from earlier writes", () => {
    const modelsBlock = `"models": { "Org/Model:Q8": ${JSON.stringify(entry.models["Org/Model:Q8"])} }`
    const text = `{\n  "providers": {\n    "local-1234": {\n      "name": "old",\n      ${modelsBlock},\n      ${modelsBlock}\n    }\n  }\n}\n`
    const out = upsertProvider(text, "local-1234", entry)
    expect(out.match(/"models": \{/g)).toHaveLength(1)
    expect(out.match(/"Org\/Model:Q8": \{/g)).toHaveLength(1)
    const again = upsertProvider(out, "local-1234", entry)
    expect(again.match(/"models": \{/g)).toHaveLength(1)
    expect(again).toBe(out)
  })

  test("refuses when providers is not an object", () => {
    expect(() => upsertProvider('{ "providers": "nope" }', "local-1234", entry)).toThrow(
      "providers is not a JSON object",
    )
  })

  test("preserves comments and unrelated keys, adds apiKey when given", () => {
    const text = '{\n  // my config\n  "$schema": "https://opencode.ai/config.json",\n  "model": "keep/me",\n}\n'
    const withKey = buildProviderEntry({
      name: entry.name,
      baseURL: entry.settings.baseURL,
      apiKey: "secret1",
      models: entry.models ? Object.entries(entry.models).map(([id, v]) => ({ id, name: v.name ?? id })) : [],
    })
    const out = upsertProvider(text, "local-1234", withKey)
    expect(out).toContain("// my config")
    expect(out).toContain('"model": "keep/me"')
    expect(out).toContain("keep/me")
    expect(existingProviders(out)["local-1234"].settings.apiKey).toBe("secret1")
    expect(existingProviders(out)["local-1234"].settings.baseURL).toBe("http://127.0.0.1:1234/v1")
  })
})
