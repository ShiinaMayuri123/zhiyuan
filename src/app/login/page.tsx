import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getViewer, safeNext } from "@/server/auth/viewer";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const viewer = await getViewer();
  if (viewer.role === "owner") redirect(next);
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-heading text-3xl">登录知园</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">只有主人可以登录。访客不用账号，也能阅读已经发布的文章。</p>
      <div className="mt-8">
        <LoginForm next={next} />
      </div>
    </main>
  );
}
