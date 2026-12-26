import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { notFound } from "next/navigation"
import { APP_NAME } from "@/lib/constants"
import { calculateGameTotals, getGameResult, type GameResult, type InningScoreLike } from "@/lib/game-score"
import { loadOgFonts } from "@/lib/og-fonts"
import { fetchTeamSeoProfile } from "@/lib/seo"
import { createServiceClient } from "@/lib/supabase/service"

export const alt = "試合結果のスコア"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

// ImageResponse supports neither CSS variables nor oklch.
// These are the sRGB equivalents of the tokens in app/globals.css.
const COLORS = {
  background: "#ffffff",
  foreground: "#121212",
  mutedForeground: "#555555",
  border: "#dedede",
  turf: "#306d3c",
  turfTint: "#def1e0",
  stitch: "#be2e31",
}

const RESULT_LABELS: Record<GameResult, string> = { win: "勝利", lose: "敗戦", draw: "引分" }
const RESULT_COLORS: Record<GameResult, string> = {
  win: COLORS.turf,
  lose: COLORS.stitch,
  draw: COLORS.foreground,
}

const TEXT_FONT = "Zen Kaku Gothic New"
const NUMBER_FONT = "Oswald"

interface Props {
  params: Promise<{ teamId: string; id: string }>
}

function truncate(text: string, maxLength: number): string {
  const characters = [...text]
  return characters.length > maxLength ? `${characters.slice(0, maxLength - 1).join("")}…` : text
}

function TeamName({ name }: { name: string }) {
  const label = truncate(name, 24)
  const length = [...label].length
  const fontSize = length <= 7 ? 46 : length <= 14 ? 40 : 32
  return (
    <div style={{ display: "flex", width: 320, justifyContent: "center", textAlign: "center", fontSize, lineHeight: 1.3, wordBreak: "break-word" }}>
      {label}
    </div>
  )
}

interface ScoreRowProps {
  name: string
  cells: string[]
  total: number
  isOurTeam: boolean
}

function ScoreRow({ name, cells, total, isOurTeam }: ScoreRowProps) {
  const cellStyle = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: 50,
    borderRight: `1px solid ${COLORS.border}`,
    borderBottom: `1px solid ${COLORS.border}`,
  } as const
  return (
    <div
      style={{
        display: "flex",
        fontSize: 26,
        color: isOurTeam ? COLORS.turf : COLORS.foreground,
        background: isOurTeam ? COLORS.turfTint : COLORS.background,
      }}
    >
      <div style={{ ...cellStyle, width: 270, justifyContent: "flex-start", paddingLeft: 16, fontSize: 24 }}>
        {truncate(name, 10)}
      </div>
      {cells.map((cell, index) => (
        <div key={index} style={{ ...cellStyle, flex: 1, fontFamily: NUMBER_FONT }}>
          {cell}
        </div>
      ))}
      <div style={{ ...cellStyle, width: 90, fontFamily: NUMBER_FONT, fontSize: 30 }}>{String(total)}</div>
    </div>
  )
}

export default async function Image({ params }: Props) {
  const { teamId, id: gameId } = await params
  const supabase = createServiceClient()

  const [team, gameResult, iconData] = await Promise.all([
    fetchTeamSeoProfile(teamId),
    supabase
      .from("games")
      .select(
        "date, opponent, location, total_innings, is_first_batting, last_inning_x, last_inning_x_score, inning_scores(inning, our_score, opponent_score)"
      )
      .eq("id", gameId)
      .eq("team_id", teamId)
      .maybeSingle(),
    readFile(join(process.cwd(), "public/apple-icon.png"), "base64"),
  ])

  if (gameResult.error) throw new Error(`試合情報の取得に失敗しました: ${gameResult.error.message}`)
  const game = gameResult.data
  if (!team || !game) notFound()

  const inningScores: InningScoreLike[] = game.inning_scores ?? []
  // Before any score is entered the totals are 0-0, which must not be announced as a draw
  const hasScore = inningScores.length > 0
  const totals = calculateGameTotals(game, inningScores)
  const result = getGameResult(totals)
  const isFirstBatting = game.is_first_batting ?? true
  const totalInnings = game.total_innings || 9

  const buildCells = (side: "our_score" | "opponent_score", isBottom: boolean): string[] =>
    Array.from({ length: totalInnings }, (_, index) => {
      const inning = index + 1
      // The "x" cell always belongs to the last inning of the team batting second
      if (isBottom && game.last_inning_x && inning === totalInnings) {
        return `${game.last_inning_x_score ?? ""}×`
      }
      return String(inningScores.find((score) => score.inning === inning)?.[side] ?? 0)
    })

  const ourRow: ScoreRowProps = {
    name: team.name,
    cells: buildCells("our_score", !isFirstBatting),
    total: totals.our,
    isOurTeam: true,
  }
  const opponentRow: ScoreRowProps = {
    name: game.opponent,
    cells: buildCells("opponent_score", isFirstBatting),
    total: totals.opponent,
    isOurTeam: false,
  }
  const rows = isFirstBatting ? [ourRow, opponentRow] : [opponentRow, ourRow]

  const date = game.date.replaceAll("-", ".")
  const location = game.location ? truncate(game.location, 20) : ""
  const scoreFontSize = Math.max(totals.our, totals.opponent) >= 10 ? 140 : 180
  const accent = RESULT_COLORS[result]

  const fonts = await loadOgFonts([
    { name: TEXT_FONT, weight: 900, text: `${team.name}${game.opponent}${location}${RESULT_LABELS[result]}${APP_NAME}…` },
    { name: NUMBER_FONT, weight: 700, text: "0123456789.-×" },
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
            height: 122,
            padding: "0 60px",
            background: accent,
            color: COLORS.background,
            fontSize: 30,
          }}
        >
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ display: "flex", fontFamily: NUMBER_FONT, fontSize: 34, marginRight: 30 }}>{date}</div>
            <div style={{ display: "flex" }}>{location}</div>
          </div>
          {hasScore && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 136,
                height: 62,
                background: COLORS.background,
                color: accent,
                fontSize: 38,
                clipPath: "polygon(14px 0, 136px 0, 122px 100%, 0 100%)",
              }}
            >
              {RESULT_LABELS[result]}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between", padding: "0 60px" }}>
          <TeamName name={team.name} />
          <div style={{ display: "flex", alignItems: "center", fontFamily: NUMBER_FONT, fontSize: scoreFontSize, lineHeight: 1 }}>
            <div style={{ display: "flex", color: COLORS.turf }}>{String(totals.our)}</div>
            <div style={{ display: "flex", color: COLORS.mutedForeground, fontSize: 80, margin: "0 30px" }}>-</div>
            <div style={{ display: "flex" }}>{String(totals.opponent)}</div>
          </div>
          <TeamName name={game.opponent} />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            margin: "0 60px 28px",
            borderTop: `1px solid ${COLORS.border}`,
            borderLeft: `1px solid ${COLORS.border}`,
          }}
        >
          {rows.map((row) => (
            <ScoreRow key={String(row.isOurTeam)} {...row} />
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            margin: "0 60px",
            padding: "14px 0 22px",
            borderTop: `6px solid ${COLORS.foreground}`,
            fontSize: 24,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${iconData}`} width={40} height={40} alt="" style={{ marginRight: 14 }} />
          {APP_NAME}
        </div>
      </div>
    ),
    {
      ...size,
      ...(fonts.length > 0 && { fonts }),
      headers: {
        // The default is a one-year immutable cache, which would keep serving an old score
        "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
      },
    }
  )
}
