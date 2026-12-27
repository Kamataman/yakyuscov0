export const APP_NAME = "やきゅスコ"
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://yakyusco.kamata.men"

export const TEAM_NAME_MAX_LENGTH = 50

// AI試合戦評（Issue #85）
export const AI_REVIEW_MIN_BATTING_RESULTS = 15
export const AI_REVIEW_MIN_PITCHER_RESULTS = 1
export const AI_REVIEW_MIN_INNINGS = 3
export const AI_REVIEW_MIN_LINEUP_ENTRIES = 1
export const AI_REVIEW_MAX_REGENERATE_COUNT = 3
// 生成が途中で落ちても「生成中」のまま残らないよう、この時間を過ぎたら生成中とみなさない
export const AI_REVIEW_GENERATING_TIMEOUT_MS = 5 * 60 * 1000
