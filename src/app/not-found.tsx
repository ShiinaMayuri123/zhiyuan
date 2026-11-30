import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="text-sm text-primary">404</p>
      <h1 className="mt-2 font-heading text-4xl">没有找到这篇文章</h1>
      <p className="mt-3 text-muted-foreground">它可能还没写，或者没有公开。</p>
      <Link href="/" className={`${buttonVariants()} mt-8`}>
        返回首页
      </Link>
    </main>
  );
}
