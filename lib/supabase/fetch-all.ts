/**
 * Supabase（PostgREST）は返却行数に上限（max_rows、既定1000行）があり、超えた分は
 * エラーを出さずに切り捨てる。複数の試合・チームにまたがって行を集めるクエリは
 * 上限に達し得るため、このファイルの関数を通して全件を取得する。
 */

interface PageResult<T> {
  data: T[] | null
  error: { message: string } | null
  count: number | null
}

/**
 * from〜to行目（両端を含む）を取得するクエリ。次の2点を必ず指定すること。
 * - `.select(..., { count: "exact" })`: 取りこぼしの有無を総件数で判定するため
 * - 一意な列での `.order()`: ページ間で行の重複・欠落を起こさないため
 */
type PageQuery<T> = (from: number, to: number) => PromiseLike<PageResult<T>>

const PAGE_SIZE = 1000
/** `.in()` に渡すIDの最大数。IDはURLに載るため、多すぎるとURL長の上限を超える */
const ID_CHUNK_SIZE = 100

/** 返却行数の上限に関わらず全件を取得する。失敗時は不完全な結果を返さず例外を投げる */
export async function fetchAllRows<T>(label: string, query: PageQuery<T>): Promise<T[]> {
  const fetchPage = async (from: number) => {
    const { data, error, count } = await query(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(`${label}の取得に失敗しました: ${error.message}`)
    return { rows: data ?? [], count }
  }

  const first = await fetchPage(0)
  if (first.count === null) throw new Error(`${label}の総件数を取得できませんでした`)

  const rows = first.rows
  while (rows.length < first.count) {
    // サーバー側の上限が PAGE_SIZE より小さくても飛ばさないよう、実際に取得できた行数だけ進める
    const { rows: nextRows } = await fetchPage(rows.length)
    if (nextRows.length === 0) throw new Error(`${label}を全件取得できませんでした`)
    rows.push(...nextRows)
  }
  return rows
}

/** IDの一覧で絞り込むクエリを、IDを分割しながら全件取得する */
export async function fetchAllRowsByIds<T>(
  label: string,
  ids: string[],
  query: (ids: string[], from: number, to: number) => PromiseLike<PageResult<T>>
): Promise<T[]> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += ID_CHUNK_SIZE) {
    chunks.push(ids.slice(i, i + ID_CHUNK_SIZE))
  }
  const results = await Promise.all(
    chunks.map((chunk) => fetchAllRows<T>(label, (from, to) => query(chunk, from, to)))
  )
  return results.flat()
}
