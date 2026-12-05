import { NextResponse, type NextRequest } from "next/server";

const notFoundHtml = `<!DOCTYPE html>
<html lang="zh-Hans">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>没有找到</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4efe6; color: #2a241c; font-family: "Songti SC", "Noto Serif SC", serif; }
    main { text-align: center; padding: 2rem; }
    p { letter-spacing: 0.08em; color: #8d3a2c; }
    a { color: #8d3a2c; }
  </style>
</head>
<body>
  <main>
    <p>404</p>
    <h1>没有找到这篇文章</h1>
    <p>它可能还没写，或者没有公开。</p>
    <p><a href="/">返回首页</a></p>
  </main>
</body>
</html>`;

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/ai" || pathname.startsWith("/admin")) {
    if (!request.cookies.get("kb_session")?.value) {
      const login = request.nextUrl.clone();
      login.pathname = "/login";
      login.search = `?next=${encodeURIComponent(pathname)}`;
      return NextResponse.redirect(login);
    }
    return NextResponse.next();
  }
  const match = pathname.match(/^\/notes\/([^/]+)$/);
  const slug = match?.[1];
  if (!slug) return NextResponse.next();
  const probe = new URL(`/api/notes/${slug}/visible`, request.nextUrl.origin);
  const response = await fetch(probe, {
    headers: { cookie: request.headers.get("cookie") ?? "" },
    cache: "no-store",
  });
  if (response.status === 404) {
    return new NextResponse(notFoundHtml, {
      status: 404,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/notes/:slug", "/ai", "/admin/:path*"],
};
