import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Trophy } from "lucide-react"
import { LinkPendingOverlay } from "@/components/link-pending-overlay"
import { ShareResultButton } from "@/components/share-result-button"
import { selectAwards, type Award } from "@/lib/awards"
import { APP_NAME } from "@/lib/constants"
import { fetchPlayerGameRecords } from "@/lib/player-game-records"
import { awardsPath, filterBySeason, isAwardsInProgress, listSeasonYears } from "@/lib/season"
import { fetchTeamSeoProfile, noindexMetadata } from "@/lib/seo"
import { formatDecimal } from "@/lib/stats"
import { createServiceClient } from "@/lib/supabase/service"
import { cn } from "@/lib/utils"

interface Props {
  params: Promise<{ teamId: string; season: string }>
}

function parseSeason(param: string): number | null {
  return /^\d{4}$/.test(param) ? Number(param) : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { teamId, season: seasonParam } = await params
  const season = parseSeason(seasonParam)
  const team = await fetchTeamSeoProfile(teamId)
  if (!team || season === null) return noindexMetadata

  const title = `${team.name}の${season}年 年間表彰`
  const description = `${team.name}の${season}年の個人タイトル受賞者を${APP_NAME}で公開しています。`
  const path = awardsPath(teamId, season)
  // openGraph を上書きすると共通画像が引き継がれないため、明示的に指定する
  const images = ["/opengraph-image"]
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, images },
    twitter: { card: "summary_large_image", title, description, images },
  }
}

export default async function AwardsPage({ params }: Props) {
  const { teamId, season: seasonParam } = await params
  const season = parseSeason(seasonParam)
  if (season === null) notFound()

  const supabase = createServiceClient()
  const [gamesResult, teamResult] = await Promise.all([
    supabase.from("games").select("id, date").eq("team_id", teamId),
    supabase
      .from("teams")
      .select("name, qualified_pa_coefficient, qualified_ip_coefficient")
      .eq("id", teamId)
      .single(),
  ])
  if (gamesResult.error) throw new Error(`試合の取得に失敗しました: ${gamesResult.error.message}`)
  if (teamResult.error) throw new Error(`チームの取得に失敗しました: ${teamResult.error.message}`)

  const seasons = listSeasonYears(gamesResult.data)
  if (!seasons.includes(season)) notFound()

  const team = teamResult.data
  const gameIds = filterBySeason(gamesResult.data, season).map((game) => game.id)
  // 規定打席・規定投球回は個人成績ページと同じ基準にする
  const qualified = {
    plateAppearances: gameIds.length * (team.qualified_pa_coefficient ?? 3.1),
    inningsPitched: gameIds.length * (team.qualified_ip_coefficient ?? 1),
  }
  const groups = selectAwards(await fetchPlayerGameRecords(gameIds), qualified)

  return (
    <main className="bg-background">
      <div className="mx-auto max-w-4xl p-4 md:p-6">
        {seasons.length > 1 && (
          <nav aria-label="年度の切り替え" className="mb-4 flex overflow-x-auto border border-border p-1">
            {seasons.map((year) => (
              <Link
                key={year}
                href={awardsPath(teamId, year)}
                aria-current={year === season ? "page" : undefined}
                className={cn(
                  "relative shrink-0 whitespace-nowrap px-4 py-2 text-sm font-bold transition-all duration-200",
                  year === season
                    ? "bg-turf text-turf-foreground active:opacity-75"
                    : "text-muted-foreground hover:text-foreground active:bg-turf-tint"
                )}
              >
                <LinkPendingOverlay>
                  <span className="font-display">{year}</span>年
                </LinkPendingOverlay>
              </Link>
            ))}
          </nav>
        )}

        <header className="diagonal-cut-lg bg-foreground py-6 pl-12 pr-5 text-background">
          <p className="text-sm font-bold text-background/80">{team.name}</p>
          <h1 className="mt-1 flex items-center gap-3 text-3xl font-black leading-tight">
            <span>
              <span className="font-display">{season}</span>年 <span className="whitespace-nowrap">年間表彰</span>
            </span>
            <Trophy aria-hidden className="ml-auto h-10 w-10 shrink-0" />
          </h1>
          <p className="mt-2 text-sm text-background/80">
            全<span className="font-display">{gameIds.length}</span>試合
            {isAwardsInProgress(season) && "・途中経過"}
          </p>
        </header>

        {groups.length === 0 ? (
          <p className="mt-6 border border-border p-8 text-center text-muted-foreground">
            表彰できる記録がまだありません
          </p>
        ) : (
          <>
            <div className="mt-4 flex justify-end">
              <ShareResultButton
                path={awardsPath(teamId, season)}
                text={`${team.name} ${season}年 年間表彰`}
                label="表彰を共有"
              />
            </div>

            {groups.map((group) => (
              <section key={group.heading} className="mt-6">
                <h2 className="border-b-4 border-foreground pb-2 text-lg font-bold text-foreground">
                  {group.heading}
                </h2>
                <ul className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
                  {group.awards.map((award) => (
                    <AwardCell key={award.title} award={award} />
                  ))}
                </ul>
              </section>
            ))}

            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              首位打者・最高出塁率は規定打席（{formatDecimal(qualified.plateAppearances, 1)}）、最優秀防御率は規定投球回（
              {formatDecimal(qualified.inningsPitched, 1)}）以上の選手が対象です。
            </p>
          </>
        )}
      </div>
    </main>
  )
}

function AwardCell({ award }: { award: Award }) {
  return (
    <li className="border border-border p-3">
      <h3 className="text-sm font-bold text-turf">{award.title}</h3>
      <p className="mt-1 text-foreground">
        <span className="font-display text-3xl font-bold leading-none">{award.value}</span>
        {award.unit && <span className="ml-1 text-xs text-muted-foreground">{award.unit}</span>}
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-3 text-base font-bold leading-snug text-foreground">
        {award.winners.map((winner, index) => (
          <li key={`${winner}-${index}`}>{winner}</li>
        ))}
      </ul>
    </li>
  )
}
