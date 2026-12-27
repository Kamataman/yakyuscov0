import { describe, expect, it } from "vitest"
import { buildActiveRanges, resolveEntryForInning, type LineupEntryLike } from "./lineup-assignment"

interface Entry extends LineupEntryLike {
  name: string
}

const starter: Entry = { name: "先発", is_substitute: false, entered_inning: null, positions: ["中"] }
const substitute = (name: string, entered_inning: number | null, position: string): Entry => ({
  name,
  is_substitute: true,
  entered_inning,
  positions: [position],
})

/** 各イニングの打席を担当する選手名 */
const battersOf = (entries: Entry[], innings: number[]) => {
  const ranges = buildActiveRanges(entries)
  return innings.map((inning) => resolveEntryForInning(ranges, inning)?.name ?? null)
}

describe("途中交代時の打席の振り分け", () => {
  it("交代がなければ延長も含めて先発が担当する", () => {
    expect(battersOf([starter], [1, 9, 12])).toEqual(["先発", "先発", "先発"])
  })

  it("代打は出場した回から担当する", () => {
    expect(battersOf([starter, substitute("代打", 5, "打")], [4, 5, 6])).toEqual(["先発", "代打", "代打"])
  })

  it("守備交代は出場した回から担当する", () => {
    expect(battersOf([starter, substitute("守備", 7, "左")], [6, 7])).toEqual(["先発", "守備"])
  })

  it("代走はその回の打席を担当せず、次の回から担当する", () => {
    expect(battersOf([starter, substitute("代走", 5, "走")], [5, 6])).toEqual(["先発", "代走"])
  })

  it("登録順に関係なく、出場した回の順に担当する", () => {
    const entries = [substitute("2人目", 8, "右"), substitute("1人目", 4, "打"), starter]
    expect(battersOf(entries, [3, 4, 7, 8])).toEqual(["先発", "1人目", "1人目", "2人目"])
  })

  it("出場した回が不明な選手は、先発の打席を奪わない", () => {
    expect(battersOf([starter, substitute("不明", null, "打")], [1, 9])).toEqual(["先発", "先発"])
  })

  it("出場した回が不明な選手しかいなければ、その選手が担当する", () => {
    expect(battersOf([substitute("不明", null, "打")], [1, 9])).toEqual(["不明", "不明"])
  })

  it("該当する選手がいなければ null を返す", () => {
    expect(battersOf([], [1])).toEqual([null])
    expect(battersOf([substitute("代打", 5, "打")], [4])).toEqual([null])
  })
})
