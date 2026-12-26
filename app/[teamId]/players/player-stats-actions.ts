"use server"

import { fetchPlayerGameRecords } from "@/lib/player-game-records"
import { defaultSeason, isInSeason, listSeasonYears, SEASON_ALL, type SeasonFilter } from "@/lib/season"
import {
  calculateBattingStats,
  calculatePitchingStats,
  type BattingStats,
  type PitchingStats,
} from "@/lib/stats"
import { createServiceClient } from "@/lib/supabase/service"

const RECENT_GAMES_COUNT = 3

export interface PlayerSeasonStats {
  season: SeasonFilter
  batting: BattingStats
  /** null when the player has not pitched in the season */
  pitching: PitchingStats | null
}

export interface PlayerRecentGame {
  gameId: string
  date: string
  opponent: string
  /** null when the player had no plate appearance */
  batting: BattingStats | null
  pitching: PitchingStats | null
}

export interface PlayerStatsSummary {
  /** The team's current season followed by career totals. Empty when the player has no games. */
  seasons: PlayerSeasonStats[]
  recentGames: PlayerRecentGame[]
}

interface GameRow {
  id: string
  date: string
  opponent: string
}

/** Player stats for the sheet in the players page. Public, like the stats page. */
export async function getPlayerStatsSummary(teamId: string, playerId: string): Promise<PlayerStatsSummary> {
  const supabase = createServiceClient()

  const [playerResult, gamesResult, lineupResult, pitcherResult] = await Promise.all([
    supabase.from("players").select("id").eq("id", playerId).eq("team_id", teamId).maybeSingle(),
    supabase.from("games").select("id, date, opponent").eq("team_id", teamId).order("date", { ascending: false }).order("id"),
    supabase.from("lineup_entries").select("game_id").eq("player_id", playerId).eq("is_helper", false),
    supabase.from("pitcher_results").select("game_id").eq("player_id", playerId).eq("is_helper", false),
  ])

  const error = playerResult.error ?? gamesResult.error ?? lineupResult.error ?? pitcherResult.error
  if (error) throw new Error(`選手成績の取得に失敗しました: ${error.message}`)
  if (!playerResult.data) throw new Error("選手が見つかりません")

  const teamGames: GameRow[] = gamesResult.data ?? []
  const playedGameIds = new Set(
    [...(lineupResult.data ?? []), ...(pitcherResult.data ?? [])].map((row: { game_id: string }) => row.game_id)
  )
  const playedGames = teamGames.filter((game) => playedGameIds.has(game.id))
  if (playedGames.length === 0) return { seasons: [], recentGames: [] }

  const records = await fetchPlayerGameRecords(playedGames.map((game) => game.id))
  const batting = records.batting.get(playerId)
  const pitching = records.pitching.get(playerId)

  const summarize = (games: GameRow[]) => {
    const gameIds = new Set(games.map((game) => game.id))
    const appearances = [...(batting?.gameIds ?? [])].filter((id) => gameIds.has(id)).length
    const pitchingResults = pitching?.results.filter((result) => gameIds.has(result.gameId)) ?? []
    return {
      batting: calculateBattingStats(
        batting?.results.filter((result) => gameIds.has(result.gameId)) ?? [],
        appearances
      ),
      pitching: pitchingResults.length > 0 ? calculatePitchingStats(pitchingResults) : null,
    }
  }

  // Same default season as the stats page, so that both pages show the same numbers
  const seasons: SeasonFilter[] = [defaultSeason(listSeasonYears(teamGames)), SEASON_ALL]

  return {
    seasons: seasons.map((season) => ({
      season,
      ...summarize(playedGames.filter((game) => isInSeason(game.date, season))),
    })),
    recentGames: playedGames.slice(0, RECENT_GAMES_COUNT).map((game) => {
      const summary = summarize([game])
      return {
        gameId: game.id,
        date: game.date,
        opponent: game.opponent,
        batting: summary.batting.plateAppearances > 0 ? summary.batting : null,
        pitching: summary.pitching,
      }
    }),
  }
}
