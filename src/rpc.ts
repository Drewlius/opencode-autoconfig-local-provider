import { Rpc } from "@opencode/plugin/rpc"

export const LocalProvider = Rpc.define({
  id: "local-provider",
  methods: {
    add: {
      input: {
        type: "object",
        properties: {
          address: { type: "string" },
          apiKey: { type: "string" },
          providerID: { type: "string" },
        },
        required: ["address"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          providerID: { type: "string" },
          name: { type: "string" },
          baseURL: { type: "string" },
          modelsURL: { type: "string" },
          configPath: { type: "string" },
          models: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                alias: { type: "string" },
                name: { type: "string" },
              },
              required: ["id", "alias", "name"],
              additionalProperties: false,
            },
          },
        },
        required: ["providerID", "name", "baseURL", "modelsURL", "configPath", "models"],
        additionalProperties: false,
      },
      errors: {
        failed: {
          type: "object",
          properties: { message: { type: "string" } },
          required: ["message"],
          additionalProperties: false,
        },
      },
    },
  },
  events: {},
})
