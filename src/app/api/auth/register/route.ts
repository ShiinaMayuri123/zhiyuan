import { hashPassword } from "@/server/auth/password";
import { clientKey, consumeRateLimit } from "@/server/auth/rate-limit";
import { setSessionCookie } from "@/server/auth/session-cookie";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { registerAccount } from "@/server/repositories/access";
import { registerSchema } from "@/server/validation";

export const POST = api(async (request) => {
  const ip = clientKey(request);
  if (!consumeRateLimit(`register:ip:${ip}`, 10, 60 * 60_000)) {
    throw new AppError(429, "注册尝试过多，请稍后再试");
  }
  const input = registerSchema.parse(await request.json());
  if (!consumeRateLimit(`register:email:${input.email}`, 5, 60 * 60_000)) {
    throw new AppError(429, "注册尝试过多，请稍后再试");
  }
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
