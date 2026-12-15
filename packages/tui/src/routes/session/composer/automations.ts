import type { AutomationInfo } from "@opencode/client"
import { createEffect, createSignal, onCleanup } from "solid-js"
import { useToast } from "../../../ui/toast"
import { useClient } from "../../../context/client"

export function createAutomations(directory: () => string | undefined) {
  const client = useClient()
  const toast = useToast()
  const [rows, setRows] = createSignal<AutomationInfo[]>([])
  createEffect(() => {
    const path = directory()
    setRows([])
    if (!path) return
    const controller = new AbortController()
    // The server has no automation change event. Keep the footer current even with the picker closed.
    let timer: ReturnType<typeof setTimeout>
    const refresh = async () => {
      const list = await client.api.experimental.automation
        .list({ directory: path }, { signal: controller.signal })
        .catch(() => undefined)
      if (controller.signal.aborted) return
      if (list)
        setRows(
          list
            .filter((row) => row.status === "active")
            .sort((a, b) => (a.nextDueAt ?? Infinity) - (b.nextDueAt ?? Infinity)),
        )
      timer = setTimeout(refresh, 10_000)
    }
    void refresh()
    onCleanup(() => {
      controller.abort()
      clearTimeout(timer)
    })
  })
  return {
    rows,
    async update(row: AutomationInfo, action: "pause" | "delete") {
      await client.api.experimental.automation[action]({ automationID: row.id }).then(
        () => {
          setRows((list) => list.filter((item) => item.id !== row.id))
          toast.show({ variant: "success", message: (action === "pause" ? "Paused " : "Deleted ") + row.name })
        },
        (error) => toast.error(error),
      )
    },
  }
}
