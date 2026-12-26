import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { notFound } from "next/navigation"
import { APP_NAME } from "@/lib/constants"
import { loadOgFonts } from "@/lib/og-fonts"
import { fetchSharedGame } from "@/lib/share-token"

export const alt = "試合結果をみんなで入力"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

// Hex equivalents of the tokens in app/globals.css (ImageResponse does not support oklch)
const COLORS = {
  background: "#ffffff",
  foreground: "#121212",
  mutedForeground: "#555555",
  turf: "#306d3c",
}

const TEXT_FONT = "Zen Kaku Gothic New"
const NUMBER_FONT = "Oswald"

const HEADLINE = "試合結果をみんなで入力"
const JOIN_LABEL = "開くだけで参加"
const NOTE = "登録不要・スマホでOK"

interface Props {
  params: Promise<{ token: string }>
}

function truncate(text: string, maxLength: number): string {
  const characters = [...text]
  return characters.length > maxLength ? `${characters.slice(0, maxLength - 1).join("")}…` : text
}

function TeamName({ name, color }: { name: string; color: string }) {
  const label = truncate(name, 24)
  const length = [...label].length
  const fontSize = length <= 7 ? 62 : length <= 14 ? 50 : 38
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        width: 460,
        textAlign: "center",
        fontSize,
        lineHeight: 1.3,
        wordBreak: "break-word",
        color,
      }}
    >
      {label}
    </div>
  )
}

export default async function Image({ params }: Props) {
  const { token } = await params
  const [game, iconData] = await Promise.all([
    fetchSharedGame(token),
    readFile(join(process.cwd(), "public/apple-icon.png"), "base64"),
  ])
  if (!game) notFound()

  const fonts = await loadOgFonts([
    { name: TEXT_FONT, weight: 900, text: `${game.teamName}${game.opponent}${HEADLINE}${JOIN_LABEL}${NOTE}${APP_NAME}…` },
    { name: NUMBER_FONT, weight: 700, text: "0123456789.VS" },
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
            height: 190,
            padding: "0 60px",
            background: COLORS.turf,
            color: COLORS.background,
          }}
        >
          <div style={{ display: "flex", fontSize: 72 }}>{HEADLINE}</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", fontSize: 24 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/png;base64,${iconData}`} width={84} height={84} alt="" style={{ marginBottom: 6 }} />
            {APP_NAME}
          </div>
        </div>

        <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center", padding: "0 60px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginBottom: 8,
              fontFamily: NUMBER_FONT,
              fontSize: 40,
              color: COLORS.mutedForeground,
            }}
          >
            {game.date.replaceAll("-", ".")}
          </div>
          {/* A new game can be shared before the opponent is entered */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: game.opponent ? "space-between" : "center" }}>
            <TeamName name={game.teamName} color={COLORS.turf} />
            {game.opponent && (
              <div style={{ display: "flex", fontFamily: NUMBER_FONT, fontSize: 56, color: COLORS.mutedForeground }}>VS</div>
            )}
            {game.opponent && <TeamName name={game.opponent} color={COLORS.foreground} />}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            margin: "0 60px 44px",
            paddingTop: 28,
            borderTop: `6px solid ${COLORS.foreground}`,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              width: 400,
              padding: "10px 0 14px",
              background: COLORS.foreground,
              color: COLORS.background,
              fontSize: 42,
              clipPath: "polygon(0px 0px, 400px 0px, 400px 90px, 20px 90px)",
            }}
          >
            {JOIN_LABEL}
          </div>
          <div style={{ display: "flex", marginLeft: 32, fontSize: 36 }}>{NOTE}</div>
        </div>
      </div>
    ),
    {
      ...size,
      ...(fonts.length > 0 && { fonts }),
      headers: {
        // The default is a one-year immutable cache, which would outlive the 24-hour link
        "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
      },
    }
  )
}
