"use server"

import { createServiceClient } from "@/lib/supabase/service"
import { getTeamIdError } from "@/lib/team-id"
import { SITE_URL, TEAM_NAME_MAX_LENGTH } from "@/lib/constants"
import { getClientIpHash, hashWithSalt } from "@/lib/client-ip"
import { checkAndRecordRegistrationRateLimit } from "@/lib/rate-limit"
import { sendRegistrationConfirmEmail } from "@/lib/email"
import { UserError, withActionResult } from "@/lib/server-action"

export interface RegisterTeamParams {
  teamId: string
  teamName: string
  email: string
  password: string
}

export const registerTeam = withActionResult(async (params: RegisterTeamParams): Promise<void> => {
  const teamId = params.teamId.trim()
  const teamName = params.teamName.trim()
  const email = params.email.trim().toLowerCase()
  const password = params.password

  const teamIdError = getTeamIdError(teamId)
  if (teamIdError) {
    throw new UserError(teamIdError)
  }
  if (!teamName) {
    throw new UserError("チーム名を入力してください")
  }
  if (teamName.length > TEAM_NAME_MAX_LENGTH) {
    throw new UserError(`チーム名は${TEAM_NAME_MAX_LENGTH}文字以内で入力してください`)
  }
  if (!email) {
    throw new UserError("メールアドレスを入力してください")
  }
  if (password.length < 8) {
    throw new UserError("パスワードは8文字以上で入力してください")
  }

  const db = createServiceClient()

  const { data: existingTeam } = await db
    .from("teams")
    .select("id")
    .eq("id", teamId)
    .maybeSingle()

  if (existingTeam) {
    throw new UserError("このチームIDはすでに使用されています")
  }

  const allowed = await checkAndRecordRegistrationRateLimit(hashWithSalt(email), await getClientIpHash())
  if (!allowed) {
    throw new UserError("送信回数の上限に達しました。しばらく時間をおいて再度お試しください")
  }

  const { data, error } = await db.auth.admin.generateLink({
    type: "signup",
    email,
    password,
    options: {
      data: { teamId, teamName },
    },
  })

  if (error) {
    if (error.message.includes("already been registered") || error.message.includes("already registered")) {
      throw new UserError("このメールアドレスはすでに登録されています")
    }
    throw new Error(error.message || "登録に失敗しました")
  }

  const hashedToken = data.properties?.hashed_token
  if (!hashedToken) {
    throw new Error("確認リンクの発行に失敗しました")
  }

  await sendRegistrationConfirmEmail({
    to: email,
    teamName,
    confirmUrl: `${SITE_URL}/auth/callback?token_hash=${hashedToken}&type=signup`,
  })
})
