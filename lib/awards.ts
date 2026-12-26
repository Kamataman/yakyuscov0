import type { PlayerGameRecords } from "@/lib/player-game-records"
import {
  calculateBattingStats,
  calculatePitchingStats,
  formatDecimal,
  formatRate,
  type BattingStats,
  type PitchingStats,
} from "@/lib/stats"

export interface Award {
  title: string
  /** 表示用に整形した記録 */
  value: string
  /** 記録の単位。率は単位なし */
  unit: string
  /** 同じ記録の選手は全員載せる */
  winners: string[]
}

export interface AwardGroup {
  heading: string
  awards: Award[]
}

interface QualifiedThresholds {
  plateAppearances: number
  inningsPitched: number
}

interface Candidate {
  name: string
  value: number
}

interface PlayerLine {
  name: string
  games: number
  batting: BattingStats
  pitching: PitchingStats
}

// 率は浮動小数の計算順で末尾がずれることがあるため、この差までは同じ記録とみなす
const TIE_TOLERANCE = 1e-9

function buildPlayerLines(records: PlayerGameRecords): PlayerLine[] {
  const playerIds = new Set([...records.batting.keys(), ...records.pitching.keys()])
  return [...playerIds].map((playerId) => {
    const batting = records.batting.get(playerId)
    const pitching = records.pitching.get(playerId)
    // DH制の試合の投手は打順に入らないため、登板した試合も出場に数える
    const gameIds = new Set([
      ...(batting?.gameIds ?? []),
      ...(pitching?.results.map((result) => result.gameId) ?? []),
    ])
    return {
      name: batting?.name ?? pitching?.name ?? "",
      games: gameIds.size,
      batting: calculateBattingStats(batting?.results ?? [], gameIds.size),
      pitching: calculatePitchingStats(pitching?.results ?? []),
    }
  })
}

function pickWinners(candidates: Candidate[], best: number): string[] {
  return candidates
    .filter((candidate) => Math.abs(candidate.value - best) < TIE_TOLERANCE)
    .map((candidate) => candidate.name)
    .sort((a, b) => a.localeCompare(b, "ja"))
}

/**
 * 年間表彰の受賞者を選ぶ。
 * 1位の記録が0の部門と、規定に届いた選手がいない部門は含めない。
 */
export function selectAwards(records: PlayerGameRecords, qualified: QualifiedThresholds): AwardGroup[] {
  const players = buildPlayerLines(records)

  const most = (title: string, unit: string, getValue: (player: PlayerLine) => number): Award | null => {
    const candidates = players.map((player) => ({ name: player.name, value: getValue(player) }))
    const best = Math.max(0, ...candidates.map((candidate) => candidate.value))
    if (best === 0) return null
    return { title, unit, value: String(best), winners: pickWinners(candidates, best) }
  }

  const highestRate = (title: string, getValue: (stats: BattingStats) => number | null): Award | null => {
    const candidates = players.flatMap(({ name, batting }) => {
      const value = getValue(batting)
      return value !== null && batting.plateAppearances >= qualified.plateAppearances ? [{ name, value }] : []
    })
    const best = Math.max(0, ...candidates.map((candidate) => candidate.value))
    if (best === 0) return null
    return { title, unit: "", value: formatRate(best), winners: pickWinners(candidates, best) }
  }

  const lowestEra = (): Award | null => {
    const candidates = players.flatMap(({ name, pitching }) =>
      pitching.era !== null && pitching.inningsPitched >= qualified.inningsPitched
        ? [{ name, value: pitching.era }]
        : []
    )
    if (candidates.length === 0) return null
    const best = Math.min(...candidates.map((candidate) => candidate.value))
    return { title: "最優秀防御率", unit: "", value: formatDecimal(best), winners: pickWinners(candidates, best) }
  }

  const groups: Array<{ heading: string; awards: Array<Award | null> }> = [
    {
      heading: "打撃部門",
      awards: [
        highestRate("首位打者", (stats) => stats.battingAverage),
        most("本塁打王", "本", ({ batting }) => batting.homeRuns),
        most("打点王", "打点", ({ batting }) => batting.rbi),
        most("盗塁王", "盗塁", ({ batting }) => batting.stolenBases),
        most("最多安打", "安打", ({ batting }) => batting.hits),
        highestRate("最高出塁率", (stats) => stats.onBasePercentage),
      ],
    },
    {
      heading: "投手部門",
      awards: [
        lowestEra(),
        most("最多勝", "勝", ({ pitching }) => pitching.wins),
        most("最多奪三振", "奪三振", ({ pitching }) => pitching.strikeouts),
        most("最多セーブ", "セーブ", ({ pitching }) => pitching.saves),
        most("最多ホールド", "ホールド", ({ pitching }) => pitching.holds),
      ],
    },
    {
      heading: "チーム特別賞",
      awards: [
        most("出席王", "試合", ({ games }) => games),
        most("得点圏王", "得点圏安打", ({ batting }) => batting.rispHits),
        most("ホームイン王", "得点", ({ batting }) => batting.runs),
        most("四球王", "四球", ({ batting }) => batting.walks),
        most("死球王", "死球", ({ batting }) => batting.hitByPitch),
      ],
    },
  ]

  return groups
    .map(({ heading, awards }) => ({
      heading,
      awards: awards.filter((award): award is Award => award !== null),
    }))
    .filter((group) => group.awards.length > 0)
}
