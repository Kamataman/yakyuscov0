import type { HitResult } from "@/lib/batting-types"
import { buildActiveRanges, resolveEntryForInning, type ActiveRange } from "@/lib/lineup-assignment"
import { fetchAllRowsByIds } from "@/lib/supabase/fetch-all"
import { createServiceClient } from "@/lib/supabase/service"

export interface PlayerBattingRecords {
  name: string
  results: Array<{ gameId: string; hit_result: HitResult; rbi_count: number; scored?: boolean; stolen_second?: boolean; stolen_third?: boolean; stolen_home?: boolean; runner_second?: boolean; runner_third?: boolean }>
  /** 出場した試合（打席が無い代走・守備固めも含む） */
  gameIds: Set<string>
}

export interface PlayerPitchingRecords {
  name: string
  results: Array<{ gameId: string; outs_pitched: number; hits: number; runs: number; earned_runs: number; strikeouts: number; walks: number; hit_by_pitch: number; home_runs: number; batters_faced: number; pitcher_award: string | null; isCompleteGame: boolean; isShutout: boolean }>
}

export interface PlayerGameRecords {
  /** 選手IDごとの打撃記録 */
  batting: Map<string, PlayerBattingRecords>
  /** 選手IDごとの登板記録 */
  pitching: Map<string, PlayerPitchingRecords>
}

/**
 * 指定した試合の打席・登板を選手ごとに振り分ける。助っ人と未登録選手の記録は含めない。
 * 個人成績ページと選手一覧の成績シートで数値がずれないよう、両方ともこの関数を使う。
 */
export async function fetchPlayerGameRecords(gameIds: string[]): Promise<PlayerGameRecords> {
  const supabase = createServiceClient()

  const [battingResults, rawLineupRows, pitcherResults, allPitcherGameIds] = await Promise.all([
    fetchAllRowsByIds("打撃結果", gameIds, (ids, from, to) =>
      supabase.from("batting_results").select("*", { count: "exact" }).in("game_id", ids).order("id").range(from, to)
    ),
    fetchAllRowsByIds("打順", gameIds, (ids, from, to) =>
      supabase.from("lineup_entries")
        .select("player_id, player_name, game_id, batting_order, is_substitute, entered_inning, positions, is_helper, players(name)", { count: "exact" })
        .in("game_id", ids)
        .order("batting_order")
        .order("entered_inning", { nullsFirst: true })
        .order("id")
        .range(from, to)
    ),
    fetchAllRowsByIds("投手成績", gameIds, (ids, from, to) =>
      supabase.from("pitcher_results")
        .select("*, players(name)", { count: "exact" })
        .eq("is_helper", false)
        .in("game_id", ids)
        .order("id")
        .range(from, to)
    ),
    // 完投判定用に、助っ人も含めた試合ごとの登板投手数を数える
    fetchAllRowsByIds("登板投手数", gameIds, (ids, from, to) =>
      supabase.from("pitcher_results").select("game_id", { count: "exact" }).in("game_id", ids).order("id").range(from, to)
    ),
  ])

  // 試合ごとの登板投手数（助っ人を含む）。1人だけならその投手は完投
  const pitcherCountByGame = new Map<string, number>()
  for (const row of allPitcherGameIds) {
    pitcherCountByGame.set(row.game_id, (pitcherCountByGame.get(row.game_id) ?? 0) + 1)
  }

  // イニングごとの成績を取得（存在する場合は集計値として使用）
  const pitcherResultIds = pitcherResults.map((r: { id: string }) => r.id)
  const inningStatsMap = new Map<string, { hits: number; runs: number; earned_runs: number; strikeouts: number; walks: number; hit_by_pitch: number; home_runs: number; batters_faced: number; outs_pitched: number }>()
  const inningRows = await fetchAllRowsByIds("イニング別の投手成績", pitcherResultIds, (ids, from, to) =>
    supabase.from("pitcher_inning_stats").select("*", { count: "exact" }).in("pitcher_result_id", ids).order("id").range(from, to)
  )
  for (const row of inningRows) {
    const prev = inningStatsMap.get(row.pitcher_result_id) ?? { hits: 0, runs: 0, earned_runs: 0, strikeouts: 0, walks: 0, hit_by_pitch: 0, home_runs: 0, batters_faced: 0, outs_pitched: 0 }
    inningStatsMap.set(row.pitcher_result_id, {
      hits: prev.hits + row.hits,
      runs: prev.runs + row.runs,
      earned_runs: prev.earned_runs + row.earned_runs,
      strikeouts: prev.strikeouts + row.strikeouts,
      walks: prev.walks + row.walks,
      hit_by_pitch: prev.hit_by_pitch + row.hit_by_pitch,
      home_runs: prev.home_runs + row.home_runs,
      batters_faced: prev.batters_faced + row.batters_faced,
      outs_pitched: prev.outs_pitched + (row.outs ?? 3),
    })
  }

  // 打順ごとにエントリーをまとめ、打席を担当するイニング範囲を求める。
  // 助っ人や未登録選手のエントリーも範囲計算には含める（除外するとその打席が
  // 同じ打順の別の選手に加算されてしまうため）。
  type LineupRow = {
    player_id: string | null
    player_name: string
    game_id: string
    batting_order: number
    is_substitute: boolean | null
    entered_inning: number | null
    positions: string[] | null
    is_helper: boolean | null
    players: { name: string } | null
  }
  const lineupRows = rawLineupRows as unknown as LineupRow[]

  const rangesByOrder = new Map<string, ActiveRange<LineupRow>[]>()
  const entriesByOrder = new Map<string, LineupRow[]>()
  for (const entry of lineupRows) {
    const key = `${entry.game_id}-${entry.batting_order}`
    if (!entriesByOrder.has(key)) entriesByOrder.set(key, [])
    entriesByOrder.get(key)!.push(entry)
  }
  for (const [key, entries] of entriesByOrder) {
    rangesByOrder.set(key, buildActiveRanges(entries))
  }

  // 選手ごとの打撃結果を集計
  const playerResultsMap = new Map<string, PlayerBattingRecords>()

  const ensurePlayerData = (entry: LineupRow) => {
    const playerId = entry.player_id!
    if (!playerResultsMap.has(playerId)) {
      playerResultsMap.set(playerId, {
        name: entry.players?.name || entry.player_name,
        results: [],
        gameIds: new Set(),
      })
    }
    return playerResultsMap.get(playerId)!
  }

  // 試合数は出場登録ベース（打席が無い代走・守備固めも1試合として数える）
  for (const entry of lineupRows) {
    if (entry.is_helper || !entry.player_id) continue
    ensurePlayerData(entry).gameIds.add(entry.game_id)
  }

  for (const result of battingResults) {
    const ranges = rangesByOrder.get(`${result.game_id}-${result.batting_order}`)
    if (!ranges) continue
    const entry = resolveEntryForInning(ranges, result.inning)
    // 助っ人・未登録選手の打席は集計対象外（他の選手には加算しない）
    if (!entry || entry.is_helper || !entry.player_id) continue

    const playerData = ensurePlayerData(entry)
    playerData.results.push({
      gameId: result.game_id,
      hit_result: result.hit_result as HitResult,
      rbi_count: result.rbi_count || 0,
      scored: result.scored,
      stolen_second: result.stolen_second,
      stolen_third: result.stolen_third,
      stolen_home: result.stolen_home,
      runner_second: result.runner_second,
      runner_third: result.runner_third,
    })
  }

  // 投手ごとの成績を集計
  const pitcherResultsMap = new Map<string, PlayerPitchingRecords>()

  for (const result of pitcherResults) {
    if (!result.player_id) continue
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pitcherPlayerData = (result as any).players as { name: string } | null
    const pitcherName = pitcherPlayerData?.name || result.player_name

    // イニングデータがある場合はその合計を使用、なければ集約フィールドを使用
    const inning = inningStatsMap.get(result.id)

    // 完投 = その試合の投手が自分1人だけ / 完封 = 完投かつ失点0
    const runs = inning ? inning.runs : (result.runs || 0)
    const isCompleteGame = pitcherCountByGame.get(result.game_id) === 1
    const isShutout = isCompleteGame && runs === 0

    if (!pitcherResultsMap.has(result.player_id)) {
      pitcherResultsMap.set(result.player_id, { name: pitcherName, results: [] })
    }
    pitcherResultsMap.get(result.player_id)!.results.push({
      gameId: result.game_id,
      outs_pitched: inning ? inning.outs_pitched : (result.innings_outs || 0),
      hits: inning ? inning.hits : (result.hits || 0),
      runs,
      earned_runs: inning ? inning.earned_runs : (result.earned_runs || 0),
      strikeouts: inning ? inning.strikeouts : (result.strikeouts || 0),
      walks: inning ? inning.walks : (result.walks || 0),
      hit_by_pitch: inning ? inning.hit_by_pitch : (result.hit_by_pitch || 0),
      home_runs: inning ? inning.home_runs : (result.home_runs || 0),
      batters_faced: inning ? inning.batters_faced : (result.batters_faced || 0),
      pitcher_award: result.pitcher_award ?? null,
      isCompleteGame,
      isShutout,
    })
  }

  return { batting: playerResultsMap, pitching: pitcherResultsMap }
}
