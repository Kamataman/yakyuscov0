export interface OgFont {
  name: string
  data: ArrayBuffer
  weight: 700 | 900
  style: "normal"
}

interface OgFontRequest {
  name: string
  weight: 700 | 900
  /** Characters to include. Japanese fonts are too large to load without subsetting. */
  text: string
}

async function loadGoogleFont({ name, weight, text }: OgFontRequest): Promise<OgFont> {
  const characters = [...new Set(text)].join("")
  const query = new URLSearchParams({ family: `${name}:wght@${weight}`, text: characters })
  const cssResponse = await fetch(`https://fonts.googleapis.com/css2?${query}`)
  if (!cssResponse.ok) {
    throw new Error(`${name} のCSS取得に失敗しました (HTTP ${cssResponse.status})`)
  }

  const css = await cssResponse.text()
  // ImageResponse cannot read woff2, so only accept the formats it supports
  const fontUrl = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1]
  if (!fontUrl) throw new Error(`${name} のフォントURLがCSSに見つかりません`)

  const fontResponse = await fetch(fontUrl)
  if (!fontResponse.ok) {
    throw new Error(`${name} の取得に失敗しました (HTTP ${fontResponse.status})`)
  }
  return { name, data: await fontResponse.arrayBuffer(), weight, style: "normal" }
}

/**
 * Load fonts for ImageResponse. Fonts that fail to load are skipped so that the image
 * is still rendered with the default font.
 */
export async function loadOgFonts(requests: OgFontRequest[]): Promise<OgFont[]> {
  const results = await Promise.allSettled(requests.map(loadGoogleFont))
  return results.flatMap((result) => {
    if (result.status === "fulfilled") return [result.value]
    console.error("OG画像用フォントの読み込みに失敗しました:", result.reason)
    return []
  })
}
