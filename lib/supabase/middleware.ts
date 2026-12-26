import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // セッショントークンを自動リフレッシュ
  // createServerClient と getSession の間にロジックを挟まないこと
  // getUser は毎回 Supabase と通信し、全画面の表示が遅れるため使わない。getSession は期限が近いときだけ通信する。
  // getSession の結果は検証されていないため、権限の判定には使わないこと（判定は lib/auth.ts の getUser で行う）
  try {
    await supabase.auth.getSession();
  } catch (error) {
    // Supabaseの一時的な障害でサイト全体が500になるのを防ぐ。
    // リフレッシュに失敗しても未ログイン扱いで描画を継続させる。
    console.error("セッションのリフレッシュに失敗しました:", error);
  }

  return supabaseResponse;
}
