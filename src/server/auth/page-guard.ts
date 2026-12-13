import { redirect } from "next/navigation";
import type { OwnerViewer, Viewer } from "./viewer";

function isOwnerArea(path: string): boolean {
  return (
    path === "/drafts" ||
    path.startsWith("/drafts/") ||
    path === "/domains" ||
    path.startsWith("/domains/") ||
    path === "/write" ||
    path.startsWith("/write/") ||
    path === "/admin" ||
    path.startsWith("/admin/")
  );
}

export function redirectUnlessOwner(viewer: Viewer, nextPath: string): asserts viewer is OwnerViewer {
  if (viewer.role === "owner") return;
  if (viewer.role === "visitor") redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  redirect("/");
}

export function redirectIfSignedIn(viewer: Viewer, nextPath: string): void {
  if (viewer.role === "visitor") return;
  if (viewer.role === "owner" && nextPath === "/") redirect("/drafts");
  if (viewer.role === "member" && isOwnerArea(nextPath)) redirect("/");
  redirect(nextPath);
}
