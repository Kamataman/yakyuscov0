"use client"

import { useEffect } from "react"
import Link from "next/link"
import { AlertCircle } from "lucide-react"

export default function ErrorPage({ error }: { error: unknown }) {
  useEffect(() => {
    console.error("画面の表示に失敗しました:", error)
  }, [error])

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="border border-border p-8 max-w-md w-full text-center">
        <div className="diamond-mark w-16 h-16 bg-stitch flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8 text-stitch-foreground" />
        </div>
        <h1 className="text-xl font-bold text-foreground mb-2">画面を表示できませんでした</h1>
        <p className="text-muted-foreground mb-6">時間をおいて再度お試しください。</p>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-turf text-turf-foreground font-semibold hover:bg-turf/90 transition-colors"
        >
          トップページへ
        </Link>
      </div>
    </div>
  )
}
