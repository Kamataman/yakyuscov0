import { GuideList } from "@/components/guide-article"
import { buildGuideMetadata, GUIDES } from "@/lib/guides"

const title = "野球スコア・成績ガイド"
const description =
  "草野球・少年野球のスコアの付け方、打率・OPS・防御率の計算方法を、計算例つきでわかりやすく解説します。"

export const metadata = buildGuideMetadata({ title, description, path: "/guide", type: "website" })

export default function GuideIndexPage() {
  return (
    <>
      <h1 className="text-3xl font-black text-foreground md:text-4xl">{title}</h1>
      <p className="mb-10 mt-4 leading-relaxed text-muted-foreground">{description}</p>
      <GuideList guides={GUIDES} />
    </>
  )
}
