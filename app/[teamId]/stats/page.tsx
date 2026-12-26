import type { Metadata } from "next"
import { createServiceClient } from "@/lib/supabase/service"
import { requireTeamAdmin } from "@/lib/auth"
import { buildTeamDescription, fetchTeamSeoProfile, noindexMetadata } from "@/lib/seo"
import { calculateBattingStats, calculatePitchingStats, type BattingStats, type PitchingStats } from "@/lib/stats"
import { fetchPlayerGameRecords } from "@/lib/player-game-records"
import { filterBySeason, listSeasonYears, resolveSeason } from "@/lib/season"
import { StatsClient } from "./stats-client"

interface PlayerBattingStats {
  playerId: string
  playerName: string
  stats: BattingStats
  isQualified: boolean
}

interface PlayerPitchingStats {
  playerId: string
  playerName: string
  stats: PitchingStats
  isQualified: boolean
}

interface Props {
  params: Promise<{ teamId: string }>
  searchParams: Promise<{ season?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { teamId } = await params
  const team = await fetchTeamSeoProfile(teamId)
  if (!team) return noindexMetadata

  return {
    title: `${team.name}の個人成績`,
    description: buildTeamDescription(team, "個人成績(打率・出塁率・OPS・防御率)"),
    alternates: { canonical: `/${teamId}/stats` },
  }
}

export default async function StatsPage({ params, searchParams }: Props) {
  const { teamId } = await params
  const { season: seasonParam } = await searchParams
  const supabase = createServiceClient()

  const [adminSession, gamesResult, teamResult] = await Promise.all([
    requireTeamAdmin(teamId),
    supabase.from("games").select("id, date").eq("team_id", teamId),
    supabase.from("teams").select("qualified_pa_coefficient, qualified_ip_coefficient").eq("id", teamId).single(),
  ])

  // 成績は年度単位で集計する。規定打席・規定投球回もその年度の試合数から算出する
  const allGames = gamesResult.data ?? []
  const seasons = listSeasonYears(allGames)
  const season = resolveSeason(seasonParam, seasons)
  const gameIds = filterBySeason(allGames, season).map((game) => game.id)
  const seasonGamesCount = gameIds.length
  const paCoefficient = teamResult.data?.qualified_pa_coefficient ?? 3.1
  const ipCoefficient = teamResult.data?.qualified_ip_coefficient ?? 1
  const qualifiedPlateAppearances = seasonGamesCount * paCoefficient
  const qualifiedInningsPitched = seasonGamesCount * ipCoefficient

  if (gameIds.length === 0) {
    return (
      <StatsClient
        battingStats={[]}
        pitchingStats={[]}
        isAdmin={!!adminSession}
        teamId={teamId}
        qualifiedPlateAppearances={qualifiedPlateAppearances}
        qualifiedInningsPitched={qualifiedInningsPitched}
        seasons={seasons}
        season={season}
        seasonGamesCount={seasonGamesCount}
      />
    )
  }

  const { batting, pitching } = await fetchPlayerGameRecords(gameIds)

  const battingStats: PlayerBattingStats[] = []
  for (const [playerId, data] of batting) {
    const stats = calculateBattingStats(data.results, data.gameIds.size)
    battingStats.push({
      playerId,
      playerName: data.name,
      stats,
      isQualified: stats.plateAppearances >= qualifiedPlateAppearances,
    })
  }
  battingStats.sort((a, b) => b.stats.plateAppearances - a.stats.plateAppearances)

  const pitchingStats: PlayerPitchingStats[] = []
  for (const [pitcherId, data] of pitching) {
    const stats = calculatePitchingStats(data.results)
    pitchingStats.push({
      playerId: pitcherId,
      playerName: data.name,
      stats,
      isQualified: stats.inningsPitched >= qualifiedInningsPitched,
    })
  }
  pitchingStats.sort((a, b) => b.stats.games - a.stats.games)

  return (
    <StatsClient
      battingStats={battingStats}
      pitchingStats={pitchingStats}
      isAdmin={!!adminSession}
      teamId={teamId}
      qualifiedPlateAppearances={qualifiedPlateAppearances}
      qualifiedInningsPitched={qualifiedInningsPitched}
      seasons={seasons}
      season={season}
      seasonGamesCount={seasonGamesCount}
    />
  )
}
