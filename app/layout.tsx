import type { Metadata } from 'next'
import { Zen_Kaku_Gothic_New, Oswald } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { APP_NAME, SITE_URL } from '@/lib/constants'
import './globals.css'

const zenKakuGothicNew = Zen_Kaku_Gothic_New({
  subsets: ['latin'],
  weight: ['400', '500', '700', '900'],
  variable: '--font-zen-kaku-gothic-new',
  // 日本語フォントは約360個に分割されており、先読みすると使わない文字の分まで全て読み込まれる
  preload: false,
})
const oswald = Oswald({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-oswald',
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${APP_NAME} - 野球チームの成績管理アプリ`,
    template: `%s | ${APP_NAME}`,
  },
  description: `${APP_NAME}は野球チームの試合スコア・打撃成績・投手成績をスマホから簡単に記録・管理できる無料Webアプリです。打率・OPS・防御率を自動計算。`,
  keywords: ['野球', 'チーム管理', 'スコア記録', '打撃成績', '投手成績', '野球スコアブック', '少年野球', '草野球', '成績管理'],
  generator: 'next.js',
  openGraph: {
    type: 'website',
    locale: 'ja_JP',
    url: SITE_URL,
    siteName: APP_NAME,
    title: `${APP_NAME} - 野球チームの成績管理アプリ`,
    description: '試合中に、みんなで同時にスコア入力。URLを送るだけで参加でき、打率・OPS・防御率の計算やAI戦評もおまかせ。無料で使える野球チームの成績管理アプリです。',
    images: [
      {
        url: '/opengraph-image',
        width: 1200,
        height: 630,
        alt: `${APP_NAME} - 野球チームの成績管理アプリ`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${APP_NAME} - 野球チームの成績管理アプリ`,
    description: '試合中に、みんなで同時にスコア入力。URLを送るだけで参加でき、打率・OPS・防御率の計算やAI戦評もおまかせ。無料で使える野球チームの成績管理アプリです。',
    images: ['/opengraph-image'],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ja" className={`bg-background ${zenKakuGothicNew.variable} ${oswald.variable}`}>
      <body className="font-sans antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
