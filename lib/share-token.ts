import { createServiceClient } from "@/lib/supabase/service"

export interface SharedGame {
  id: string
  teamId: string
  teamName: string
  opponent: string
  date: string
}

/** 同時入力用の共有トークンから試合を取得する。期限切れ・存在しないトークンは null */
export async function fetchSharedGame(token: string): Promise<SharedGame | null> {
  const { data, error } = await createServiceClient()
    .from("game_share_tokens")
    .select("games!inner(id, team_id, opponent, date, teams!inner(name))")
    .eq("token", token)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle()
  if (error) throw new Error(`共有リンクの確認に失敗しました: ${error.message}`)
  if (!data) return null

  const game = data.games as unknown as {
    id: string
    team_id: string
    opponent: string
    date: string
    teams: { name: string }
  }
  return { id: game.id, teamId: game.team_id, teamName: game.teams.name, opponent: game.opponent, date: game.date }
}
