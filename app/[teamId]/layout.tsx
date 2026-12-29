import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { createServiceClient } from "@/lib/supabase/service"
import { isUnlistedTeam, noindexMetadata } from "@/lib/seo"
import { AppHeader } from "@/components/app-header"
import { AppFooter } from "@/components/app-footer"

interface Props {
  children: React.ReactNode
  params: Promise<{ teamId: string }>
}

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { teamId } = await params
  return isUnlistedTeam(teamId) ? noindexMetadata : {}
}

export default async function TeamLayout({ children, params }: Props) {
  const { teamId } = await params
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from("teams")
    .select("id, name")
    .eq("id", teamId)
    .maybeSingle()

  // 障害で取得できないときに「チームが見つかりません」と表示しない
  if (error) throw new Error(`チームの取得に失敗しました: ${error.message}`)

  if (!data) {
    notFound()
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader teamName={data.name} />
      {/* モバイルは固定タブバーに隠れないよう、その高さ分の余白を取る */}
      <div className="flex-1 pb-16 md:pb-0">{children}</div>
      <AppFooter />
    </div>
  )
}
