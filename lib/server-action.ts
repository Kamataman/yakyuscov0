import type { ActionResult } from "@/lib/action-result"

/** 文言をそのまま利用者に見せてよいエラー */
export class UserError extends Error {}

/**
 * Server Actionのエラーを戻り値に変える。
 * 本番では投げたエラーの文面が画面に届かないため。UserError 以外は内部情報を含みうるのでログにだけ残す。
 */
export function withActionResult<Args extends unknown[], T>(
  action: (...args: Args) => Promise<T>
): (...args: Args) => Promise<ActionResult<T>> {
  return async (...args) => {
    try {
      return { ok: true, data: await action(...args) }
    } catch (error) {
      if (error instanceof UserError) return { ok: false, error: error.message }
      console.error("Server Actionでエラーが発生しました:", error)
      return { ok: false, error: "処理に失敗しました。時間をおいて再度お試しください" }
    }
  }
}
