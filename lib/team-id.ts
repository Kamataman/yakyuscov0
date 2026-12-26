/**
 * アプリ自身のルートと衝突するため、チームIDとして使えない文字列。
 * チームページは /{teamId} なので、同名の静的ルートがあるとチームページを開けなくなる。
 * app/ 直下にルートを追加したときは、ここにも追加すること。
 */
const RESERVED_TEAM_IDS = new Set([
  "api",
  "auth",
  "guide",
  "invite",
  "opengraph-image",
  "password-reset",
  "register",
  "share",
  "teams",
])

export function isReservedTeamId(teamId: string): boolean {
  return RESERVED_TEAM_IDS.has(teamId)
}

/** チームIDの形式を検証し、問題があればユーザー向けのメッセージを返す。 */
export function getTeamIdError(teamId: string): string | null {
  if (!/^[a-z0-9-]+$/.test(teamId)) {
    return "チームIDは英小文字、数字、ハイフンのみ使用できます"
  }
  if (isReservedTeamId(teamId)) {
    return "このチームIDは使用できません。別のIDを入力してください"
  }
  return null
}
