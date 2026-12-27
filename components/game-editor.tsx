"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Loader2, CheckCircle2, AlertCircle, Share2, Copy, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { BattingGrid } from "@/components/batting-grid"
import { BattingInputDialog } from "@/components/batting-input-dialog"
import { ScoreInput } from "@/components/score-input"
import { PlayerSelectDialog } from "@/components/player-select-dialog"
import { PitcherInput } from "@/components/pitcher-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { detectGameInconsistencies } from "@/lib/game-validation"
import type { BattingResult, CellPosition, LineupSlot, InningScore, Player, PitcherResult, HitResult, HitDirection, FieldPosition } from "@/lib/batting-types"

interface GameEditorProps {
  gameId: string
  teamId: string
  shareToken?: string  // 共有URLの場合のトークン
  isAdmin: boolean     // 管理者かどうか
  onBack?: () => void  // 戻るボタンのコールバック
  players?: Player[]   // 登録済み選手リスト（サーバーコンポーネントから渡す）
}

type SaveStatus = "idle" | "saving" | "saved" | "error"

const POLLING_INTERVAL_MS = 15_000
const LOAD_RETRY_INTERVAL_MS = 3_000
const SAVE_RETRY_INTERVAL_MS = 5_000
// サーバーエラーは内容が原因で直らないこともあるため、再送の回数を制限する（通信エラーは制限しない）
const MAX_SERVER_ERROR_ATTEMPTS = 5

interface SaveRequest {
  url: string
  method: "POST" | "DELETE"
  body?: Record<string, unknown>
}

class ApiError extends Error {
  constructor(readonly status: number) {
    super(`APIリクエストに失敗しました (status: ${status})`)
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function GameEditor({ gameId, teamId, shareToken, isAdmin, onBack, players: initialPlayers }: GameEditorProps) {
  const router = useRouter()
  const handleBack = onBack ?? (() => router.push(`/${teamId}/games/${gameId}`))
  const [isLoading, setIsLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle")
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  // 保存待ちの変更。タイマーは共用するため、後の変更で先の変更が失われないようここに溜める
  const pendingInfoRef = useRef<Record<string, string | boolean | number | null>>({})
  const pendingScoresRef = useRef<Map<number, InningScore>>(new Map())
  // 未送信・送信中の保存。イニング数の変更とスコアの保存が前後しないよう、先頭から1件ずつ送る。
  // 同じ箇所の変更は同じキーにし、最新の内容だけを残す
  const saveQueueRef = useRef<Map<string, SaveRequest>>(new Map())
  const isSavingRef = useRef(false)

  // 試合情報
  const [gameDate, setGameDate] = useState("")
  const [opponent, setOpponent] = useState("")
  const [location, setLocation] = useState("")
  const [memo, setMemo] = useState("")
  const [isFirstBatting, setIsFirstBatting] = useState(true)
  const [totalInnings, setTotalInnings] = useState(9)
  const [hasX, setHasX] = useState(false)
  const [xScore, setXScore] = useState<number | null>(null)

  // 打撃結果
  const [results, setResults] = useState<Record<string, BattingResult>>({})
  const [atBatSequences, setAtBatSequences] = useState<Record<number, number>>({})
  const [selectedCell, setSelectedCell] = useState<CellPosition | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  // イニングスコア
  const [inningScores, setInningScores] = useState<InningScore[]>(
    Array.from({ length: 9 }, () => ({ our: 0, opponent: 0 }))
  )

  // 打順
  const [lineupSlots, setLineupSlots] = useState<LineupSlot[]>(
    Array.from({ length: 9 }, (_, i) => ({
      order: i + 1,
      entries: [],
    }))
  )
  const [selectedLineupOrder, setSelectedLineupOrder] = useState<number | null>(null)
  const [playerDialogOpen, setPlayerDialogOpen] = useState(false)

  // 登録済み選手
  const [registeredPlayers, setRegisteredPlayers] = useState<Player[]>(initialPlayers ?? [])

  const handlePlayerAdded = (player: Player) => {
    setRegisteredPlayers((prev) => [...prev, player])
  }

  // 投手成績
  const [pitchers, setPitchers] = useState<PitcherResult[]>([])

  // 現在入力中のイニング（ハイライト用）
  const [activeInning, setActiveInning] = useState<number | null>(null)

  // 共有URL関連
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const [generatedShareToken, setGeneratedShareToken] = useState<string | null>(null)
  const [shareTokenExpiry, setShareTokenExpiry] = useState<string | null>(null)
  const [isGeneratingToken, setIsGeneratingToken] = useState(false)
  const [urlCopied, setUrlCopied] = useState(false)

  // ポーリング用 ref（stale closure 回避）
  const lastLocalEditTimeRef = useRef<number>(0)
  const saveStatusRef = useRef<SaveStatus>("idle")
  const dialogOpenRef = useRef(false)
  const playerDialogOpenRef = useRef(false)

  useEffect(() => { saveStatusRef.current = saveStatus }, [saveStatus])
  useEffect(() => { dialogOpenRef.current = dialogOpen }, [dialogOpen])
  useEffect(() => { playerDialogOpenRef.current = playerDialogOpen }, [playerDialogOpen])

  // 保存ステータスの自動リセット
  useEffect(() => {
    if (saveStatus === "saved" || saveStatus === "error") {
      const timer = setTimeout(() => {
        setSaveStatus("idle")
      }, 2000)
      return () => clearTimeout(timer)
    }
  }, [saveStatus])

  // APIリクエストの共通ヘルパー
  const apiRequest = useCallback(async ({ url, method, body }: SaveRequest) => {
    const requestBody = shareToken ? { ...body, shareToken } : body
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    })
    if (!response.ok) {
      throw new ApiError(response.status)
    }
  }, [shareToken])

  // 溜まっている保存を順番に送る。失敗したら成功するまで再送し、その間は「保存中」のままにする
  // （「保存中」の間はポーリングが止まるため、未保存の入力が画面から消えない）
  const processSaveQueue = useCallback(async () => {
    if (isSavingRef.current) return
    isSavingRef.current = true
    const queue = saveQueueRef.current
    let hasError = false
    let serverErrorCount = 0

    while (queue.size > 0) {
      const [key, request] = queue.entries().next().value!
      try {
        await apiRequest(request)
      } catch (error) {
        console.error("試合データの保存に失敗しました:", error)
        const isServerError = error instanceof ApiError && error.status >= 500
        if (isServerError) serverErrorCount++
        const canRetry = !(error instanceof ApiError) || (isServerError && serverErrorCount < MAX_SERVER_ERROR_ATTEMPTS)
        if (canRetry) {
          await wait(SAVE_RETRY_INTERVAL_MS)
          continue
        }
        hasError = true
      }
      serverErrorCount = 0
      // 送信中に同じ箇所が変更されていたら、新しい内容を残す
      if (queue.get(key) === request) queue.delete(key)
    }

    isSavingRef.current = false
    setSaveStatus(hasError ? "error" : "saved")
  }, [apiRequest])

  const enqueueSave = useCallback((key: string, request: SaveRequest) => {
    // 変更した順に送るため、同じキーがあっても末尾に入れ直す
    saveQueueRef.current.delete(key)
    saveQueueRef.current.set(key, request)
    setSaveStatus("saving")
    void processSaveQueue()
  }, [processSaveQueue])

  const enqueueResultDelete = (order: number, inning: number, atBatSequence: number) => {
    enqueueSave(`batting-${order}-${inning}-${atBatSequence}`, {
      url: `/api/games/${gameId}/batting-result?battingOrder=${order}&inning=${inning}&atBatSequence=${atBatSequence}${shareToken ? `&shareToken=${shareToken}` : ""}`,
      method: "DELETE",
    })
  }

  // APIレスポンスを state に適用する（初回ロード・ポーリング共用）
  const applyGameData = useCallback((gameData: {
    game?: { date: string; opponent: string; location: string; memo: string; is_first_batting: boolean; total_innings: number }
    inningScores?: { inning: number; our_score: number; opponent_score: number }[]
    lineupEntries?: { batting_order: number; player_id: string; player_name: string; positions?: string[]; is_substitute: boolean; entered_inning?: number; is_helper: boolean }[]
    battingResults?: { batting_order: number; inning: number; at_bat_sequence?: number; hit_result: string; direction: string; rbi_count: number; scored?: boolean; runner_first: boolean; runner_second: boolean; runner_third: boolean; stolen_second: boolean; stolen_third: boolean; stolen_home: boolean }[]
    pitcherResults?: { player_id?: string; player_name: string; innings_outs: number; is_mid_inning_exit: boolean; hits: number; runs: number; earned_runs: number; strikeouts: number; walks: number; hit_by_pitch: number; home_runs: number; batters_faced?: number; pitch_count?: number; pitcher_award?: string | null; is_helper?: boolean; inningStats?: { inning: number; runs: number; hits: number; strikeouts: number; earnedRuns: number; walks: number; hitByPitch: number; homeRuns: number; battersFaced: number }[] }[]
  }) => {
    if (gameData.game) {
      setGameDate(gameData.game.date || "")
      setOpponent(gameData.game.opponent || "")
      setLocation(gameData.game.location || "")
      setMemo(gameData.game.memo || "")
      setIsFirstBatting(gameData.game.is_first_batting ?? true)
      setTotalInnings(gameData.game.total_innings ?? 9)
    }

    if (gameData.inningScores) {
      const numInnings = gameData.game?.total_innings ?? 9
      const scores: InningScore[] = Array.from({ length: numInnings }, () => ({ our: 0, opponent: 0 }))
      for (const score of gameData.inningScores) {
        if (score.inning >= 1 && score.inning <= scores.length) {
          scores[score.inning - 1] = {
            our: score.our_score,
            opponent: score.opponent_score,
          }
        }
      }
      setInningScores(scores)
    }

    if (gameData.lineupEntries) {
      const slots = new Map<number, LineupSlot>()
      for (const entry of gameData.lineupEntries) {
        if (!slots.has(entry.batting_order)) {
          slots.set(entry.batting_order, {
            order: entry.batting_order,
            entries: [],
          })
        }
        slots.get(entry.batting_order)!.entries.push({
          playerId: entry.player_id || "",
          playerName: entry.player_name,
          positions: (entry.positions ?? []) as FieldPosition[],
          isSubstitute: entry.is_substitute,
          enteredInning: entry.entered_inning,
          isHelper: entry.is_helper,
        })
      }

      const maxOrder = Math.max(9, ...gameData.lineupEntries.map((e) => e.batting_order))
      const newSlots: LineupSlot[] = Array.from({ length: maxOrder }, (_, i) =>
        slots.get(i + 1) || { order: i + 1, entries: [] }
      )
      setLineupSlots(newSlots)
    }

    if (gameData.battingResults) {
      const newResults: Record<string, BattingResult> = {}
      const newAtBatSeqs: Record<number, number> = {}
      for (const result of gameData.battingResults) {
        const seq = result.at_bat_sequence ?? 1
        const key = `${result.batting_order}-${result.inning}-${seq}`
        newResults[key] = {
          hitResult: result.hit_result as HitResult,
          direction: result.direction as HitDirection | undefined,
          rbiCount: result.rbi_count,
          scored: result.scored || false,
          runners: {
            first: result.runner_first,
            second: result.runner_second,
            third: result.runner_third,
          },
          stolenBases: {
            second: result.stolen_second,
            third: result.stolen_third,
            home: result.stolen_home,
          },
        }
        if (!newAtBatSeqs[result.inning] || newAtBatSeqs[result.inning] < seq) {
          newAtBatSeqs[result.inning] = seq
        }
      }
      setResults(newResults)
      setAtBatSequences(newAtBatSeqs)
    }

    if (gameData.pitcherResults) {
      setPitchers(gameData.pitcherResults.map((p) => ({
        playerId: p.player_id || "",
        playerName: p.player_name,
        outsPitched: p.innings_outs,
        isMidInningExit: p.is_mid_inning_exit,
        hits: p.hits,
        runs: p.runs,
        earnedRuns: p.earned_runs,
        strikeouts: p.strikeouts,
        walks: p.walks,
        hitByPitch: p.hit_by_pitch,
        homeRuns: p.home_runs,
        battersFaced: p.batters_faced || 0,
        pitchCount: p.pitch_count,
        award: p.pitcher_award ?? null,
        isHelper: p.is_helper || false,
        inningStats: p.inningStats ?? [],
      })))
    }
  }, [])

  // データを読み込み
  useEffect(() => {
    let cancelled = false

    // 読み込めないまま編集画面を出すと、空の内容で上書きされるおそれがあるため、成功するまで再試行する
    const load = async () => {
      while (!cancelled) {
        try {
          const res = await fetch(`/api/games/${gameId}`)
          if (!res.ok) throw new ApiError(res.status)
          const gameData = await res.json()
          if (cancelled) return
          applyGameData(gameData)
          setHasX(gameData.game.last_inning_x ?? false)
          setXScore(gameData.game.last_inning_x_score ?? null)
          setIsLoading(false)
          return
        } catch (error) {
          console.error("試合データの読み込みに失敗しました:", error)
          await wait(LOAD_RETRY_INTERVAL_MS)
        }
      }
    }
    void load()

    return () => { cancelled = true }
  }, [gameId, applyGameData])

  // 定期的に最新データを取得して反映（複数人同時編集対応）
  useEffect(() => {
    if (isLoading) return

    const isEditing = () =>
      Date.now() - lastLocalEditTimeRef.current < 5000 ||
      dialogOpenRef.current ||
      playerDialogOpenRef.current ||
      saveStatusRef.current === "saving"

    const id = setInterval(async () => {
      if (isEditing()) return

      try {
        const res = await fetch(`/api/games/${gameId}`)
        if (!res.ok) return
        const gameData = await res.json()
        // 取得中に編集が始まっていたら、古い内容で上書きしない
        if (isEditing()) return
        applyGameData(gameData)
      } catch {
        // ポーリング失敗はサイレントに無視
      }
    }, POLLING_INTERVAL_MS)

    return () => clearInterval(id)
  }, [isLoading, gameId, applyGameData])

  // 打撃結果を都度保存
  const handleResultSave = (result: BattingResult) => {
    if (!selectedCell) return

    const key = `${selectedCell.battingOrder}-${selectedCell.inning}-${selectedCell.atBatSequence}`
    setResults((prev) => ({
      ...prev,
      [key]: result,
    }))
    setDialogOpen(false)

    enqueueSave(`batting-${key}`, {
      url: `/api/games/${gameId}/batting-result`,
      method: "POST",
      body: {
        battingOrder: selectedCell.battingOrder,
        inning: selectedCell.inning,
        atBatSequence: selectedCell.atBatSequence,
        result,
      },
    })
  }

  // 打撃結果を削除
  const handleResultDelete = () => {
    if (!selectedCell) return

    const key = `${selectedCell.battingOrder}-${selectedCell.inning}-${selectedCell.atBatSequence}`
    setResults((prev) => {
      const newResults = { ...prev }
      delete newResults[key]
      return newResults
    })
    setDialogOpen(false)

    enqueueResultDelete(selectedCell.battingOrder, selectedCell.inning, selectedCell.atBatSequence)
  }

  // 溜まっている変更をまとめて保存
  const flushPendingChanges = useCallback(() => {
    const info = pendingInfoRef.current
    const scores = pendingScoresRef.current
    pendingInfoRef.current = {}
    pendingScoresRef.current = new Map()

    // イニング数を減らすと超過分のスコアが削除されるため、試合情報を先に保存する
    if (Object.keys(info).length > 0) {
      enqueueSave("info", {
        url: `/api/games/${gameId}/info`,
        method: "POST",
        // 未保存の試合情報が残っていれば、その項目も合わせて送る
        body: { ...saveQueueRef.current.get("info")?.body, ...info },
      })
    }
    for (const [inning, score] of scores) {
      enqueueSave(`score-${inning}`, {
        url: `/api/games/${gameId}/inning-score`,
        method: "POST",
        body: { inning, ourScore: score.our, opponentScore: score.opponent },
      })
    }
  }, [enqueueSave, gameId])

  // 最後の変更から0.5秒後に保存する
  const scheduleSave = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
    }
    saveTimeoutRef.current = setTimeout(flushPendingChanges, 500)
  }, [flushPendingChanges])

  // イニングスコアを都度保存
  const handleScoresChange = useCallback((newScores: InningScore[]) => {
    setInningScores(newScores)
    lastLocalEditTimeRef.current = Date.now()
    // 他の人が入力した回を上書きしないよう、変更した回だけを保存する
    newScores.forEach((score, index) => {
      const current = inningScores[index]
      if (score.our !== current?.our || score.opponent !== current?.opponent) {
        pendingScoresRef.current.set(index + 1, score)
      }
    })
    scheduleSave()
  }, [inningScores, scheduleSave])

  // 打順を都度保存
  const handleLineupSave = (entries: LineupSlot["entries"]) => {
    if (selectedLineupOrder === null) return
    
    setLineupSlots((prev) => {
      const newSlots = [...prev]
      const index = newSlots.findIndex((s) => s.order === selectedLineupOrder)
      if (index !== -1) {
        newSlots[index] = { ...newSlots[index], entries }
      }
      return newSlots
    })
    setPlayerDialogOpen(false)

    enqueueSave(`lineup-${selectedLineupOrder}`, {
      url: `/api/games/${gameId}/lineup`,
      method: "POST",
      body: { battingOrder: selectedLineupOrder, entries },
    })
  }

  // 投手成績を都度保存
  const handlePitchersChange = (newPitchers: PitcherResult[]) => {
    setPitchers(newPitchers)

    enqueueSave("pitchers", {
      url: `/api/games/${gameId}/pitchers`,
      method: "POST",
      body: { pitchers: newPitchers },
    })
  }

  // 試合情報を都度保存
  const handleGameInfoChange = useCallback((field: "date" | "opponent" | "location" | "memo" | "isFirstBatting" | "totalInnings", value: string | boolean | number) => {
    lastLocalEditTimeRef.current = Date.now()
    if (field === "date") {
      setGameDate(value as string)
    } else if (field === "opponent") {
      setOpponent(value as string)
    } else if (field === "location") {
      setLocation(value as string)
    } else if (field === "memo") {
      setMemo(value as string)
    } else if (field === "isFirstBatting") {
      setIsFirstBatting(value as boolean)
    } else if (field === "totalInnings") {
      setTotalInnings(value as number)
    }

    pendingInfoRef.current[field] = value
    // イニング数を減らしたとき、対象外になった回のスコアを保存し直して復活させない
    if (field === "totalInnings") {
      for (const inning of pendingScoresRef.current.keys()) {
        if (inning > (value as number)) pendingScoresRef.current.delete(inning)
      }
    }
    scheduleSave()
  }, [scheduleSave])

  // ✕ゲーム設定を都度保存
  const handleXChange = useCallback((newHasX: boolean, newXScore: number | null) => {
    setHasX(newHasX)
    setXScore(newXScore)

    pendingInfoRef.current.lastInningX = newHasX
    pendingInfoRef.current.lastInningXScore = newHasX ? newXScore : null
    scheduleSave()
  }, [scheduleSave])

  const handleCellClick = (position: CellPosition) => {
    setActiveInning(position.inning)
    setSelectedCell(position)
    setDialogOpen(true)
  }

  const handlePlayerClick = (order: number) => {
    setSelectedLineupOrder(order)
    setPlayerDialogOpen(true)
  }

  const handleAddBattingOrder = () => {
    const newOrder = lineupSlots.length + 1
    setLineupSlots((prev) => [...prev, { order: newOrder, entries: [] }])
  }

  const handleAddAtBat = (inning: number) => {
    setAtBatSequences((prev) => ({
      ...prev,
      [inning]: (prev[inning] ?? 1) + 1,
    }))
  }

  const handleRemoveAtBat = (inning: number) => {
    const seq = atBatSequences[inning] ?? 1
    if (seq <= 1) return

    // 削除対象の打席結果キーを収集
    const keysToDelete: { order: number; key: string }[] = []
    for (let order = 1; order <= lineupSlots.length; order++) {
      const key = `${order}-${inning}-${seq}`
      if (results[key]) keysToDelete.push({ order, key })
    }

    // ローカル state から削除
    setResults((prev) => {
      const next = { ...prev }
      for (const { key } of keysToDelete) delete next[key]
      return next
    })
    setAtBatSequences((prev) => {
      const next = { ...prev }
      if (seq <= 2) delete next[inning]
      else next[inning] = seq - 1
      return next
    })

    // DB から削除
    for (const { order } of keysToDelete) enqueueResultDelete(order, inning, seq)
  }

  // 共有URLを生成
  const handleGenerateShareUrl = async (): Promise<string | null> => {
    setIsGeneratingToken(true)
    try {
      const response = await fetch(`/api/games/${gameId}/share-token`, {
        method: "POST",
      })
      const data = await response.json()
      if (data.token) {
        setGeneratedShareToken(data.token)
        setShareTokenExpiry(data.expiresAt)
        return data.token
      }
    } catch (err) {
      console.error("Failed to generate share URL:", err)
    } finally {
      setIsGeneratingToken(false)
    }
    return null
  }

  const getShareUrl = () => {
    if (typeof window === "undefined") return ""
    return `${window.location.origin}/share/${generatedShareToken}`
  }

  // リンクだけだと何のURLか伝わらないため、LINEには説明文を添える
  const getLineShareHref = () => {
    const [, month, day] = gameDate.split("-").map(Number)
    const gameLabel = [month && day ? `${month}/${day}` : "", opponent ? `vs ${opponent}` : ""].filter(Boolean).join(" ")
    const text = `${gameLabel ? `【${gameLabel}】` : ""}試合結果をみんなで入力しよう！リンクを開くだけで参加できます。`
    const url = getShareUrl()
    // スマホの lineit/share は text を無視してURLだけを送ることがあるため、LINEアプリを直接開く。
    // R/share はPC版LINEに対応していないため、PCでは lineit/share を使う。
    if (/iPhone|iPad|Android/i.test(navigator.userAgent)) {
      return `https://line.me/R/share?text=${encodeURIComponent(`${text}\n${url}`)}`
    }
    return `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
  }

  const copyUrlToClipboard = async (token: string) => {
    if (typeof window === "undefined") return
    const url = `${window.location.origin}/share/${token}`
    await navigator.clipboard.writeText(url)
    setUrlCopied(true)
    setTimeout(() => setUrlCopied(false), 2000)
  }

  const handleCopyShareUrl = async () => {
    if (!generatedShareToken) return
    await copyUrlToClipboard(generatedShareToken)
  }

  const handleShareButtonClick = async () => {
    setShareDialogOpen(true)
    const token = generatedShareToken ?? (await handleGenerateShareUrl())
    if (token) await copyUrlToClipboard(token)
  }

  const currentResult = selectedCell
    ? results[`${selectedCell.battingOrder}-${selectedCell.inning}-${selectedCell.atBatSequence}`]
    : undefined

  const currentLineupSlot = selectedLineupOrder !== null
    ? lineupSlots.find((s) => s.order === selectedLineupOrder)
    : undefined

  // 入力チェック（スコアと打撃・投手成績の突き合わせ）。管理者の編集画面のみで表示する
  const inconsistencies = !isAdmin ? [] : detectGameInconsistencies(
    {
      total_innings: totalInnings,
      is_first_batting: isFirstBatting,
      last_inning_x: hasX,
      last_inning_x_score: xScore,
    },
    inningScores.map((score, index) => ({
      inning: index + 1,
      our_score: score.our,
      opponent_score: score.opponent,
    })),
    Object.entries(results).map(([key, result]) => ({
      inning: Number(key.split("-")[1]),
      rbiCount: result.rbiCount,
      scored: result.scored,
    })),
    pitchers
  )

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-turf" />
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
        {/* ページタイトルとステータス */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {!shareToken && (
              <button
                onClick={handleBack}
                className="border border-border px-3 py-2 text-sm font-medium text-foreground/70 hover:bg-muted"
              >
                戻る
              </button>
            )}
            <h1 className="text-lg font-bold text-foreground">
              {shareToken ? "試合結果入力" : "試合結果編集"}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {/* 共有ボタン（管理者のみ） */}
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleShareButtonClick}
                className="gap-2 border-turf text-turf hover:bg-turf/10"
              >
                <Share2 className="h-4 w-4" />
                みんなで入力
              </Button>
            )}
          </div>
        </div>

        {/* 共有URLの場合の注意書き */}
        {shareToken && (
          <div className="bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
            共有URLからの入力です。入力内容は自動的に保存されます。
          </div>
        )}

        {/* 試合情報 */}
        <div className="border border-border p-4">
          <h2 className="mb-3 text-sm font-bold text-foreground">試合情報</h2>
          <div className="flex flex-wrap gap-4">
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground">日付</label>
              <input
                type="date"
                value={gameDate}
                onChange={(e) => handleGameInfoChange("date", e.target.value)}
                className="border border-input px-3 py-2 text-sm focus:border-turf focus:outline-none focus:ring-1 focus:ring-turf"
              />
            </div>
            <div className="flex flex-1 items-center gap-2">
              <label className="text-sm text-muted-foreground">対戦相手</label>
              <input
                type="text"
                value={opponent}
                onChange={(e) => handleGameInfoChange("opponent", e.target.value)}
                placeholder="チーム名を入力"
                className="flex-1 border border-input px-3 py-2 text-sm focus:border-turf focus:outline-none focus:ring-1 focus:ring-turf"
              />
            </div>
            <div className="flex flex-1 items-center gap-2">
              <label className="text-sm text-muted-foreground whitespace-nowrap">球場</label>
              <input
                type="text"
                value={location}
                onChange={(e) => handleGameInfoChange("location", e.target.value)}
                placeholder="球場名を入力"
                className="flex-1 border border-input px-3 py-2 text-sm focus:border-turf focus:outline-none focus:ring-1 focus:ring-turf"
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="mb-1 block text-sm text-muted-foreground">メモ</label>
            <textarea
              value={memo}
              onChange={(e) => handleGameInfoChange("memo", e.target.value)}
              placeholder="試合のメモを入力"
              rows={3}
              className="w-full border border-input px-3 py-2 text-sm focus:border-turf focus:outline-none focus:ring-1 focus:ring-turf resize-none"
            />
          </div>
        </div>
        
        {/* 入力チェック（不整合があるときのみ表示。保存はブロックしない） */}
        {inconsistencies.length > 0 && (
          <div className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {inconsistencies.map((inconsistency) => (
                <div
                  key={`${inconsistency.kind}-${inconsistency.inning ?? "total"}`}
                  className="flex items-center gap-2 border border-stitch bg-stitch-tint px-3 py-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-stitch" />
                  <span className="text-sm text-foreground">{inconsistency.message}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              入力途中や助っ人の記録漏れでも表示されます。保存はできます。
            </p>
          </div>
        )}

        <ScoreInput
          inningScores={inningScores}
          onScoresChange={handleScoresChange}
          isFirstBatting={isFirstBatting}
          onFirstBattingChange={(value) => handleGameInfoChange("isFirstBatting", value)}
          totalInnings={totalInnings}
          hasX={hasX}
          xScore={xScore}
          onXChange={handleXChange}
          activeInning={activeInning}
          onInningFocus={setActiveInning}
          onTotalInningsChange={(value) => {
            handleGameInfoChange("totalInnings", value)
            // イニングスコア配列も調整
            if (value > inningScores.length) {
              const newScores = [...inningScores]
              while (newScores.length < value) {
                newScores.push({ our: 0, opponent: 0 })
              }
              handleScoresChange(newScores)
            } else if (value < inningScores.length) {
              // イニング数を減らす場合はスコア配列を縮小
              setInningScores(inningScores.slice(0, value))
            }
          }}
        />

        <BattingGrid
          results={results}
          onCellClick={handleCellClick}
          lineupSlots={lineupSlots}
          onPlayerClick={handlePlayerClick}
          onAddBattingOrder={handleAddBattingOrder}
          totalInnings={totalInnings}
          atBatSequences={atBatSequences}
          onAddAtBat={handleAddAtBat}
          onRemoveAtBat={handleRemoveAtBat}
          activeInning={activeInning}
        />

        <PitcherInput
          pitchers={pitchers}
          onPitchersChange={handlePitchersChange}
          registeredPlayers={registeredPlayers}
          totalInnings={totalInnings}
          activeInning={activeInning}
          onInningFocus={setActiveInning}
          teamId={teamId}
          onPlayerAdded={handlePlayerAdded}
          isAdmin={isAdmin}
          shareToken={shareToken}
        />

      </div>

      <BattingInputDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        position={selectedCell}
        existingResult={currentResult}
        onSave={handleResultSave}
        onDelete={handleResultDelete}
      />

      <PlayerSelectDialog
        open={playerDialogOpen}
        onOpenChange={setPlayerDialogOpen}
        order={selectedLineupOrder || 1}
        currentEntries={currentLineupSlot?.entries || []}
        onSave={handleLineupSave}
        registeredPlayers={registeredPlayers}
        teamId={teamId}
        onPlayerAdded={handlePlayerAdded}
        isAdmin={isAdmin}
        shareToken={shareToken}
      />

      {/* 共有URLダイアログ */}
      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Share2 className="h-5 w-5" />
              みんなで入力
            </DialogTitle>
            <DialogDescription>
              このURLを共有すると、複数人で一緒に試合結果を入力できます。URLは24時間有効です。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {isGeneratingToken ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-turf" />
              </div>
            ) : generatedShareToken ? (
              <>
                <div className="space-y-1.5">
                  <div className="text-xs text-muted-foreground">共有URL</div>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={getShareUrl()}
                      className="font-mono text-xs"
                      onClick={(e) => (e.target as HTMLInputElement).select()}
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleCopyShareUrl}
                      className={urlCopied ? "shrink-0 text-turf border-turf" : "shrink-0"}
                    >
                      {urlCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                {shareTokenExpiry && (
                  <div className="text-xs text-muted-foreground">
                    有効期限: {new Date(shareTokenExpiry).toLocaleString("ja-JP")}
                  </div>
                )}

                <Button
                  variant="outline"
                  className="w-full gap-2 border-[#06C755] text-[#06C755] hover:bg-[#06C755]/10"
                  asChild
                >
                  <a
                    href={getLineShareHref()}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    LINEで共有
                  </a>
                </Button>

                <div className="text-xs text-muted-foreground bg-amber-50 border border-amber-200 p-3">
                  このURLを知っている人は誰でも試合結果を入力できます。LINE等で共有する際はご注意ください。
                </div>
              </>
            ) : (
              <div className="text-center py-4 text-muted-foreground">
                URLの生成に失敗しました
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* トースト風の保存ステータス */}
      {saveStatus !== "idle" && (
        <div className="fixed bottom-4 right-4 z-50 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className={cn(
            "flex items-center gap-2 px-4 py-2 shadow-lg text-sm font-medium",
            saveStatus === "saving" && "bg-foreground text-background",
            saveStatus === "saved" && "bg-turf text-turf-foreground",
            saveStatus === "error" && "bg-stitch text-stitch-foreground",
          )}>
            {saveStatus === "saving" && <Loader2 className="h-4 w-4 animate-spin" />}
            {saveStatus === "saved" && <CheckCircle2 className="h-4 w-4" />}
            {saveStatus === "error" && <AlertCircle className="h-4 w-4" />}
            <span>
              {saveStatus === "saving" && "保存中..."}
              {saveStatus === "saved" && "保存しました"}
              {saveStatus === "error" && "保存に失敗しました"}
            </span>
          </div>
        </div>
      )}
    </main>
  )
}
