"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { LogoutButton } from "./logout-button";

type Role = "loading" | "visitor" | "member" | "owner";

export function TopBar({ siteTitle }: { siteTitle: string }) {
  const pathname = usePathname();
  const [role, setRole] = useState<Role>("loading");

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/auth/session")
      .then((response) => response.json())
      .then((body: unknown) => {
        if (cancelled) return;
        const role =
          body && typeof body === "object" && "role" in body && (body.role === "owner" || body.role === "member")
            ? body.role
            : "visitor";
        setRole(role);
      })
      .catch(() => {
        if (!cancelled) setRole("visitor");
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 lg:px-6">
        <Link href="/" className="font-heading text-xl tracking-wide text-primary">
          {siteTitle}
        </Link>
        <nav className="ml-auto flex items-center gap-1 overflow-x-auto sm:gap-2">
          <Link href="/directory" className="px-2 text-sm text-muted-foreground hover:text-foreground">
            目录
          </Link>
          <Link href="/graph" className="px-2 text-sm text-muted-foreground hover:text-foreground">
            星图
          </Link>
          {role === "owner" || role === "member" ? (
            <Link href="/ai" data-nav="ai" className="px-2 text-sm text-muted-foreground hover:text-foreground">
              问答
            </Link>
          ) : null}
          {role === "owner" ? (
            <>
              <Link href="/drafts" className="px-2 text-sm text-muted-foreground hover:text-foreground">
                草稿
              </Link>
              <Link href="/admin/access" className="px-2 text-sm text-muted-foreground hover:text-foreground">
                门禁
              </Link>
              <Link href="/domains" className="px-2 text-sm text-muted-foreground hover:text-foreground">
                领域
              </Link>
              <Link href="/write" className={buttonVariants({ size: "sm" })}>
                写一篇
              </Link>
              <LogoutButton />
            </>
          ) : role === "member" ? (
            <LogoutButton />
          ) : (
            <Link href="/login" className={buttonVariants({ variant: "outline", size: "sm" })}>
              登录
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
