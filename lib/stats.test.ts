import { describe, expect, it } from "vitest"
import type { HitResult } from "./batting-types"
import {
  calculateBattingStats,
  calculatePitchingStats,
  formatDecimal,
  formatOuts,
  formatRate,
} from "./stats"

const atBat = (hit_result: HitResult, extra: Partial<Parameters<typeof calculateBattingStats>[0][number]> = {}) => ({
  hit_result,
  rbi_count: 0,
  ...extra,
})

const outing = (extra: Partial<Parameters<typeof calculatePitchingStats>[0][number]> = {}) => ({
  outs_pitched: 0,
  hits: 0,
  runs: 0,
  earned_runs: 0,
  strikeouts: 0,
  walks: 0,
  hit_by_pitch: 0,
  home_runs: 0,
  batters_faced: 0,
  pitcher_award: null,
  ...extra,
})

describe("calculateBattingStats", () => {
  // 1打席だけの成績で、結果ごとの数え方を確認する
  it.each<[HitResult, number, number]>([
    // 結果, 打数, 安打
    ["単打", 1, 1],
    ["二塁打", 1, 1],
    ["三塁打", 1, 1],
    ["本塁打", 1, 1],
    ["三振", 1, 0],
    ["振り逃げ", 1, 0],
    ["ゴロ", 1, 0],
    ["フライ", 1, 0],
    ["ライナー", 1, 0],
    ["併殺打", 1, 0],
    ["エラー", 1, 0],
    ["野選", 1, 0],
    ["四球", 0, 0],
    ["死球", 0, 0],
    ["犠打", 0, 0],
    ["犠飛", 0, 0],
    ["妨害", 0, 0],
  ])("%s は打席1・打数%i・安打%i", (hitResult, atBats, hits) => {
    expect(calculateBattingStats([atBat(hitResult)], 1)).toMatchObject({ plateAppearances: 1, atBats, hits })
  })

  it("打率・出塁率・長打率・OPSを計算する", () => {
    const stats = calculateBattingStats(
      [
        atBat("単打"),
        atBat("二塁打"),
        atBat("三塁打"),
        atBat("本塁打"),
        atBat("三振"),
        atBat("ゴロ"),
        atBat("フライ"),
        atBat("併殺打"),
        atBat("四球"),
        atBat("死球"),
        atBat("犠飛"),
        atBat("犠打"),
      ],
      3
    )
    expect(stats).toMatchObject({
      games: 3,
      plateAppearances: 12,
      atBats: 8,
      hits: 4,
      doubles: 1,
      triples: 1,
      homeRuns: 1,
      walks: 1,
      hitByPitch: 1,
      strikeouts: 1,
      groundedIntoDoublePlay: 1,
      sacrificeHits: 1,
      sacrificeFlies: 1,
    })
    expect(stats.battingAverage).toBeCloseTo(4 / 8)
    // 犠飛は分母に含め、犠打は含めない: (4+1+1) / (8+1+1+1)
    expect(stats.onBasePercentage).toBeCloseTo(6 / 11)
    // 塁打 1+2+3+4
    expect(stats.sluggingPercentage).toBeCloseTo(10 / 8)
    expect(stats.ops).toBeCloseTo(6 / 11 + 10 / 8)
  })

  it("打点・得点・盗塁を合計する", () => {
    const stats = calculateBattingStats(
      [
        atBat("単打", { rbi_count: 2, scored: true, stolen_second: true, stolen_third: true }),
        atBat("四球", { rbi_count: 1, stolen_home: true }),
      ],
      1
    )
    expect(stats).toMatchObject({ rbi: 3, runs: 1, stolenBases: 3 })
  })

  it("得点圏は二塁か三塁に走者がいる打席だけを数える", () => {
    const stats = calculateBattingStats(
      [
        atBat("単打", { runner_second: true }),
        atBat("三振", { runner_third: true }),
        atBat("四球", { runner_second: true, runner_third: true }),
        atBat("本塁打"),
      ],
      1
    )
    expect(stats).toMatchObject({ rispPlateAppearances: 3, rispAtBats: 2, rispHits: 1, rispAverage: 0.5 })
  })

  it("打席がなければ率は算出しない", () => {
    expect(calculateBattingStats([], 1)).toMatchObject({
      battingAverage: null,
      onBasePercentage: null,
      sluggingPercentage: null,
      ops: null,
      rispAverage: null,
    })
  })

  it("四球だけなら出塁率は10割、打率とOPSは算出しない", () => {
    expect(calculateBattingStats([atBat("四球")], 1)).toMatchObject({
      battingAverage: null,
      onBasePercentage: 1,
      ops: null,
    })
  })
})

describe("calculatePitchingStats", () => {
  it("複数の登板を合計して率を計算する", () => {
    const stats = calculatePitchingStats([
      outing({
        outs_pitched: 21,
        hits: 5,
        runs: 3,
        earned_runs: 2,
        strikeouts: 7,
        walks: 2,
        hit_by_pitch: 1,
        home_runs: 1,
        batters_faced: 29,
        isCompleteGame: true,
      }),
      outing({ outs_pitched: 4, hits: 1, strikeouts: 2, walks: 1, batters_faced: 6 }),
    ])
    expect(stats).toMatchObject({
      games: 2,
      totalOuts: 25,
      hits: 6,
      runs: 3,
      earnedRuns: 2,
      strikeouts: 9,
      walks: 3,
      hitByPitch: 1,
      homeRuns: 1,
      battersFaced: 35,
      completeGames: 1,
      shutouts: 0,
    })
    const innings = 25 / 3
    expect(stats.era).toBeCloseTo((2 * 9) / innings)
    expect(stats.whip).toBeCloseTo((6 + 3) / innings)
    expect(stats.strikeoutRate).toBeCloseTo((9 * 9) / innings)
    expect(stats.walkRate).toBeCloseTo((3 * 9) / innings)
  })

  it("勝敗・セーブ・ホールド・完封を数える", () => {
    const stats = calculatePitchingStats([
      outing({ pitcher_award: "win", isCompleteGame: true, isShutout: true }),
      outing({ pitcher_award: "win" }),
      outing({ pitcher_award: "lose" }),
      outing({ pitcher_award: "save" }),
      outing({ pitcher_award: "hold" }),
      outing(),
    ])
    expect(stats).toMatchObject({ wins: 2, losses: 1, saves: 1, holds: 1, completeGames: 1, shutouts: 1 })
  })

  it("1つもアウトを取っていなければ率は算出しない", () => {
    expect(calculatePitchingStats([outing({ earned_runs: 3, hits: 3 })])).toMatchObject({
      earnedRuns: 3,
      era: null,
      whip: null,
      strikeoutRate: null,
      walkRate: null,
    })
  })
})

describe("表示の形式", () => {
  it("率は先頭の0を省き、算出できないものは - にする", () => {
    expect(formatRate(1 / 3)).toBe(".333")
    expect(formatRate(0)).toBe(".000")
    expect(formatRate(1)).toBe("1.000")
    expect(formatRate(null)).toBe("-")
  })

  it("防御率は先頭の0を残す", () => {
    expect(formatDecimal(0.9)).toBe("0.90")
    expect(formatDecimal(null)).toBe("-")
  })

  it("アウト数を投球回にする", () => {
    expect(formatOuts(0)).toBe("0")
    expect(formatOuts(15)).toBe("5")
    expect(formatOuts(16)).toBe("5 1/3")
    expect(formatOuts(17)).toBe("5 2/3")
  })
})
