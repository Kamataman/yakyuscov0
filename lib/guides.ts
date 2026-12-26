import type { Metadata } from "next"
import { APP_NAME } from "@/lib/constants"

export interface Guide {
  slug: string
  title: string
  description: string
  /** 内容を最後に更新した日（YYYY-MM-DD）。sitemapの lastModified にも使う。 */
  updatedAt: string
}

export const scorebookGuide: Guide = {
  slug: "scorebook",
  title: "草野球のスコアの付け方｜初心者が最低限記録すること",
  description:
    "草野球のスコアの付け方を初心者向けに解説。守備番号、よく使う記号、打席結果の書き方と、少人数でも続けられる最低限の記録項目をまとめました。",
  updatedAt: "2026-12-26",
}

export const battingStatsGuide: Guide = {
  slug: "batting-stats",
  title: "打率・出塁率・長打率・OPSの計算方法｜打席と打数の違い",
  description:
    "打率・出塁率・長打率・OPSの計算式を、同じ選手の成績を使った計算例つきで解説。間違えやすい打席と打数の違いや、犠打・犠飛・失策の扱いも表で確認できます。",
  updatedAt: "2026-12-26",
}

export const eraGuide: Guide = {
  slug: "era",
  title: "防御率の計算方法｜7回制・9回制の違いと1/3回の扱い",
  description:
    "防御率の計算式を計算例つきで解説。7回制と9回制での違い、5回2/3のような端数の扱い、複数試合の通算、自責点と失点の違いまで草野球・少年野球向けにまとめました。",
  updatedAt: "2026-12-26",
}

export const GUIDES: Guide[] = [scorebookGuide, battingStatsGuide, eraGuide]

export function guidePath(guide: Guide): string {
  return `/guide/${guide.slug}`
}

/**
 * ガイド系ページ共通のメタデータ。
 * openGraph / twitter は指定しないとルートレイアウトのLP用の内容がそのまま使われるため、
 * ページごとに上書きする。
 */
export function buildGuideMetadata(page: {
  title: string
  description: string
  path: string
  type: "article" | "website"
}): Metadata {
  const { title, description, path, type } = page
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      locale: "ja_JP",
      url: path,
      siteName: APP_NAME,
      title,
      description,
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: APP_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/opengraph-image"],
    },
  }
}
