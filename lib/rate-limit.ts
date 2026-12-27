import { createServiceClient } from "@/lib/supabase/service";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const LIMIT_IP_PER_HOUR = 3;
const LIMIT_IP_PER_DAY = 5;
const LIMIT_TEAM_PER_DAY = 10;
const LIMIT_GLOBAL_PER_DAY = 30;

/**
 * チーム問い合わせフォームのレート制限を判定し、許可された場合は送信記録を書き込む。
 * メールアドレス・氏名・本文は保存しない（team_id・ip_hashのみ）。
 * 24時間より古い記録は判定のたびに削除する。
 */
export async function checkAndRecordContactRateLimit(
  teamId: string,
  ipHash: string
): Promise<boolean> {
  const db = createServiceClient();
  const now = Date.now();
  const dayAgo = new Date(now - DAY_MS).toISOString();
  const hourAgo = new Date(now - HOUR_MS).toISOString();

  await db.from("contact_rate_limits").delete().lt("created_at", dayAgo);

  const [ipHourResult, ipDayResult, teamDayResult, globalDayResult] = await Promise.all([
    db
      .from("contact_rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", hourAgo),
    db
      .from("contact_rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", dayAgo),
    db
      .from("contact_rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("team_id", teamId)
      .gte("created_at", dayAgo),
    db
      .from("contact_rate_limits")
      .select("id", { count: "exact", head: true })
      .gte("created_at", dayAgo),
  ]);

  const ipHourCount = ipHourResult.count ?? 0;
  const ipDayCount = ipDayResult.count ?? 0;
  const teamDayCount = teamDayResult.count ?? 0;
  const globalDayCount = globalDayResult.count ?? 0;

  if (
    ipHourCount >= LIMIT_IP_PER_HOUR ||
    ipDayCount >= LIMIT_IP_PER_DAY ||
    teamDayCount >= LIMIT_TEAM_PER_DAY ||
    globalDayCount >= LIMIT_GLOBAL_PER_DAY
  ) {
    return false;
  }

  const { error } = await db.from("contact_rate_limits").insert({ team_id: teamId, ip_hash: ipHash });
  if (error) {
    throw new Error(error.message);
  }

  return true;
}

const REGISTRATION_LIMIT_EMAIL_PER_HOUR = 3;
const REGISTRATION_LIMIT_IP_PER_HOUR = 5;
const REGISTRATION_LIMIT_GLOBAL_PER_DAY = 50;

/**
 * チーム登録の確認メールのレート制限を判定し、許可された場合は送信記録を残す。
 * 同時に送られても上限を超えないよう、先に記録してから数え、超えていれば自分の記録を消す。
 */
export async function checkAndRecordRegistrationRateLimit(
  emailHash: string,
  ipHash: string
): Promise<boolean> {
  const db = createServiceClient();
  const now = Date.now();
  const dayAgo = new Date(now - DAY_MS).toISOString();
  const hourAgo = new Date(now - HOUR_MS).toISOString();

  const { error: cleanupError } = await db.from("registration_rate_limits").delete().lt("created_at", dayAgo);
  if (cleanupError) {
    console.warn(`古い登録メールの送信記録を削除できませんでした: ${cleanupError.message}`);
  }

  const { data: record, error: insertError } = await db
    .from("registration_rate_limits")
    .insert({ email_hash: emailHash, ip_hash: ipHash })
    .select("id")
    .single();
  if (insertError) {
    throw new Error(`登録メールの送信回数を記録できませんでした: ${insertError.message}`);
  }

  const countSince = (since: string) =>
    db
      .from("registration_rate_limits")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since);

  const [emailResult, ipResult, globalResult] = await Promise.all([
    countSince(hourAgo).eq("email_hash", emailHash),
    countSince(hourAgo).eq("ip_hash", ipHash),
    countSince(dayAgo),
  ]);

  const countError = emailResult.error ?? ipResult.error ?? globalResult.error;
  if (countError) {
    throw new Error(`登録メールの送信回数を確認できませんでした: ${countError.message}`);
  }

  const allowed =
    (emailResult.count ?? 0) <= REGISTRATION_LIMIT_EMAIL_PER_HOUR &&
    (ipResult.count ?? 0) <= REGISTRATION_LIMIT_IP_PER_HOUR &&
    (globalResult.count ?? 0) <= REGISTRATION_LIMIT_GLOBAL_PER_DAY;

  if (!allowed) {
    const { error: deleteError } = await db.from("registration_rate_limits").delete().eq("id", record.id);
    if (deleteError) {
      console.warn(`送信しなかった登録メールの記録を削除できませんでした: ${deleteError.message}`);
    }
  }

  return allowed;
}
