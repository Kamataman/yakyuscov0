/** @type {import('next').NextConfig} */
const nextConfig = {
  // next dev が AGENTS.md を自動生成しないようにする（開発ルールは CLAUDE.md で管理する）
  agentRules: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    // 最適化を有効化する場合は Supabase Storage のドメインを remotePatterns に追加すること
    unoptimized: true,
  },
  experimental: {
    agentUpgrade: false,
    serverActions: {
      // チーム画像のアップロード用（デフォルトは1MB）。
      // クライアント側で縮小・再エンコード済みのファイルを1枚ずつ送るため、
      // Vercelのリクエストボディ上限(4.5MB)に収まる値にしている。
      bodySizeLimit: "4mb",
    },
  },
}

export default nextConfig
