"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { formatSeasonLabel, type SeasonFilter } from "@/lib/season"
import { formatCount, formatDecimal, formatOuts, formatRate, type BattingStats, type PitchingStats } from "@/lib/stats"
import { cn } from "@/lib/utils"
import type { PlayerRecord } from "./actions"
import { getPlayerStatsSummary, type PlayerRecentGame, type PlayerStatsSummary } from "./player-stats-actions"

interface StatCell {
  label: string
  value: string
}

function battingCells(stats: BattingStats): StatCell[] {
  return [
    { label: "打率", value: formatRate(stats.battingAverage) },
    { label: "出塁率", value: formatRate(stats.onBasePercentage) },
    { label: "OPS", value: formatRate(stats.ops) },
    { label: "試合", value: formatCount(stats.games) },
    { label: "安打", value: formatCount(stats.hits) },
    { label: "本塁打", value: formatCount(stats.homeRuns) },
    { label: "打点", value: formatCount(stats.rbi) },
    { label: "盗塁", value: formatCount(stats.stolenBases) },
  ]
}

function pitchingCells(stats: PitchingStats): StatCell[] {
  return [
    { label: "防御率", value: formatDecimal(stats.era) },
    { label: "WHIP", value: formatDecimal(stats.whip) },
    { label: "登板", value: formatCount(stats.games) },
    { label: "投球回", value: formatOuts(stats.totalOuts) },
    { label: "勝", value: formatCount(stats.wins) },
    { label: "敗", value: formatCount(stats.losses) },
    { label: "S", value: formatCount(stats.saves) },
    { label: "奪三振", value: formatCount(stats.strikeouts) },
  ]
}

function recentGameLines(game: PlayerRecentGame): string[] {
  const lines: string[] = []
  if (game.batting) {
    const { atBats, hits, rbi } = game.batting
    lines.push(`${atBats}打数${hits}安打${rbi > 0 ? ` ${rbi}打点` : ""}`)
  }
  if (game.pitching) {
    lines.push(`${formatOuts(game.pitching.totalOuts)}回 ${game.pitching.runs}失点`)
  }
  return lines.length > 0 ? lines : ["打席なし"]
}

function StatGrid({ title, cells }: { title: string; cells: StatCell[] }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold text-foreground">{title}</h3>
      <dl className="grid grid-cols-4 border-l border-t border-border">
        {cells.map((cell) => (
          <div key={cell.label} className="border-b border-r border-border px-1 py-2 text-center">
            <dt className="text-xs text-muted-foreground">{cell.label}</dt>
            <dd className="font-display whitespace-nowrap text-xl font-bold text-foreground">{cell.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

interface PlayerStatsDrawerProps {
  teamId: string
  /** The player to show. Kept while closing so that the content does not disappear mid-animation. */
  player: PlayerRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function PlayerStatsDrawer({ teamId, player, open, onOpenChange }: PlayerStatsDrawerProps) {
  const [summary, setSummary] = useState<PlayerStatsSummary | null>(null)
  const [season, setSeason] = useState<SeasonFilter | null>(null)
  const [hasError, setHasError] = useState(false)
  const playerId = player?.id

  useEffect(() => {
    if (!open || !playerId) return

    // Ignore a slow response for a player that is no longer shown
    let isStale = false
    setSummary(null)
    setSeason(null)
    setHasError(false)
    getPlayerStatsSummary(teamId, playerId)
      .then((result) => {
        if (!isStale) setSummary(result)
      })
      .catch((error: unknown) => {
        console.error("選手成績の取得に失敗しました:", error)
        if (!isStale) setHasError(true)
      })
    return () => {
      isStale = true
    }
  }, [open, teamId, playerId])

  const selected = summary?.seasons.find((item) => item.season === season) ?? summary?.seasons[0]

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92vh]">
        <div className="mx-auto flex min-h-0 w-full max-w-xl flex-col">
          <DrawerHeader className="text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
            <DrawerTitle className="text-xl font-bold text-foreground">
              {player?.number ? `#${player.number} ${player.name}` : player?.name}
            </DrawerTitle>
            <DrawerDescription className="flex items-center gap-2 text-xs">
              {player?.position && (
                <span className="bg-turf-tint px-1.5 py-0.5 font-bold text-turf">{player.position}</span>
              )}
              {player?.throw_bat && <span>{player.throw_bat}</span>}
              <span className="sr-only">選手の成績</span>
            </DrawerDescription>
          </DrawerHeader>

          <div className="min-h-64 space-y-5 overflow-y-auto px-4 pb-8">
            {hasError ? (
              <p role="alert" className="border border-stitch bg-stitch-tint px-4 py-3 text-sm text-stitch">
                成績を取得できませんでした。時間をおいて開き直してください。
              </p>
            ) : !summary ? (
              <div role="status" className="flex h-64 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <span className="sr-only">読み込み中</span>
              </div>
            ) : !selected ? (
              <p className="py-12 text-center text-sm text-muted-foreground">まだ出場記録がありません</p>
            ) : (
              <>
                <div className="flex border border-border p-1">
                  {summary.seasons.map((item) => (
                    <button
                      key={String(item.season)}
                      type="button"
                      aria-pressed={item === selected}
                      onClick={() => setSeason(item.season)}
                      className={cn(
                        "flex-1 px-4 py-2 text-sm font-bold transition-colors",
                        item === selected ? "bg-turf text-turf-foreground" : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {formatSeasonLabel(item.season)}
                    </button>
                  ))}
                </div>

                {/* 登板だけの投手（DH制など）には空の打撃成績を出さない */}
                {(selected.batting.games > 0 || !selected.pitching) && (
                  <StatGrid title="打撃" cells={battingCells(selected.batting)} />
                )}
                {selected.pitching && <StatGrid title="投手" cells={pitchingCells(selected.pitching)} />}

                <section>
                  <h3 className="border-b-2 border-foreground pb-1 text-sm font-bold text-foreground">直近の試合</h3>
                  <ul className="divide-y divide-border">
                    {summary.recentGames.map((game) => (
                      <li key={game.gameId}>
                        <Link
                          href={`/${teamId}/games/${game.gameId}`}
                          className="flex items-center justify-between gap-4 py-3 text-sm transition-colors hover:bg-muted/50"
                        >
                          <span className="min-w-0">
                            <span className="block text-xs text-muted-foreground">{game.date}</span>
                            <span className="block truncate text-foreground">vs {game.opponent}</span>
                          </span>
                          <span className="shrink-0 text-right font-bold text-foreground">
                            {recentGameLines(game).map((line) => (
                              <span key={line} className="block">{line}</span>
                            ))}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
