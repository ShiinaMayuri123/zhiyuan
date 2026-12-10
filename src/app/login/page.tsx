import { LoginForm } from "@/components/login-form";
import { redirectIfSignedIn } from "@/server/auth/page-guard";
import { getViewer, safeNext } from "@/server/auth/viewer";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const viewer = await getViewer();
  redirectIfSignedIn(viewer, next);
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-heading text-3xl">登录知园</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        有邀请码可以立刻注册。没有邀请码可以提交申请，主人批准后才能登录。访客不用账号也能阅读已经发布的文章。
      </p>
      <div className="mt-8">
        <LoginForm next={next} />
      </div>
    </main>
  );
}
