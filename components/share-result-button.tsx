"use client"

import { useEffect, useRef, useState } from "react"
import { Check, Share2 } from "lucide-react"

interface ShareResultButtonProps {
  /** 閲覧用ページのパス。編集できる共有URL（/share/[token]）は渡さないこと */
  path: string
  /** URLに添える文面 */
  text: string
  label?: string
}

/**
 * 試合結果や年間表彰の閲覧用URLを共有するボタン。
 * 端末の共有メニューを開き、対応していない環境ではURLをコピーする。
 */
export function ShareResultButton({ path, text, label = "結果を共有" }: ShareResultButtonProps) {
  const [isCopied, setIsCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current)
    }
  }, [])

  const copyUrl = async (url: string) => {
    await navigator.clipboard.writeText(url)
    setIsCopied(true)
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current)
    resetTimerRef.current = setTimeout(() => setIsCopied(false), 2000)
  }

  const handleClick = async () => {
    setError(null)
    const url = `${window.location.origin}${path}`
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text, url })
      } else {
        await copyUrl(url)
      }
    } catch (e) {
      // 共有メニューを閉じただけの場合はエラーではない
      if (e instanceof DOMException && e.name === "AbortError") return
      console.error("共有に失敗しました:", e)
      setError("共有できませんでした。ブラウザのURLをコピーしてください。")
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={handleClick}
        className="flex items-center gap-1.5 border border-turf px-2.5 py-1 text-sm font-bold text-turf transition-colors hover:bg-turf hover:text-turf-foreground active:scale-[0.98]"
      >
        {isCopied ? <Check aria-hidden className="h-4 w-4" /> : <Share2 aria-hidden className="h-4 w-4" />}
        <span aria-live="polite">{isCopied ? "コピーしました" : label}</span>
      </button>
      {error && <p role="alert" className="text-sm text-stitch">{error}</p>}
    </div>
  )
}
