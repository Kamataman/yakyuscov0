import Link from "next/link"
import { GuideArticle, GuideSection, GuideTable } from "@/components/guide-article"
import { battingStatsGuide, buildGuideMetadata, eraGuide, guidePath, scorebookGuide } from "@/lib/guides"

export const metadata = buildGuideMetadata({
  ...scorebookGuide,
  path: guidePath(scorebookGuide),
  type: "article",
})

export default function ScorebookGuidePage() {
  return (
    <GuideArticle
      guide={scorebookGuide}
      lead="草野球のスコアは、最初から1球ごとに書く必要はありません。「イニングごとの得点」と「各打席の結果」の2つが残っていれば、試合の流れを振り返れて、打率などの成績も計算できます。"
    >
      <GuideSection title="最低限記録したい4つのこと">
        <p>記録係が専任でいないチームは、次の順に優先すると無理なく続けられます。</p>
        <GuideTable
          head={["記録すること", "わかること"]}
          rows={[
            ["イニングごとの得点", "試合結果と流れ"],
            ["打順と各打席の結果", "打率・出塁率・OPS"],
            ["打点・得点・盗塁", "得点への貢献"],
            ["投手ごとの投球回・失点・自責点", "防御率"],
          ]}
        />
        <p>球数やカウント、打球の細かい方向は、慣れてから足せば十分です。</p>
      </GuideSection>

      <GuideSection title="守備番号を覚える">
        <p>
          スコアブックでは、守備位置を1〜9の番号で書きます。背番号とは別のもので、どのチームでも共通です。
        </p>
        <GuideTable
          head={["番号", "守備位置"]}
          rows={[
            ["1", "投手"],
            ["2", "捕手"],
            ["3", "一塁手"],
            ["4", "二塁手"],
            ["5", "三塁手"],
            ["6", "遊撃手"],
            ["7", "左翼手"],
            ["8", "中堅手"],
            ["9", "右翼手"],
          ]}
        />
        <p>間違えやすいのは遊撃手です。三塁手が5、遊撃手が6と覚えておきましょう。</p>
      </GuideSection>

      <GuideSection title="打席結果の書き方">
        <p>
          アウトは「打球を処理した選手の番号」をつないで書きます。たとえばショートゴロで一塁アウトなら、遊撃手（6）から一塁手（3）への送球なので「6-3」です。
        </p>
        <GuideTable
          head={["結果", "書き方の例", "意味"]}
          rows={[
            ["ゴロアウト", "6-3", "遊撃手が捕って一塁へ送球"],
            ["フライアウト", "F8", "中堅手がフライを捕球"],
            ["三振", "K", "三振でアウト"],
            ["四球", "B", "フォアボールで出塁"],
            ["死球", "DB", "デッドボールで出塁"],
            ["失策", "E6", "遊撃手のエラー"],
            ["野手選択", "FC", "ほかの走者をアウトにしようとして打者が出塁"],
          ]}
        />
        <p>
          記号はスコアブックの方式によって異なります。チーム内で同じ書き方に揃っていれば問題ありません。迷ったら、お使いのスコアブックの記入例に合わせてください。
        </p>
      </GuideSection>

      <GuideSection title="1イニングの記録例">
        <GuideTable
          head={["打者", "プレー", "記録"]}
          rows={[
            ["1番", "ショートゴロ", "6-3（1アウト）"],
            ["2番", "フォアボール", "B"],
            ["3番", "レフトへの二塁打で走者が生還", "二塁打・打点1"],
            ["4番", "センターフライ", "F8（2アウト）"],
            ["5番", "空振り三振", "K（3アウト）"],
          ]}
        />
        <p>
          この回の得点は1点です。2番打者に得点1、3番打者に安打1・打点1が付き、二塁に残った3番打者は残塁になります。
        </p>
      </GuideSection>

      <GuideSection title="記録を続けるコツ">
        <ul className="list-disc space-y-2 pl-6">
          <li>攻撃中は、打席が遠い選手が交代で記録する</li>
          <li>ヒットかエラーか迷ったら、いったんメモして攻守交代のときに決める</li>
          <li>選手交代は、誰が何回から入ったかをその場で書く</li>
          <li>試合後に、合計得点とイニングごとの得点が合うか確認する</li>
        </ul>
        <p>
          記録が残ったら、
          <Link href={guidePath(battingStatsGuide)} className="font-bold text-turf underline">
            打率・OPSの計算方法
          </Link>
          や
          <Link href={guidePath(eraGuide)} className="font-bold text-turf underline">
            防御率の計算方法
          </Link>
          を使って個人成績にまとめてみましょう。
        </p>
      </GuideSection>
    </GuideArticle>
  )
}
