import { loginSchema } from "@/server/validation";
import { verifyPasswordAgainstMaybeMissing } from "@/server/auth/password";
import { clientKey, consumeRateLimit } from "@/server/auth/rate-limit";
import { setSessionCookie } from "@/server/auth/session-cookie";
import { findUserByEmail } from "@/server/repositories/users";
import { api, jsonOk } from "@/server/http";
import { AppError } from "@/server/errors";

export const POST = api(async (request) => {
  const ip = clientKey(request);
  if (!consumeRateLimit(`login:ip:${ip}`, 20, 15 * 60_000)) {
    throw new AppError(429, "登录尝试过多，请稍后再试");
  }
  const body: unknown = await request.json();
  const input = loginSchema.parse(body);
  if (!consumeRateLimit(`login:email:${input.email}`, 10, 15 * 60_000)) {
    throw new AppError(429, "登录尝试过多，请稍后再试");
  }
  const user = await findUserByEmail(input.email);
  const valid = await verifyPasswordAgainstMaybeMissing(user?.passwordHash ?? null, input.password);
  if (!user || !valid) throw new AppError(401, "邮箱或密码不正确");
  if (user.status === "pending") throw new AppError(403, "账号正在等待审核，通过后才能登录");
  if (user.status !== "active") throw new AppError(403, "账号已停用");
  await setSessionCookie(user.id);
  return jsonOk({ name: user.name, role: user.role });
});
