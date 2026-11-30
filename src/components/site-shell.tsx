"use client";

import type { ReactNode } from "react";
import type { DirectoryNode, DirectoryNote } from "@/lib/directory";
import { DirectoryTree } from "./directory-tree";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function SiteShell({
  tree,
  uncategorized,
  currentSlug,
  aside,
  children,
}: {
  tree: DirectoryNode[];
  uncategorized: DirectoryNote[];
  currentSlug?: string;
  aside: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 lg:grid-cols-[220px_minmax(0,1fr)_190px] lg:px-6">
      <aside className="hidden lg:block">
        <p className="mb-3 text-xs tracking-[0.18em] text-muted-foreground">目录</p>
        <DirectoryTree tree={tree} uncategorized={uncategorized} currentSlug={currentSlug} />
      </aside>
      <div className="min-w-0">
        <div className="mb-4 lg:hidden">
          <Dialog>
            <DialogTrigger render={<Button variant="outline" size="sm" />}>目录</DialogTrigger>
            <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-md">
              <DialogHeader>
                <DialogTitle>目录</DialogTitle>
              </DialogHeader>
              <DirectoryTree tree={tree} uncategorized={uncategorized} currentSlug={currentSlug} />
            </DialogContent>
          </Dialog>
        </div>
        {children}
      </div>
      <aside className="hidden lg:block">
        <p className="mb-3 text-xs tracking-[0.18em] text-muted-foreground">本页</p>
        {aside}
      </aside>
    </div>
  );
}
