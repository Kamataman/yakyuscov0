import type { Metadata } from "next"
import Link from "next/link"
import Image from "next/image"
import { Calendar, MessageCircle, PlusCircle, Trophy } from "lucide-react"
import { buildTeamDescription, fetchTeamSeoProfile, noindexMetadata } from "@/lib/seo"
import { createServiceClient } from "@/lib/supabase/service"
import { requireTeamAdmin } from "@/lib/auth"
import { fetchTeamHeaderImage, fetchTeamImages } from "@/lib/team-images-server"
import { TeamPhotoCarousel } from "@/components/team-photo-carousel"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { LinkPendingIndicator } from "@/components/link-pending-indicator"
import { cn } from "@/lib/utils"
import {
  calculateGameTotals,
  getGameResult,
  summarizeTeamRecord,
  type InningScoreLike,
} from "@/lib/game-score"
import {
  awardsPath,
  defaultSeason,
  filterBySeason,
  formatSeasonLabel,
  getAwardsBannerSeason,
  listSeasonYears,
  seasonHref,
} from "@/lib/season"
import { TeamRecordSummary } from "@/components/team-record-summary"

interface GameSummary {
  id: string
  date: string
  opponent: string
  total_innings: number | null
  is_first_batting: boolean | null
  last_inning_x: boolean | null
  last_inning_x_score: number | null
  inning_scores: InningScoreLike[]
}

interface TeamProfileExtra {
  description: string | null
  activity_area: string | null
  activity_days: string | null
  team_level: string | null
  league: string | null
  founded_period: string | null
  average_age: string | null
  notes: string | null
}

interface Props {
  params: Promise<{ teamId: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { teamId } = await params
  const team = await fetchTeamSeoProfile(teamId)
  if (!team) return noindexMetadata

  return {
    title: team.name,
    description: buildTeamDescription(team, "チームページ"),
    alternates: { canonical: `/${teamId}` },
  }
}

export default async function TeamDashboardPage({ params }: Props) {
  const { teamId } = await params
  const supabase = createServiceClient()

  const [gamesResult, nameResult, profileResult, adminSession, headerImage, photos, ownerCountResult] =
    await Promise.all([
      supabase
        .from("games")
        .select(
          "id, date, opponent, total_innings, is_first_batting, last_inning_x, last_inning_x_score, inning_scores(inning, our_score, opponent_score)"
        )
        .eq("team_id", teamId)
        .order("date", { ascending: false }),
      supabase
        .from("teams")
        .select("name")
        .eq("id", teamId)
        .single(),
      supabase
        .from("teams")
        .select(
          "description, activity_area, activity_days, team_level, league, founded_period, average_age, notes"
        )
        .eq("id", teamId)
        .maybeSingle(),
      requireTeamAdmin(teamId),
      fetchTeamHeaderImage(teamId),
      fetchTeamImages(teamId, "photo"),
      supabase
        .from("team_members")
        .select("id", { count: "exact", head: true })
        .eq("team_id", teamId)
        .eq("role", "owner"),
    ])

  const games = (gamesResult.data ?? []) as unknown as GameSummary[]
  const teamName = nameResult.data?.name ?? teamId
  const profile = profileResult.data as TeamProfileExtra | null
  const isAdmin = !!adminSession
  const canReceiveContact = (ownerCountResult.count ?? 0) > 0

  const profileDetailRows = (
    [
      { label: "活動地域", value: profile?.activity_area },
      { label: "活動曜日", value: profile?.activity_days },
      { label: "チームレベル", value: profile?.team_level },
      { label: "所属リーグ・大会", value: profile?.league },
      { label: "結成時期", value: profile?.founded_period },
      { label: "平均年齢", value: profile?.average_age },
      { label: "その他", value: profile?.notes },
    ] as { label: string; value: string | null | undefined }[]
  ).filter((row): row is { label: string; value: string } => !!row.value)

  const recentGames = games.slice(0, 3)

  // トップでは今年度の成績を出す。今年の試合がまだない場合は直近の年度にフォールバックする
  const seasons = listSeasonYears(games)
  const currentSeason = defaultSeason(seasons)
  const seasonRecord = summarizeTeamRecord(
    filterBySeason(games, currentSeason).map((game) =>
      getGameResult(calculateGameTotals(game, game.inning_scores || []))
    )
  )

  const awardsSeason = getAwardsBannerSeason()
  const showAwardsBanner = awardsSeason !== null && seasons.includes(awardsSeason)

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl p-4 md:p-6">
        {/* チームプロフィール */}
        <div className="mb-8">
          {/* ヘッダー画像（未設定の場合は表示しない） */}
          {headerImage && (
            <div className="diagonal-cut flex h-40 w-full items-center justify-center overflow-hidden md:h-56">
              <Image
                src={headerImage.url}
                alt={teamName}
                width={headerImage.width ?? 1200}
                height={headerImage.height ?? 400}
                className="h-full w-full object-cover"
                style={{ objectPosition: `50% ${headerImage.positionY}%` }}
                priority
              />
            </div>
          )}
          <div className="py-6">
            <h1 className="text-2xl font-black text-foreground">{teamName}</h1>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
              {profile?.description || "チーム紹介文は準備中です"}
            </p>

            {/* チーム写真カルーセル（未アップロードの場合は表示しない） */}
            {photos.length > 0 && (
              <div className="mt-6">
                <TeamPhotoCarousel photos={photos} teamName={teamName} />
              </div>
            )}

            {/* チーム情報アコーディオン */}
            {profileDetailRows.length > 0 ? (
              <div className="mt-6 border border-border">
                <Accordion type="single" collapsible>
                  <AccordionItem value="team-info">
                    <AccordionTrigger className="px-4 text-base font-bold text-foreground">
                      チーム情報
                    </AccordionTrigger>
                    <AccordionContent className="px-4">
                      <dl className="divide-y divide-border">
                        {profileDetailRows.map((row) => (
                          <div key={row.label} className="grid grid-cols-3 gap-4 py-2 text-sm">
                            <dt className="text-muted-foreground">{row.label}</dt>
                            <dd className="col-span-2 whitespace-pre-wrap text-foreground">{row.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </div>
            ) : (
              isAdmin && (
                <div className="mt-6 border border-border p-4 text-sm">
                  <Link href={`/${teamId}/settings`} className="font-medium text-turf hover:underline">
                    チーム設定でチーム情報を入力する
                  </Link>
                </div>
              )
            )}

            {/* チームへの問い合わせ */}
            {canReceiveContact && (
              <div className="mt-6">
                <Link
                  href={`/${teamId}/contact`}
                  className="flex items-center justify-center gap-2 border border-border px-4 py-2.5 text-sm font-medium text-foreground/70 transition-colors hover:bg-muted active:bg-muted"
                >
                  <MessageCircle className="h-4 w-4" />
                  このチームに問い合わせる
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* クイックアクション（管理者のみ表示） */}
        {isAdmin && (
          <div className="mb-8">
            <Link
              href={`/${teamId}/games/new`}
              className="diagonal-cut flex items-center justify-center gap-3 bg-turf px-6 py-5 text-turf-foreground transition-opacity hover:opacity-90 active:scale-[0.98]"
            >
              <PlusCircle className="h-6 w-6" />
              <span className="text-lg font-bold">新しい試合を記録</span>
              <LinkPendingIndicator className="h-6 w-6" />
            </Link>
          </div>
        )}

        {/* 年度の成績 */}
        {seasons.length > 0 && (
          <div className="mt-8">
            <div className="flex items-baseline justify-between border-b-4 border-foreground pb-2">
              <h2 className="text-lg font-bold text-foreground">{formatSeasonLabel(currentSeason)}の成績</h2>
              <Link
                href={seasonHref(`/${teamId}/games`, currentSeason)}
                className="text-sm font-medium text-turf transition-all duration-200 hover:underline active:opacity-75"
              >
                試合一覧へ
              </Link>
            </div>
            <TeamRecordSummary record={seasonRecord} className="mt-3" />
          </div>
        )}

        {/* 年間表彰（年末年始のみ） */}
        {showAwardsBanner && (
          <Link
            href={awardsPath(teamId, awardsSeason)}
            className="diagonal-cut-lg mt-8 flex items-center gap-4 bg-foreground py-5 pl-10 pr-5 text-background transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <Trophy aria-hidden className="h-9 w-9 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-black leading-tight">
                <span className="font-display">{awardsSeason}</span>年 年間表彰
              </span>
              <span className="mt-1 block text-sm text-background/80">個人タイトルの受賞者を発表</span>
            </span>
            <LinkPendingIndicator className="h-5 w-5" />
          </Link>
        )}

        {/* 直近の試合 */}
        <div className="mt-8">
          <h2 className="pb-2 text-lg font-bold text-foreground border-b-4 border-foreground">直近の試合</h2>
          <div className="py-2">
            {recentGames.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Calendar className="mb-3 h-12 w-12 text-muted-foreground/50" />
                <p className="text-muted-foreground">まだ試合が記録されていません</p>
                {isAdmin && (
                  <Link
                    href={`/${teamId}/games/new`}
                    className="mt-4 text-sm font-medium text-turf hover:underline"
                  >
                    最初の試合を記録する
                  </Link>
                )}
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentGames.map((game) => {
                  const total = calculateGameTotals(game, game.inning_scores || [])
                  const result = getGameResult(total)
                  return (
                    <Link
                      key={game.id}
                      href={`/${teamId}/games/${game.id}`}
                      className="flex items-center justify-between py-3 transition-colors hover:bg-muted/50 active:bg-muted/50"
                    >
                      <div>
                        <p className="text-sm text-muted-foreground">{game.date}</p>
                        <p className="font-bold text-foreground">vs {game.opponent}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            "px-2 py-0.5 text-xs font-bold",
                            result === "win"
                              ? "bg-turf text-turf-foreground"
                              : result === "lose"
                                ? "bg-stitch text-stitch-foreground"
                                : "border border-foreground text-foreground"
                          )}
                        >
                          {result === "win" ? "勝" : result === "lose" ? "敗" : "分"}
                        </div>
                        <span className="font-display text-lg font-bold text-foreground whitespace-nowrap">
                          {total.our}-{total.opponent}
                        </span>
                      </div>
                    </Link>
                  )
                })}
                {games.length > 3 && (
                  <Link
                    href={`/${teamId}/games`}
                    className="block py-3 text-center text-sm font-medium text-turf hover:underline"
                  >
                    すべての試合を見る
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
