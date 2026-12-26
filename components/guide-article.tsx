import type { ReactNode } from "react"
import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { APP_NAME, SITE_URL } from "@/lib/constants"
import { GUIDES, guidePath, type Guide } from "@/lib/guides"

/** ガイド記事の共通レイアウト。見出し・本文・関連記事・登録導線をまとめて描画する。 */
export function GuideArticle({
  guide,
  lead,
  children,
}: {
  guide: Guide
  lead: string
  children: ReactNode
}) {
  const url = `${SITE_URL}${guidePath(guide)}`
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.description,
    dateModified: guide.updatedAt,
    inLanguage: "ja",
    mainEntityOfPage: url,
    author: { "@type": "Organization", name: APP_NAME, url: `${SITE_URL}/` },
  }

  return (
    <article>
      <nav aria-label="パンくずリスト" className="mb-6 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground">トップ</Link>
        <span aria-hidden className="mx-2">/</span>
        <Link href="/guide" className="hover:text-foreground">野球スコア・成績ガイド</Link>
      </nav>

      <h1 className="text-3xl font-black leading-tight text-foreground md:text-4xl">{guide.title}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        最終更新: <time dateTime={guide.updatedAt}>{guide.updatedAt.replaceAll("-", "/")}</time>
      </p>
      <p className="mt-6 border-l-4 border-turf pl-4 leading-relaxed text-foreground">{lead}</p>

      {children}

      <section className="diagonal-cut-lg mt-16 bg-turf p-8 text-center">
        <h2 className="text-2xl font-bold text-turf-foreground">計算はアプリに任せる</h2>
        <p className="mt-3 text-turf-foreground/80">
          {APP_NAME}は、打席結果と投手成績を入力するだけで、打率・OPS・防御率を自動で集計する無料のWebアプリです。
        </p>
        <div className="mt-6 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link
            href="/register"
            className="bg-background px-6 py-3 font-bold text-turf transition-opacity hover:opacity-90"
          >
            無料でチーム登録
          </Link>
          <Link
            href="/demo"
            className="border border-turf-foreground px-6 py-3 font-bold text-turf-foreground transition-opacity hover:opacity-90"
          >
            デモチームを見る
          </Link>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="mb-4 text-xl font-bold text-foreground">あわせて読みたい</h2>
        <GuideList guides={GUIDES.filter((other) => other.slug !== guide.slug)} />
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </article>
  )
}

export function GuideList({ guides }: { guides: Guide[] }) {
  return (
    <ul className="border-t border-border">
      {guides.map((guide) => (
        <li key={guide.slug} className="border-b border-border">
          <Link href={guidePath(guide)} className="group flex items-center gap-4 py-5">
            <span className="flex-1">
              <span className="block font-bold text-foreground group-hover:text-turf">{guide.title}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{guide.description}</span>
            </span>
            <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-turf" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function GuideSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12 space-y-4 leading-relaxed text-foreground">
      <h2 className="border-b-2 border-foreground pb-2 text-2xl font-bold">{title}</h2>
      {children}
    </section>
  )
}

/** 計算式と計算例の強調表示。 */
export function Formula({ children }: { children: ReactNode }) {
  return <p className="bg-turf-tint px-4 py-3 font-bold text-foreground">{children}</p>
}

export function GuideTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-foreground text-left">
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-3 py-2 font-bold">{cell}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b border-border">
              {row.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row" className="px-3 py-2 text-left font-bold">{cell}</th>
                ) : (
                  <td key={index} className="px-3 py-2">{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
