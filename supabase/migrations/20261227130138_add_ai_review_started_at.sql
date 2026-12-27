-- 試合戦評の生成を始めた時刻。生成中のみ値が入り、終わったら NULL に戻す
-- （離れてから戻った画面でも「生成中」と表示し、二重の生成を防ぐため）
ALTER TABLE games
  ADD COLUMN ai_review_started_at TIMESTAMP WITH TIME ZONE;
