export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

/** Server Actionの結果を取り出す。失敗していれば、画面に表示できる文言の Error を投げる。 */
export async function unwrapAction<T>(action: Promise<ActionResult<T>>): Promise<T> {
  let result: ActionResult<T>
  try {
    result = await action
  } catch (error) {
    console.error("Server Actionの呼び出しに失敗しました:", error)
    throw new Error("通信に失敗しました。時間をおいて再度お試しください")
  }
  if (!result.ok) throw new Error(result.error)
  return result.data
}
