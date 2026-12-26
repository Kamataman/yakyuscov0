import type { Metadata } from "next"
import { createServiceClient } from "@/lib/supabase/service"
import { notFound } from "next/navigation"
import { APP_NAME } from "@/lib/constants"
import { noindexMetadata } from "@/lib/seo"
import { fetchSharedGame } from "@/lib/share-token"
import { ShareGameEditor } from "./share-game-editor"

export const dynamic = "force-dynamic"

interface PageProps {
  params: Promise<{ token: string }>
}

// 共有トークンは期限切れで404になるため、インデックスさせない。
// LINEなどに貼ったときの表示のため、タイトルと説明だけを試合ごとに出す。
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params
  const game = await fetchSharedGame(token)
  if (!game) return noindexMetadata

  // 新しい試合は対戦相手が未入力のまま共有されることがある
  const title = game.opponent
    ? `${game.teamName} vs ${game.opponent} をみんなで入力`
    : `${game.teamName}の試合結果をみんなで入力`
  const description = "リンクを開くだけで、試合結果の入力に参加できます。登録は不要です。"
  return {
    ...noindexMetadata,
    title,
    description,
    // 画像は同じ階層の opengraph-image.tsx が自動で設定される
    openGraph: { type: "website", locale: "ja_JP", siteName: APP_NAME, title, description },
    twitter: { card: "summary_large_image", title, description },
  }
}

export default async function SharePage({ params }: PageProps) {
  const { token } = await params
  const game = await fetchSharedGame(token)
  if (!game) notFound()

  const supabase = createServiceClient()
  const { data: players } = await supabase
    .from("players")
    .select("id, name, number")
    .eq("team_id", game.teamId)
    .order("number", { ascending: true, nullsFirst: false })
    .order("name")

  return (
    <ShareGameEditor
      gameId={game.id}
      teamId={game.teamId}
      shareToken={token}
      opponent={game.opponent}
      date={game.date}
      players={players ?? []}
    />
  )
}
