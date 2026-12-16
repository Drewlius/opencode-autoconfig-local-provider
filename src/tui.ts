import { Plugin } from "@opencode/plugin/tui"
import { LocalProvider } from "./rpc.js"

type AddResult = {
  providerID: string
  name: string
  baseURL: string
  configPath: string
  models: { id: string; alias: string; name: string }[]
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string")
    return error.message
  if (error && typeof error === "object" && "data" in error && error.data && typeof error.data === "object") {
    const data = error.data as { message?: unknown }
    if (typeof data.message === "string") return data.message
  }
  return String(error)
}

export default Plugin.define({
  id: "opencode-local-provider-tui",
  setup(context) {
    context.keymap.layer(() => ({
      mode: "global",
      priority: 10,
      commands: [
        {
          id: "local-provider.add",
          title: "Local Provider: Add from server address",
          group: "Local Provider",
          palette: true,
          slash: { name: "local-provider", arguments: true },
          run: async (input?: string) => {
            const address =
              input?.trim() ||
              (await context.ui.dialog.prompt({
                title: "Local server address",
                placeholder: "127.0.0.1:1234 or http://127.0.0.1:1234/v1",
              }))
            if (!address?.trim()) return

            const apiKey = await context.ui.dialog.prompt({
              title: "API key (optional)",
              placeholder: "Leave empty if the server needs none",
            })
            if (apiKey === undefined) return

            context.ui.toast.show({ title: "Local Provider", message: `Contacting ${address.trim()} ...` })
            try {
              const data = (await context.client.rpc(LocalProvider).add({
                address: address.trim(),
                ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
              })) as AddResult
              if (!data?.providerID) throw new Error("Server returned no result")
              context.ui.toast.show({
                title: "Local Provider added",
                message: `${data.name} (${data.providerID}): ${data.models.length} model(s) from ${data.baseURL} written to ${data.configPath}`,
                variant: "success",
                duration: 8000,
              })
            } catch (error) {
              context.ui.toast.show({
                title: "Local Provider failed",
                message: errorMessage(error),
                variant: "error",
                duration: 10000,
              })
            }
          },
        },
      ],
      bindings: ["local-provider.add"],
    }))
  },
})
