import { loginSchema } from "@/server/validation";
import { verifyPassword } from "@/server/auth/password";
import { setSessionCookie } from "@/server/auth/session-cookie";
import { findUserByEmail } from "@/server/repositories/users";
import { api, jsonOk } from "@/server/http";
import { AppError } from "@/server/errors";

export const POST = api(async (request) => {
  const body: unknown = await request.json();
  const input = loginSchema.parse(body);
  const user = await findUserByEmail(input.email);
  const valid = user ? await verifyPassword(user.passwordHash, input.password) : false;
  if (!user || !valid) throw new AppError(401, "邮箱或密码不正确");
  if (user.status === "pending") throw new AppError(403, "账号正在等待审核，通过后才能登录");
  if (user.status !== "active") throw new AppError(403, "账号已停用");
  await setSessionCookie(user.id);
  return jsonOk({ name: user.name, role: user.role });
});
