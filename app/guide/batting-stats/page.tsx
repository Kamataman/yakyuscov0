import { Formula, GuideArticle, GuideSection, GuideTable } from "@/components/guide-article"
import { battingStatsGuide, buildGuideMetadata, guidePath } from "@/lib/guides"

export const metadata = buildGuideMetadata({
  ...battingStatsGuide,
  path: guidePath(battingStatsGuide),
  type: "article",
})

export default function BattingStatsGuidePage() {
  return (
    <GuideArticle
      guide={battingStatsGuide}
      lead="打率は「安打÷打数」、出塁率は四死球も含めて塁に出た割合、OPSは「出塁率＋長打率」です。計算を間違える原因の多くは、打席と打数の取り違えにあります。"
    >
      <GuideSection title="打席と打数の違い">
        <p>
          打席は、打者が打撃を終えた回数すべてです。打数は、そこから四球・死球・犠打・犠飛・妨害による出塁を除いた回数です。
        </p>
        <GuideTable
          head={["結果", "打数", "安打"]}
          rows={[
            ["単打・二塁打・三塁打・本塁打", "数える", "数える"],
            ["ゴロ・フライ・三振・併殺打", "数える", "数えない"],
            ["失策・野手選択での出塁", "数える", "数えない"],
            ["振り逃げ", "数える", "数えない"],
            ["四球・死球", "数えない", "数えない"],
            ["犠打（送りバント）・犠飛", "数えない", "数えない"],
            ["打撃妨害・走塁妨害での出塁", "数えない", "数えない"],
          ]}
        />
        <p>エラーで出塁しても安打にはならず、打数だけが増えるため、打率は下がります。</p>
      </GuideSection>

      <GuideSection title="計算例に使う成績">
        <p>以下の計算は、すべて次の選手の成績を使います。</p>
        <GuideTable
          head={["項目", "数"]}
          rows={[
            ["打席", "20"],
            ["打数", "16"],
            ["安打", "6（単打4・二塁打1・本塁打1）"],
            ["四球", "2"],
            ["死球", "1"],
            ["犠飛", "1"],
          ]}
        />
      </GuideSection>

      <GuideSection title="打率の計算方法">
        <Formula>打率 = 安打 ÷ 打数</Formula>
        <p>6 ÷ 16 = 0.375 なので、打率は .375（3割7分5厘）です。</p>
      </GuideSection>

      <GuideSection title="出塁率の計算方法">
        <Formula>出塁率 = （安打 + 四球 + 死球） ÷ （打数 + 四球 + 死球 + 犠飛）</Formula>
        <p>（6 + 2 + 1） ÷ （16 + 2 + 1 + 1） = 9 ÷ 20 = 0.450 なので、出塁率は .450 です。</p>
        <p>
          分母に犠飛は入りますが、犠打（送りバント）は入りません。また、失策で塁に出ても出塁率の分子には数えません。
        </p>
      </GuideSection>

      <GuideSection title="長打率の計算方法">
        <Formula>長打率 = 塁打 ÷ 打数</Formula>
        <p>
          塁打は、単打を1、二塁打を2、三塁打を3、本塁打を4として合計した数です。この選手は 4×1 + 1×2 + 1×4 = 10 塁打なので、10 ÷ 16 = 0.625 になります。
        </p>
        <p>名前から誤解されやすいのですが、長打率は「長打を打つ確率」ではなく、1打数あたりに得た塁の数です。</p>
      </GuideSection>

      <GuideSection title="OPSの計算方法">
        <Formula>OPS = 出塁率 + 長打率</Formula>
        <p>0.450 + 0.625 = 1.075 なので、OPSは 1.075 です。</p>
        <p>
          OPSは、塁に出る力と長打力を1つの数字で比べられる指標です。打率だけでは見えない、四球をよく選ぶ選手や長打の多い選手の貢献もわかります。
        </p>
        <p>
          プロ野球でよく言われる目安をそのまま草野球に当てはめることはできません。相手や試合のレベルで数字が大きく変わるため、同じチーム内や、自分の過去の成績と比べるのがおすすめです。
        </p>
      </GuideSection>

      <GuideSection title="シーズン通算で計算するときの注意">
        <p>
          通算打率は、試合ごとの打率を平均するのではなく、安打と打数をそれぞれ合計してから割ります。
        </p>
        <p>
          たとえば1試合目が1打数1安打、2試合目が4打数1安打なら、通算は 2 ÷ 5 = .400 です。1.000 と .250 を平均した .625 は正しい打率ではありません。
        </p>
      </GuideSection>
    </GuideArticle>
  )
}
