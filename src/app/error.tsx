"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-24 text-center">
      <h1 className="font-heading text-3xl">页面出错了</h1>
      <p className="mt-3 text-muted-foreground">可以重试。如果是刚改完配置，先看环境变量和数据库是否已启动。</p>
      <Button className="mt-6" onClick={() => reset()}>
        重试
      </Button>
    </main>
  );
}
