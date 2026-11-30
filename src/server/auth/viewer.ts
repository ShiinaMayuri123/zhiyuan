import "server-only";
import { cookies } from "next/headers";
import { getEnv } from "../env";
import { findUserById } from "../repositories/users";
import { readSession } from "./session";

export type Viewer =
  | { role: "visitor" }
  | { role: "owner"; userId: string; name: string; email: string };

export type OwnerViewer = Extract<Viewer, { role: "owner" }>;

export function isOwner(viewer: Viewer): viewer is OwnerViewer {
  return viewer.role === "owner";
}

export async function getViewer(): Promise<Viewer> {
  const jar = await cookies();
  const userId = readSession(jar.get("kb_session")?.value, getEnv().SESSION_SECRET);
  if (!userId) return { role: "visitor" };
  const user = await findUserById(userId);
  if (!user) return { role: "visitor" };
  return { role: "owner", userId: user.id, name: user.name, email: user.email };
}

export function safeNext(value: string | undefined): string {
  if (!value) return "/drafts";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/drafts";
  return value;
}
