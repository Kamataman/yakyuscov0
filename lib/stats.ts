import type { HitResult } from "./batting-types"

/**
 * 打撃成績の統計情報
 * 今後指標を追加する場合はここに追加
 */
export interface BattingStats {
  // 基本指標
  games: number           // 試合数
  plateAppearances: number // 打席数
  atBats: number          // 打数
  hits: number            // 安打
  doubles: number         // 二塁打
  triples: number         // 三塁打
  homeRuns: number        // 本塁打
  rbi: number             // 打点
  runs: number            // 得点
  walks: number           // 四球
  hitByPitch: number      // 死球
  strikeouts: number      // 三振
  groundedIntoDoublePlay: number // 併殺打
  sacrificeHits: number   // 犠打
  sacrificeFlies: number  // 犠飛
  stolenBases: number     // 盗塁
  
  // 得点圏（二塁または三塁に走者がいる打席）
  rispPlateAppearances: number // 得点圏打席数
  rispAtBats: number           // 得点圏打数
  rispHits: number             // 得点圏安打

  // 計算指標
  // 分母が0で算出できない場合は null（画面では "-" 表示）
  battingAverage: number | null      // 打率
  onBasePercentage: number | null    // 出塁率
  sluggingPercentage: number | null  // 長打率
  ops: number | null                 // OPS
  rispAverage: number | null         // 得点圏打率
  
  // 今後追加予定の指標例:
  // isolatedPower: number     // ISO（純粋長打率）
  // babip: number             // BABIP
  // wOBA: number              // wOBA
}

/**
 * 打撃結果からの統計計算
 * この関数は将来的にバッチ処理やサーバーサイドに移行可能な設計
 */
export function calculateBattingStats(
  battingResults: Array<{
    hit_result: HitResult
    rbi_count: number
    scored?: boolean
    stolen_second?: boolean
    stolen_third?: boolean
    stolen_home?: boolean
    runner_second?: boolean
    runner_third?: boolean
  }>,
  gamesPlayed: number
): BattingStats {
  const stats: BattingStats = {
    games: gamesPlayed,
    plateAppearances: 0,
    atBats: 0,
    hits: 0,
    doubles: 0,
    triples: 0,
    homeRuns: 0,
    rbi: 0,
    runs: 0,
    walks: 0,
    hitByPitch: 0,
    strikeouts: 0,
    groundedIntoDoublePlay: 0,
    sacrificeHits: 0,
    sacrificeFlies: 0,
    stolenBases: 0,
    rispPlateAppearances: 0,
    rispAtBats: 0,
    rispHits: 0,
    battingAverage: null,
    onBasePercentage: null,
    sluggingPercentage: null,
    ops: null,
    rispAverage: null,
  }

  for (const result of battingResults) {
    stats.plateAppearances++
    stats.rbi += result.rbi_count || 0
    if (result.scored) stats.runs++

    // 盗塁カウント
    if (result.stolen_second) stats.stolenBases++
    if (result.stolen_third) stats.stolenBases++
    if (result.stolen_home) stats.stolenBases++

    // 得点圏 = 二塁または三塁に走者がいる打席（一塁のみは含めない）
    const isRisp = !!(result.runner_second || result.runner_third)
    if (isRisp) stats.rispPlateAppearances++

    // 打数・安打の判定は通算・得点圏で共通のロジックを使う
    let isAtBat = false
    let isHit = false

    switch (result.hit_result) {
      case "単打":
        isHit = true
        isAtBat = true
        break
      case "二塁打":
        isHit = true
        isAtBat = true
        stats.doubles++
        break
      case "三塁打":
        isHit = true
        isAtBat = true
        stats.triples++
        break
      case "本塁打":
        isHit = true
        isAtBat = true
        stats.homeRuns++
        break
      case "四球":
        stats.walks++
        break
      case "死球":
        stats.hitByPitch++
        break
      case "三振":
      case "振り逃げ":
        isAtBat = true
        stats.strikeouts++
        break
      case "併殺打":
        // 打数1・アウトの扱いは従来の default と同じまま、併殺打としてカウントする
        isAtBat = true
        stats.groundedIntoDoublePlay++
        break
      case "犠打":
        stats.sacrificeHits++
        break
      case "犠飛":
        stats.sacrificeFlies++
        break
      case "妨害":
        // 打撃妨害・走塁妨害による出塁は打席には数えるが打数に数えない（規則 9.02(a)(1)）
        break
      default:
        // ゴロ、フライ、ライナー、エラー、野選
        isAtBat = true
        break
    }

    if (isAtBat) {
      stats.atBats++
      if (isRisp) stats.rispAtBats++
    }
    if (isHit) {
      stats.hits++
      if (isRisp) stats.rispHits++
    }
  }

  // 率の計算（分母が0のものは null のまま残し、「算出不能」と「0割」を区別する）
  if (stats.atBats > 0) {
    stats.battingAverage = stats.hits / stats.atBats

    // 長打率 = 塁打 / 打数
    const totalBases =
      (stats.hits - stats.doubles - stats.triples - stats.homeRuns) + // 単打
      stats.doubles * 2 +
      stats.triples * 3 +
      stats.homeRuns * 4
    stats.sluggingPercentage = totalBases / stats.atBats
  }

  // 出塁率 = (安打 + 四球 + 死球) / (打数 + 四球 + 死球 + 犠飛)
  const onBaseNumerator = stats.hits + stats.walks + stats.hitByPitch
  const onBaseDenominator = stats.atBats + stats.walks + stats.hitByPitch + stats.sacrificeFlies
  if (onBaseDenominator > 0) {
    stats.onBasePercentage = onBaseNumerator / onBaseDenominator
  }

  // OPS = 出塁率 + 長打率。どちらかが算出不能なら OPS も算出不能とする
  if (stats.onBasePercentage !== null && stats.sluggingPercentage !== null) {
    stats.ops = stats.onBasePercentage + stats.sluggingPercentage
  }

  // 得点圏打率 = 得点圏安打 / 得点圏打数
  if (stats.rispAtBats > 0) {
    stats.rispAverage = stats.rispHits / stats.rispAtBats
  }

  return stats
}

/**
 * 投手成績の統計情報
 */
export interface PitchingStats {
  games: number              // 登板数
  wins: number               // 勝利
  losses: number             // 敗北
  saves: number              // セーブ
  holds: number              // ホールド
  totalOuts: number          // 投球アウト数合計（表示用）
  inningsPitched: number     // 投球回（小数、ERA計算用）
  hits: number               // 被安打
  runs: number               // 失点
  earnedRuns: number         // 自責点
  strikeouts: number         // 奪三振
  walks: number              // 与四球
  hitByPitch: number         // 与死球
  homeRuns: number           // 被本塁打
  battersFaced: number       // 対戦打者数
  completeGames: number      // 完投
  shutouts: number           // 完封

  // 計算指標
  // 投球回0で算出できない場合は null（画面では "-" 表示）
  era: number | null                // 防御率
  whip: number | null               // WHIP
  strikeoutRate: number | null      // 奪三振率 (K/9)
  walkRate: number | null           // 与四球率 (BB/9)
}

/**
 * 投手成績の計算
 */
export function calculatePitchingStats(
  pitcherResults: Array<{
    outs_pitched: number
    hits: number
    runs: number
    earned_runs: number
    strikeouts: number
    walks: number
    hit_by_pitch: number
    home_runs: number
    batters_faced: number
    pitcher_award: string | null
    // その試合を1人で投げ切ったか（試合単位の投手数から呼び出し側が判定する）
    isCompleteGame?: boolean
    // 完投かつ失点0か
    isShutout?: boolean
  }>
): PitchingStats {
  const stats: PitchingStats = {
    games: pitcherResults.length,
    wins: 0,
    losses: 0,
    saves: 0,
    holds: 0,
    totalOuts: 0,
    inningsPitched: 0,
    hits: 0,
    runs: 0,
    earnedRuns: 0,
    strikeouts: 0,
    walks: 0,
    hitByPitch: 0,
    homeRuns: 0,
    battersFaced: 0,
    completeGames: 0,
    shutouts: 0,
    era: null,
    whip: null,
    strikeoutRate: null,
    walkRate: null,
  }

  for (const result of pitcherResults) {
    if (result.pitcher_award === 'win')  stats.wins++
    if (result.pitcher_award === 'lose') stats.losses++
    if (result.pitcher_award === 'save') stats.saves++
    if (result.pitcher_award === 'hold') stats.holds++
    stats.totalOuts += result.outs_pitched || 0
    stats.hits += result.hits || 0
    stats.runs += result.runs || 0
    stats.earnedRuns += result.earned_runs || 0
    stats.strikeouts += result.strikeouts || 0
    stats.walks += result.walks || 0
    stats.hitByPitch += result.hit_by_pitch || 0
    stats.homeRuns += result.home_runs || 0
    stats.battersFaced += result.batters_faced || 0
    if (result.isCompleteGame) stats.completeGames++
    if (result.isShutout) stats.shutouts++
  }

  stats.inningsPitched = stats.totalOuts / 3

  // 防御率 = 自責点 * 27 / 投球アウト数
  if (stats.totalOuts > 0) {
    stats.era = (stats.earnedRuns * 27) / stats.totalOuts
    stats.whip = (stats.walks + stats.hits) / stats.inningsPitched
    stats.strikeoutRate = (stats.strikeouts * 9) / stats.inningsPitched
    stats.walkRate = (stats.walks * 9) / stats.inningsPitched
  }

  return stats
}

/**
 * 統計値のフォーマット
 */
export function formatRate(value: number | null, digits: number = 3): string {
  if (value === null) return "-"
  return value.toFixed(digits).replace(/^0/, "")
}

/**
 * 防御率・WHIP など小数表記の統計値のフォーマット
 */
export function formatDecimal(value: number | null, digits: number = 2): string {
  if (value === null) return "-"
  return value.toFixed(digits)
}

/**
 * 整数の統計値のフォーマット
 */
export function formatCount(value: number | null): string {
  if (value === null) return "-"
  return value.toString()
}

/**
 * 投球アウト数を投球回（例: 5 1/3）として表示するフォーマット
 */
export function formatOuts(outs: number | null): string {
  if (outs === null) return "-"
  const whole = Math.floor(outs / 3)
  const rem = outs % 3
  return rem === 0 ? `${whole}` : `${whole} ${rem}/3`
}

/**
 * 成績集計処理のインターフェース
 * 将来的にこのインターフェースを実装したバッチ処理やキャッシュを追加可能
 */
export interface StatsCalculator {
  calculatePlayerStats(playerId: string): Promise<BattingStats>
  calculateAllPlayersStats(): Promise<Map<string, BattingStats>>
}

/**
 * シンプルな同期的な統計計算（現在の実装）
 * 将来的には以下のような実装に置き換え可能:
 * - CachedStatsCalculator: Redis等でキャッシュ
 * - BatchStatsCalculator: バックグラウンドジョブで事前計算
 * - IncrementalStatsCalculator: 差分更新
 */
export class SimpleStatsCalculator implements StatsCalculator {
  constructor(
    private fetchPlayerResults: (playerId: string) => Promise<{
      results: Array<{
        hit_result: HitResult
        rbi_count: number
        stolen_second?: boolean
        stolen_third?: boolean
        stolen_home?: boolean
        runner_second?: boolean
        runner_third?: boolean
      }>
      gamesPlayed: number
    }>
  ) {}

  async calculatePlayerStats(playerId: string): Promise<BattingStats> {
    const { results, gamesPlayed } = await this.fetchPlayerResults(playerId)
    return calculateBattingStats(results, gamesPlayed)
  }

  async calculateAllPlayersStats(): Promise<Map<string, BattingStats>> {
    // 将来的にはここでバルク取得を実装
    throw new Error("Not implemented - use individual player stats for now")
  }
}
