-- チーム登録の確認メールの送信回数を制限するためのテーブル
-- メールアドレスとIPアドレスはハッシュ化して保持し、24時間経過分は送信時に削除する。
CREATE TABLE public.registration_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX registration_rate_limits_created_at_idx ON public.registration_rate_limits(created_at);

ALTER TABLE public.registration_rate_limits ENABLE ROW LEVEL SECURITY;
-- anon/authenticated 向けポリシーは作成しない（service role専用）

GRANT ALL ON TABLE public.registration_rate_limits TO anon, authenticated, service_role;
