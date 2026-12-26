import { selectAwards, type AwardGroup } from "@/lib/awards"
import { fetchPlayerGameRecords } from "@/lib/player-game-records"
import { filterBySeason, listSeasonYears } from "@/lib/season"
import { createServiceClient } from "@/lib/supabase/service"

export interface SeasonAwards {
  teamName: string
  /** 試合が存在する年度（新しい順） */
  seasons: number[]
  gamesCount: number
  qualified: { plateAppearances: number; inningsPitched: number }
  groups: AwardGroup[]
}

/** URLの年度部分を解釈する。4桁の数字でなければ null */
export function parseAwardsSeason(param: string): number | null {
  return /^\d{4}$/.test(param) ? Number(param) : null
}

/**
 * 年間表彰の内容を取得する。チームまたはその年度の試合がなければ null。
 * 表彰ページと共有用の画像で内容がずれないよう、両方ともこの関数を使う。
 */
export async function fetchSeasonAwards(teamId: string, season: number): Promise<SeasonAwards | null> {
  const supabase = createServiceClient()
  const [gamesResult, teamResult] = await Promise.all([
    supabase.from("games").select("id, date").eq("team_id", teamId),
    supabase
      .from("teams")
      .select("name, qualified_pa_coefficient, qualified_ip_coefficient")
      .eq("id", teamId)
      .maybeSingle(),
  ])
  if (gamesResult.error) throw new Error(`試合の取得に失敗しました: ${gamesResult.error.message}`)
  if (teamResult.error) throw new Error(`チームの取得に失敗しました: ${teamResult.error.message}`)

  const team = teamResult.data
  const seasons = listSeasonYears(gamesResult.data)
  if (!team || !seasons.includes(season)) return null

  const gameIds = filterBySeason(gamesResult.data, season).map((game) => game.id)
  // 規定打席・規定投球回は個人成績ページと同じ基準にする
  const qualified = {
    plateAppearances: gameIds.length * (team.qualified_pa_coefficient ?? 3.1),
    inningsPitched: gameIds.length * (team.qualified_ip_coefficient ?? 1),
  }
  return {
    teamName: team.name,
    seasons,
    gamesCount: gameIds.length,
    qualified,
    groups: selectAwards(await fetchPlayerGameRecords(gameIds), qualified),
  }
}
