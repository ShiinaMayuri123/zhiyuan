import "server-only";
import { buildDirectory, flattenDomains, type DirectoryDomain } from "@/lib/directory";
import type { Viewer } from "@/server/auth/viewer";
import { listDirectory } from "@/server/repositories/notes";

export async function loadDirectory(viewer: Viewer) {
  const data = await listDirectory(viewer);
  const built = buildDirectory(data.domains, data.notes);
  return {
    ...built,
    domains: data.domains,
    flatDomains: flattenDomains(data.domains),
  };
}

export type { DirectoryDomain };
