import type { AutomationInfo } from "@opencode/client"
import type { ScrollBoxRenderable } from "@opentui/core"
import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from "solid-js"
import { Keymap } from "../../../context/keymap"
import { useTheme } from "../../../context/theme"
import { Locale } from "../../../util/locale"
import { use } from "../render-context"
import { useComposerTab } from "./context"

export function AutomationsTab() {
  const composer = useComposerTab()
  const theme = useTheme()
  const shortcuts = Keymap.useShortcuts()
  const automations = use().automations
  if (!automations) return null
  const rows = automations.rows
  const [selected, select] = createSignal(0)
  const [armed, arm] = createSignal<string>()
  const current = createMemo(() => (composer.active("automations") ? rows()[selected()]?.id : undefined))
  createEffect(on(current, () => arm(undefined)))
  let scroll: ScrollBoxRenderable | undefined

  createEffect(() => {
    if (!composer.active("automations")) return
    const index = selected()
    const row = scroll?.getChildren()[index]
    if (row) scroll?.scrollChildIntoView(row.id)
  })

  createEffect(
    on(
      () => rows().length > 0,
      (active) => {
        if (!active) return
        onCleanup(
          composer.register({
            id: "automations",
            label: "Automations",
            hints: () => {
              const shortcut = shortcuts.get("composer.automation.delete") ?? ""
              if (armed()) return [{ label: "confirm delete", shortcut }]
              return [
                { label: "pause", shortcut: shortcuts.get("composer.automation.pause") ?? "" },
                { label: "delete", shortcut },
              ]
            },
          }),
        )
      },
    ),
  )
  createEffect(() => {
    if (selected() >= rows().length) select(Math.max(0, rows().length - 1))
  })

  Keymap.createLayer(() => ({
    mode: "composer",
    enabled: () => composer.active("automations"),
    priority: 1,
    commands: [
      {
        id: "composer.automation.pause",
        title: "Pause automation",
        group: "Composer",
        run() {
          const row = rows()[selected()]
          arm(undefined)
          if (row) void automations.update(row, "pause")
        },
      },
      {
        id: "composer.automation.delete",
        title: "Delete automation",
        group: "Composer",
        run() {
          const row = rows()[selected()]
          if (!row) return
          if (armed() !== row.id) {
            arm(row.id)
            return
          }
          arm(undefined)
          void automations.update(row, "delete")
        },
      },
      {
        bind: "up",
        title: "Previous automation",
        group: "Composer",
        run() {
          if (!selected()) return composer.close()
          select(selected() - 1)
        },
      },
      {
        bind: "down",
        title: "Next automation",
        group: "Composer",
        run() {
          select((selected() + 1) % rows().length)
        },
      },
    ],
  }))

  return (
    <Show when={composer.active("automations")}>
      <scrollbox scrollbarOptions={{ visible: false }} maxHeight={5} ref={(r: ScrollBoxRenderable) => (scroll = r)}>
        <For each={rows()}>
          {(row, index) => {
            const active = () => index() === selected()
            return (
              <box
                flexDirection="row"
                gap={1}
                paddingLeft={1}
                paddingRight={1}
                backgroundColor={
                  active() ? theme.background.action.primary.focused : theme.background.action.primary.base
                }
                onMouseMove={() => select(index())}
              >
                <box flexGrow={1} minWidth={0}>
                  <text
                    wrapMode="none"
                    truncate
                    fg={active() ? theme.text.action.primary.focused : theme.text.action.primary.base}
                  >
                    {row.name}
                  </text>
                </box>
                <text wrapMode="none" truncate fg={active() ? theme.text.action.primary.focused : theme.text.muted}>
                  {schedule(row)}
                </text>
              </box>
            )
          }}
        </For>
      </scrollbox>
    </Show>
  )
}

function schedule(row: AutomationInfo) {
  if (row.running) return "running"
  const trigger = row.trigger
  if (trigger.type === "event") return trigger.server + " · " + trigger.event
  if (trigger.type === "every") return "every " + trigger.every
  if (trigger.type === "cron") return trigger.cron + " " + row.tz
  return row.nextDueAt ? Locale.datetime(row.nextDueAt) : trigger.at
}
