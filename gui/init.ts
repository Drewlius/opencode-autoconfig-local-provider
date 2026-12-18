import plugin from "@opencode/plugin"

type AddResult = {
  providerID: string
  name: string
  baseURL: string
  configPath: string
  models: { id: string; name: string }[]
}

export default plugin.defineWindow((ctx) => {
  const Dialog = ctx.GetService("Dialog")
  const Server = ctx.GetService("Server")
  const Toast = ctx.GetService("Toast")

  ctx.AddCommand({
    id: "add",
    title: "Local Provider: Add from server address",
    group: "Local Provider",
    run: async () => {
      const address = await Dialog.PromptAsync({
        title: "Local server address",
        placeholder: "127.0.0.1:1234 or http://127.0.0.1:1234/v1",
      })
      if (!address?.trim()) return

      const apiKey = await Dialog.PromptAsync({
        title: "API key (optional)",
        placeholder: "Leave empty if the server needs none",
        secret: true,
      })
      if (apiKey === null) return

      Toast.Info("Local Provider", `Contacting ${address.trim()} ...`)
      const res = await Server.RpcAsync<{ output?: AddResult } & AddResult>("local-provider", "add", {
        address: address.trim(),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      })
      if (!res.ok) {
        const body = res.json as { message?: string } | undefined
        Toast.Error("Local Provider failed", body?.message ?? res.error ?? res.text)
        return
      }
      const data = res.json?.output ?? res.json
      if (!data?.providerID) {
        Toast.Error("Local Provider failed", "Server returned no result")
        return
      }
      Toast.Success(
        "Local Provider added",
        `${data.name} (${data.providerID}): ${data.models.length} model(s) from ${data.baseURL} written to ${data.configPath}`,
      )
    },
  })
})
