import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { APP_NAME } from "@/lib/constants"
import { loadOgFonts } from "@/lib/og-fonts"

export const alt = `${APP_NAME} - 試合中に、みんなで同時にスコア入力。野球チームの成績管理アプリ`
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"
// Regenerate daily so that a font failure at build time does not stay until the next deploy
export const revalidate = 86400

// Hex equivalents of the tokens in app/globals.css (ImageResponse does not support oklch)
const COLORS = {
  background: "#ffffff",
  foreground: "#121212",
  border: "#dedede",
  turf: "#306d3c",
  turfTint: "#def1e0",
}

const TEXT_FONT = "Zen Kaku Gothic New"
const NUMBER_FONT = "Oswald"

const TAGLINE = "野球チームの成績管理アプリ"
const HEADLINE = ["試合中に、", "みんなで同時に", "スコア入力。"]
const FREE_LABEL = "無料"
const JOIN_LABEL = "URLを送るだけで、すぐ参加"
const INPUT_TITLE = "みんなで入力"
const INPUT_STATUS = "入力中…"
const REVIEW_LABEL = "AI戦評"
const REVIEW_LINES = ["7回裏、山田の中前打で", "サヨナラ勝ち。"]

interface InputExample {
  initial: string
  label: string
  value: string
  isNumber: boolean
}

const INPUT_EXAMPLES: InputExample[] = [
  { initial: "山", label: "打席", value: "中安", isNumber: false },
  { initial: "佐", label: "投球回", value: "7", isNumber: true },
  { initial: "鈴", label: "得点", value: "4-3", isNumber: true },
]

function InputRow({ initial, label, value, isNumber }: InputExample) {
  return (
    <div style={{ display: "flex", alignItems: "center", height: 86, borderBottom: `2px solid ${COLORS.border}` }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 54,
          height: 54,
          borderRadius: 27,
          background: COLORS.turf,
          color: COLORS.background,
          fontSize: 28,
        }}
      >
        {initial}
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, marginLeft: 16 }}>
        <div style={{ display: "flex", fontSize: 29, lineHeight: 1.2 }}>{label}</div>
        <div style={{ display: "flex", fontSize: 20, fontWeight: 700, color: COLORS.turf }}>{INPUT_STATUS}</div>
      </div>
      {isNumber ? (
        <div style={{ display: "flex", fontFamily: NUMBER_FONT, fontWeight: 700, fontSize: 54, lineHeight: 1 }}>{value}</div>
      ) : (
        <div style={{ display: "flex", fontSize: 40, color: COLORS.turf }}>{value}</div>
      )}
    </div>
  )
}

export default async function OpengraphImage() {
  const text = [
    APP_NAME,
    TAGLINE,
    ...HEADLINE,
    FREE_LABEL,
    JOIN_LABEL,
    INPUT_TITLE,
    INPUT_STATUS,
    REVIEW_LABEL,
    ...REVIEW_LINES,
    ...INPUT_EXAMPLES.flatMap(({ initial, label, value }) => [initial, label, value]),
  ].join("")

  const [iconBase64, fonts] = await Promise.all([
    readFile(join(process.cwd(), "public/apple-icon.png"), "base64"),
    loadOgFonts([
      { name: TEXT_FONT, weight: 900, text },
      { name: TEXT_FONT, weight: 700, text },
      { name: NUMBER_FONT, weight: 700, text: "0123456789-" },
    ]),
  ])

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          width: "100%",
          height: "100%",
          background: COLORS.background,
          color: COLORS.foreground,
          fontFamily: TEXT_FONT,
          fontWeight: 900,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            display: "flex",
            width: 740,
            height: 630,
            background: COLORS.turf,
            clipPath: "polygon(0px 0px, 740px 0px, 650px 630px, 0px 630px)",
          }}
        />

        <div
          style={{
            position: "absolute",
            left: 60,
            top: 48,
            display: "flex",
            flexDirection: "column",
            width: 660,
            color: COLORS.background,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <img src={`data:image/png;base64,${iconBase64}`} width={80} height={80} alt="" />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 40, lineHeight: 1.15 }}>{APP_NAME}</div>
              <div style={{ display: "flex", fontSize: 25, fontWeight: 700 }}>{TAGLINE}</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 32, fontSize: 82, lineHeight: 1.22 }}>
            {HEADLINE.map((line) => (
              <div key={line} style={{ display: "flex" }}>{line}</div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", marginTop: 26, fontSize: 32 }}>
            <div
              style={{
                display: "flex",
                width: 118,
                padding: "6px 0 8px 18px",
                background: COLORS.background,
                color: COLORS.turf,
                clipPath: "polygon(0px 0px, 118px 0px, 104px 70px, 0px 70px)",
              }}
            >
              {FREE_LABEL}
            </div>
            <div style={{ display: "flex", marginLeft: 12 }}>{JOIN_LABEL}</div>
          </div>
        </div>

        <div style={{ position: "absolute", left: 768, top: 44, display: "flex", flexDirection: "column", width: 384 }}>
          <div style={{ display: "flex", paddingBottom: 6, borderBottom: `5px solid ${COLORS.foreground}`, fontSize: 28 }}>
            {INPUT_TITLE}
          </div>
          {INPUT_EXAMPLES.map((example) => (
            <InputRow key={example.label} {...example} />
          ))}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: 26,
              padding: "16px 20px 20px",
              background: COLORS.turfTint,
            }}
          >
            <div
              style={{
                display: "flex",
                alignSelf: "flex-start",
                padding: "2px 14px 4px",
                background: COLORS.foreground,
                color: COLORS.background,
                fontSize: 24,
              }}
            >
              {REVIEW_LABEL}
            </div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 10, fontSize: 29, lineHeight: 1.4 }}>
              {REVIEW_LINES.map((line) => (
                <div key={line} style={{ display: "flex" }}>{line}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  )
}
