import type { ReactNode } from "react"
import Link from "next/link"
import Image from "next/image"
import { APP_NAME } from "@/lib/constants"

export default function GuideLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2 text-xl font-black text-foreground">
            <Image src="/apple-icon.png" alt="" width={28} height={28} />
            {APP_NAME}
          </Link>
          <Link
            href="/register"
            className="bg-turf px-4 py-2 text-sm font-bold text-turf-foreground transition-opacity hover:opacity-90"
          >
            チーム登録（無料）
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">{children}</main>
      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          {APP_NAME} - 野球チームの成績管理アプリ
        </Link>
      </footer>
    </div>
  )
}
