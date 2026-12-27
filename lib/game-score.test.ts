import { describe, expect, it } from "vitest"
import {
  calculateGameTotals,
  calculateWinningPercentage,
  getGameResult,
  summarizeTeamRecord,
  type GameForScore,
} from "./game-score"

const game = (extra: Partial<GameForScore> = {}): GameForScore => ({
  total_innings: 3,
  is_first_batting: true,
  last_inning_x: false,
  last_inning_x_score: null,
  ...extra,
})

const scores = [
  { inning: 1, our_score: 1, opponent_score: 0 },
  { inning: 2, our_score: 0, opponent_score: 2 },
  { inning: 3, our_score: 4, opponent_score: 8 },
]

describe("calculateGameTotals", () => {
  it("各回の得点を合計する", () => {
    expect(calculateGameTotals(game(), scores)).toEqual({ our: 5, opponent: 10 })
  })

  it("イニング数を超えた回の得点は含めない", () => {
    expect(calculateGameTotals(game({ total_innings: 2 }), scores)).toEqual({ our: 1, opponent: 2 })
  })

  it("先攻のときの✕は、相手の最終回の得点を除く", () => {
    expect(calculateGameTotals(game({ last_inning_x: true }), scores)).toEqual({ our: 5, opponent: 2 })
  })

  it("後攻のときの✕は、自チームの最終回の得点を除く", () => {
    expect(calculateGameTotals(game({ last_inning_x: true, is_first_batting: false }), scores)).toEqual({
      our: 1,
      opponent: 10,
    })
  })

  it("サヨナラなど✕に得点があれば、後攻チームに加える", () => {
    const x = { last_inning_x: true, last_inning_x_score: 3 }
    expect(calculateGameTotals(game(x), scores)).toEqual({ our: 5, opponent: 5 })
    expect(calculateGameTotals(game({ ...x, is_first_batting: false }), scores)).toEqual({ our: 4, opponent: 10 })
  })

  it("未設定の項目は9回・先攻・✕なしとして扱う", () => {
    const unset: GameForScore = {
      total_innings: null,
      is_first_batting: null,
      last_inning_x: null,
      last_inning_x_score: null,
    }
    const extra = [{ inning: 9, our_score: 1, opponent_score: 1 }, { inning: 10, our_score: 5, opponent_score: 5 }]
    expect(calculateGameTotals(unset, extra)).toEqual({ our: 1, opponent: 1 })
  })
})

describe("勝敗", () => {
  it("合計得点から勝敗を決める", () => {
    expect(getGameResult({ our: 2, opponent: 1 })).toBe("win")
    expect(getGameResult({ our: 1, opponent: 2 })).toBe("lose")
    expect(getGameResult({ our: 1, opponent: 1 })).toBe("draw")
  })

  it("勝率は引き分けを除いて計算する", () => {
    const record = summarizeTeamRecord(["win", "win", "lose", "draw"])
    expect(record).toEqual({ wins: 2, losses: 1, draws: 1, games: 4 })
    expect(calculateWinningPercentage(record)).toBeCloseTo(2 / 3)
  })

  it("勝敗がついた試合がなければ勝率は算出しない", () => {
    expect(calculateWinningPercentage(summarizeTeamRecord(["draw"]))).toBeNull()
    expect(calculateWinningPercentage(summarizeTeamRecord([]))).toBeNull()
  })
})
