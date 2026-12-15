import { expect, test } from "bun:test"
import { createAppFixture } from "./fixture/app"
import { session } from "./fixture/local"
import { directory, json } from "./fixture/tui-client"

test.each([100, 44])("Down opens active project automations at width %i", async (width) => {
  const active = session("ses_automations")
  const deleted: string[] = []
  const paused: string[] = []
  await using setup = await createAppFixture({
    width,
    height: 30,
    args: { sessionID: active.id },
    config: { animations: false, tabs: { mode: "off" } },
    fetch: (url, request) => {
      if (request.method === "DELETE") {
        deleted.push(url.pathname)
        return new Response(null, { status: 204 })
      }
      if (request.method === "POST" && url.pathname.endsWith("/pause")) {
        paused.push(url.pathname)
        return json({ data: { id: "aut_review", status: "paused" } })
      }
      if (url.pathname === "/api/session") return json({ data: [active], cursor: {} })
      if (url.pathname === `/api/session/${active.id}`) return json({ data: active })
      if (url.pathname === `/api/session/${active.id}/message`) return json({ data: [], cursor: {} })
      if (url.pathname === `/api/session/${active.id}/inbox`) return json({ data: [] })
      if (url.pathname === "/api/experimental/automation" && url.searchParams.get("directory") === directory)
        return json({
          data: [
            { name: "Old job", status: "done" },
            { name: "On hold", status: "paused" },
            {
              id: "aut_review",
              name: "Review",
              status: "active",
              trigger: { type: "event", server: "git", event: "push" },
            },
            ...Array.from({ length: 4 }, (_, i) => ({
              id: "aut_watch_" + i,
              name: "Watch " + i,
              status: "active",
              trigger: { type: "event", server: "git", event: "pull" },
            })),
            {
              id: "aut_build",
              name: "Build",
              status: "active",
              trigger: { type: "every", every: "1 hour" },
              nextDueAt: 1000,
            },
          ],
        })
    },
  })
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("6 automations") && !!setup.renderer.currentFocusedEditor)
  setup.mockInput.pressArrow("down")
  const list = await setup.waitForFrame((frame) => frame.includes("Automations") && frame.includes("Build"))
  expect(list).toContain("pause space")
  expect(list).toContain("delete")
  expect(list).toContain("ctrl+d")
  expect(list).toContain("every 1 hour")
  expect(list).toContain("git · push")
  expect(list.indexOf("Build")).toBeLessThan(list.indexOf("Review"))
  expect(list).not.toContain("Old job")
  expect(list).not.toContain("On hold")
  expect(list).not.toContain("Watch 3")
  for (let i = 0; i < 5; i++) setup.mockInput.pressArrow("down")
  await setup.waitForFrame((frame) => frame.includes("Watch 3"))
  setup.mockInput.pressArrow("down")
  await setup.waitForFrame((frame) => frame.includes("every 1 hour"))
  setup.mockInput.pressArrow("left")
  await setup.waitForFrame((frame) => frame.includes("Shell") && !frame.includes("every 1 hour"))
  setup.mockInput.pressArrow("right")
  await setup.waitForFrame((frame) => frame.includes("every 1 hour"))
  setup.mockInput.pressArrow("down")
  setup.mockInput.pressKey(" ")
  await setup.waitForFrame((frame) => frame.includes("every 1 hour") && !frame.includes("git · push"))
  expect(paused).toEqual(["/api/experimental/automation/aut_review/pause"])
  setup.mockInput.pressKey("d", { ctrl: true })
  await setup.waitForFrame((frame) => frame.includes("confirm delete"))
  expect(deleted).toEqual([])
  setup.mockInput.pressArrow("up")
  await setup.waitForFrame((frame) => frame.includes("pause space"))
  setup.mockInput.pressKey("d", { ctrl: true })
  await setup.waitForFrame((frame) => frame.includes("confirm delete"))
  expect(deleted).toEqual([])
  setup.mockInput.pressKey("d", { ctrl: true })
  await setup.waitForFrame((frame) => frame.includes("Watch 0") && !frame.includes("every 1 hour"))
  expect(deleted).toEqual(["/api/experimental/automation/aut_build"])
  setup.mockInput.pressArrow("up")
  await setup.waitForFrame((frame) => frame.includes("4 automations") && !frame.includes("every 1 hour"))
})
