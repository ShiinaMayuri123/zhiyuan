import "server-only";
import { cookies } from "next/headers";
import { AppError } from "../errors";
import { getEnv } from "../env";
import { findUserById } from "../repositories/users";
import { readSession } from "./session";

export type Viewer =
  | { role: "visitor" }
  | { role: "owner"; userId: string; name: string; email: string }
  | { role: "member"; userId: string; name: string; email: string };

export type OwnerViewer = Extract<Viewer, { role: "owner" }>;
export type MemberViewer = Extract<Viewer, { role: "member" }>;
export type AccountViewer = OwnerViewer | MemberViewer;

export function isOwner(viewer: Viewer): viewer is OwnerViewer {
  return viewer.role === "owner";
}

export function assertPublicReader(viewer: Viewer): void {
  switch (viewer.role) {
    case "visitor":
    case "member":
    case "owner":
      return;
    default: {
      const unexpected: never = viewer;
      throw new AppError(401, `请先登录 ${String(unexpected)}`);
    }
  }
}

export function requireOwner(viewer: Viewer): asserts viewer is OwnerViewer {
  if (viewer.role === "visitor") throw new AppError(401, "请先登录");
  if (viewer.role !== "owner") throw new AppError(403, "需要主人权限");
}

export function requireAccount(viewer: Viewer): asserts viewer is AccountViewer {
  if (viewer.role === "visitor") throw new AppError(401, "请先登录");
}

export async function getViewer(): Promise<Viewer> {
  const jar = await cookies();
  const userId = readSession(jar.get("kb_session")?.value, getEnv().SESSION_SECRET);
  if (!userId) return { role: "visitor" };
  const user = await findUserById(userId);
  if (!user || user.status !== "active") return { role: "visitor" };
  if (user.role === "owner") return { role: "owner", userId: user.id, name: user.name, email: user.email };
  return { role: "member", userId: user.id, name: user.name, email: user.email };
}

export function safeNext(value: string | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  return value;
}
