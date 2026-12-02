import { describe, expect, it } from "vitest"
import { translateToolAccess } from "./tool-access.ts"

const allowed = (tools: string[]) =>
  translateToolAccess(tools, undefined)
    .rules.filter((rule) => rule.effect === "allow")
    .map((rule) => rule.action)

describe("translateToolAccess", () => {
  it("adds no rules when tools are not restricted", () => {
    expect(translateToolAccess(undefined, undefined).rules).toEqual([])
    expect(translateToolAccess(["*"], ["*"]).rules).toEqual([])
  })

  it.each([
    ["editFiles", ["edit"]],
    ["edit/*", ["edit"]],
    ["edit/editFiles", ["edit"]],
    ["execute/runInTerminal", ["shell"]],
    ["runCommands", ["shell"]],
    ["web", ["webfetch", "websearch"]],
    ["web/fetch", ["webfetch"]],
    ["agent", ["subagent"]],
    ["vscode/askQuestions", ["question"]],
    ["search/somethingNew", ["read", "grep", "glob"]],
    ["github/*", ["github_*"]],
    ["github/get_issue", ["github_get_issue"]],
    ["my.server/do it", ["my_server_do_it"]],
    ["mcp-atlassian/*", ["mcp-atlassian_*"]],
  ])("maps %s to %j", (tool, actions) => {
    expect(allowed([tool])).toEqual(actions)
  })

  it("reports tools it cannot map", () => {
    expect(translateToolAccess(["problems", "read"], undefined).unknownTools).toEqual(["problems"])
  })

  it("denies all subagents for an empty agents list", () => {
    expect(translateToolAccess(undefined, []).rules).toEqual([{ action: "subagent", resource: "*", effect: "deny" }])
  })
})
