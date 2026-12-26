import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { notFound } from "next/navigation"
import type { Award } from "@/lib/awards"
import { APP_NAME } from "@/lib/constants"
import { loadOgFonts } from "@/lib/og-fonts"
import { isAwardsInProgress } from "@/lib/season"
import { fetchSeasonAwards, parseAwardsSeason } from "@/lib/season-awards"

export const alt = "年間表彰の受賞者"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

// Hex equivalents of the tokens in app/globals.css (ImageResponse does not support oklch)
const COLORS = {
  background: "#ffffff",
  foreground: "#121212",
  mutedForeground: "#555555",
  border: "#dedede",
  turf: "#306d3c",
}

const TEXT_FONT = "Zen Kaku Gothic New"
const NUMBER_FONT = "Oswald"

const TITLE_SUFFIX = "年 年間表彰"
const IN_PROGRESS_LABEL = "途中経過"
const EMPTY_LABEL = "表彰できる記録がまだありません"

const MAX_AWARDS = 6
// The page lists every award; the image only has room for the headline ones, in this order
const HEADLINE_TITLES = ["首位打者", "本塁打王", "打点王", "最優秀防御率", "最多勝", "最多奪三振", "盗塁王", "最多安打", "出席王"]

interface Props {
  params: Promise<{ teamId: string; season: string }>
}

function truncate(text: string, maxLength: number): string {
  const characters = [...text]
  return characters.length > maxLength ? `${characters.slice(0, maxLength - 1).join("")}…` : text
}

function formatWinners([first, ...others]: string[]): string {
  return others.length > 0 ? `${truncate(first, 6)} ほか${others.length}名` : truncate(first, 10)
}

function AwardCell({ award }: { award: Award }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 348,
        height: 178,
        padding: "12px 20px",
        border: `2px solid ${COLORS.border}`,
      }}
    >
      <div style={{ display: "flex", fontSize: 26, color: COLORS.turf }}>{award.title}</div>
      <div style={{ display: "flex", alignItems: "flex-end" }}>
        <div style={{ display: "flex", fontFamily: NUMBER_FONT, fontSize: 60, lineHeight: 1.2 }}>{award.value}</div>
        {award.unit !== "" && (
          <div style={{ display: "flex", marginLeft: 8, marginBottom: 10, fontSize: 22, color: COLORS.mutedForeground }}>
            {award.unit}
          </div>
        )}
      </div>
      <div style={{ display: "flex", fontSize: 32, lineHeight: 1.3 }}>{formatWinners(award.winners)}</div>
    </div>
  )
}

export default async function Image({ params }: Props) {
  const { teamId, season: seasonParam } = await params
  const season = parseAwardsSeason(seasonParam)
  if (season === null) notFound()

  const [awards, iconData] = await Promise.all([
    fetchSeasonAwards(teamId, season),
    readFile(join(process.cwd(), "public/apple-icon.png"), "base64"),
  ])
  if (!awards) notFound()

  const allAwards = awards.groups.flatMap((group) => group.awards)
  const headlineAwards = HEADLINE_TITLES.flatMap((title) => allAwards.find((award) => award.title === title) ?? []).slice(
    0,
    MAX_AWARDS
  )
  const teamName = truncate(awards.teamName, 20)

  const text = [
    teamName,
    TITLE_SUFFIX,
    IN_PROGRESS_LABEL,
    EMPTY_LABEL,
    APP_NAME,
    ...headlineAwards.flatMap((award) => [award.title, award.unit, formatWinners(award.winners)]),
  ].join("")
  const fonts = await loadOgFonts([
    { name: TEXT_FONT, weight: 900, text },
    { name: NUMBER_FONT, weight: 700, text: "0123456789." },
  ])

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: COLORS.background,
          color: COLORS.foreground,
          fontFamily: TEXT_FONT,
          fontWeight: 900,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: 172,
            padding: "0 60px",
            background: COLORS.foreground,
            color: COLORS.background,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 32 }}>{teamName}</div>
            <div style={{ display: "flex", alignItems: "center", fontSize: 64, lineHeight: 1.25 }}>
              <div style={{ display: "flex", fontFamily: NUMBER_FONT }}>{String(season)}</div>
              <div style={{ display: "flex" }}>{TITLE_SUFFIX}</div>
              {isAwardsInProgress(season) && (
                <div style={{ display: "flex", marginLeft: 24, fontSize: 30 }}>{IN_PROGRESS_LABEL}</div>
              )}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", fontSize: 22 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/png;base64,${iconData}`} width={76} height={76} alt="" style={{ marginBottom: 6 }} />
            {APP_NAME}
          </div>
        </div>
        <div style={{ display: "flex", height: 10, background: COLORS.turf }} />

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            flex: 1,
            alignContent: "center",
            gap: 18,
            padding: "0 60px",
          }}
        >
          {headlineAwards.length > 0 ? (
            headlineAwards.map((award) => <AwardCell key={award.title} award={award} />)
          ) : (
            <div style={{ display: "flex", fontSize: 40 }}>{EMPTY_LABEL}</div>
          )}
        </div>
      </div>
    ),
    {
      ...size,
      ...(fonts.length > 0 && { fonts }),
      headers: {
        // The default is a one-year immutable cache, which would keep serving old results
        "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
      },
    }
  )
}
