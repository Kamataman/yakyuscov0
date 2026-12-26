import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/constants'

// 検索結果に載せる必要が無く、クロール予算だけを消費するURL。
// トークン付きURLは期限切れで404/無効表示に変わるため、インデックスさせない。
const DISALLOWED_PATHS = ['/api/', '/auth/', '/invite/', '/share/', '/password-reset/', '/teams/new']

// LINEにリンクを貼ったときの画像・説明を取得するクローラー
const LINK_PREVIEW_AGENTS = ['facebookexternalhit', 'line-poker']

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: DISALLOWED_PATHS },
      // 同時入力の共有リンクはLINEで送るため、プレビューの取得だけを許可する
      {
        userAgent: LINK_PREVIEW_AGENTS,
        allow: '/',
        disallow: DISALLOWED_PATHS.filter((path) => path !== '/share/'),
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
