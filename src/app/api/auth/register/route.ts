import { hashPassword } from "@/server/auth/password";
import { setSessionCookie } from "@/server/auth/session-cookie";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { registerAccount } from "@/server/repositories/access";
import { registerSchema } from "@/server/validation";

export const POST = api(async (request) => {
  const input = registerSchema.parse(await request.json());
  const inviteCode = input.inviteCode?.trim() ?? "";
  const applyReason = input.applyReason?.trim() ?? "";
  if (!inviteCode && applyReason.length < 2) throw new AppError(400, "没有邀请码时请填写申请说明");
  const result = await registerAccount({
    email: input.email,
    name: input.name,
    passwordHash: await hashPassword(input.password),
    inviteCode,
    applyReason,
  });
  if (result.status === "active") {
    await setSessionCookie(result.userId);
    return jsonOk({ status: "active", name: result.name });
  }
  return jsonOk({ status: "pending" });
});
