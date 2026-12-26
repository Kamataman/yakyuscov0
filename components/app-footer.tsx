import Link from "next/link"
import { APP_NAME } from "@/lib/constants"

/** 画面下部に固定タブバーがあるモバイルでは表示しない */
export function AppFooter() {
  return (
    <footer className="mt-auto hidden border-t border-border py-4 md:block">
      <div className="mx-auto max-w-6xl px-4 text-center text-xs text-muted-foreground">
        <p>
          <Link href="/" className="hover:text-foreground transition-colors">
            {APP_NAME} - チームの記録を管理するアプリ
          </Link>
        </p>
      </div>
    </footer>
  )
}
