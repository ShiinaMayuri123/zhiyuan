import { getEnv } from "../src/server/env";

const base = process.env.BASE_URL ?? "http://127.0.0.1:43123";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function cookieHeader(response: Response): string {
  const list = response.headers.getSetCookie();
  assert(list.length > 0, "login did not set a cookie");
  return list.map((item) => item.split(";")[0]).join("; ");
}

async function main(): Promise<void> {
  const env = getEnv();
  const stamp = Date.now().toString(36);
  const titleA = `文章 A ${stamp}`;
  const titleB = `文章 B ${stamp}`;
  const titleC = `私密草稿 C ${stamp}`;
  const slugA = `p2-a-${stamp}`;
  const slugB = `p2-b-${stamp}`;
  const slugC = `p2-c-${stamp}`;

  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: env.OWNER_EMAIL, password: env.OWNER_PASSWORD }),
  });
  assert(login.ok, `login failed: ${login.status}`);
  const cookie = cookieHeader(login);

  async function save(slug: string, title: string, content: string, creating: boolean): Promise<void> {
    const response = await fetch(creating ? `${base}/api/notes` : `${base}/api/notes/${slug}`, {
      method: creating ? "POST" : "PATCH",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ title, slug, content, domainId: null }),
    });
    assert(response.ok, `save ${slug} failed: ${response.status} ${JSON.stringify(await readJson(response))}`);
  }

  async function publish(slug: string): Promise<void> {
    const response = await fetch(`${base}/api/notes/${slug}/publish`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ published: true }),
    });
    assert(response.ok, `publish ${slug} failed: ${response.status}`);
  }

  await save(slugB, titleB, "B 的正文要点。", true);
  await publish(slugB);
  await save(slugC, titleC, "只有主人知道的句子。", true);
  await save(slugA, titleA, `见 [[${titleB}]] 与 [[${titleC}]]。`, true);
  await publish(slugA);

  const article = await fetch(`${base}/notes/${slugA}`);
  const articleText = await article.text();
  assert(article.status === 200, `article A status ${article.status}`);
  assert(articleText.includes(`data-local-graph="${slugB}"`) || articleText.includes(`data-local-graph="${slugB} `), "local graph missing B");
  assert(!articleText.includes(slugC), "article leaked the private slug");
  assert(!articleText.includes("只有主人知道的句子"), "article leaked private content");
  assert(articleText.includes(`/notes/${slugB}`), "wikilink to B is not a link");

  const backlink = await fetch(`${base}/notes/${slugB}`);
  const backlinkText = await backlink.text();
  assert(backlink.status === 200 && backlinkText.includes(titleA), "B backlinks missing A");

  const graph = await fetch(`${base}/graph`);
  const graphText = await graph.text();
  assert(graph.ok, `graph status ${graph.status}`);
  assert(graphText.includes(`data-graph-edge="${slugA}&gt;${slugB}"`) || graphText.includes(`data-graph-edge="${slugA}>${slugB}"`), "global graph missing A-B edge");
  assert(!graphText.includes(titleC), "global graph leaked private title");
  assert(!graphText.includes(slugC), "global graph leaked private slug");

  const llms = await fetch(`${base}/llms.txt`);
  const llmsText = await llms.text();
  const llmsType = llms.headers.get("content-type") ?? "";
  assert(llms.ok, `llms status ${llms.status}`);
  assert(llmsType.startsWith("text/markdown"), `llms content-type ${llmsType}`);
  assert(llmsText.includes(`/raw/${slugB}.md`), "llms index missing B");
  assert(!llmsText.includes("<html"), "llms.txt returned HTML");
  assert(!llmsText.includes(titleC) && !llmsText.includes(slugC), "llms.txt leaked the draft");

  const raw = await fetch(`${base}/raw/${slugB}.md`);
  const rawText = await raw.text();
  const rawType = raw.headers.get("content-type") ?? "";
  assert(raw.ok, `raw status ${raw.status}`);
  assert(rawType.startsWith("text/markdown"), `raw content-type ${rawType}`);
  assert(rawText.startsWith("---\n"), "raw missing frontmatter");
  assert(rawText.includes("B 的正文要点。"), "raw missing body");
  assert(!rawText.includes("<html"), "raw returned HTML");

  const hidden = await fetch(`${base}/raw/${slugC}.md`);
  const hiddenText = await hidden.text();
  assert(hidden.status === 404, `private raw status ${hidden.status}, expected 404`);
  assert(!hiddenText.includes("<html"), "private raw returned HTML");
  assert(!hiddenText.includes(titleC), "private raw leaked the title");

  const draftPage = await fetch(`${base}/notes/${slugC}`);
  const draftText = await draftPage.text();
  assert(draftPage.status === 404, `draft page status ${draftPage.status}`);
  assert(!draftText.includes(titleC), "draft page leaked the title");

  for (const slug of [slugA, slugB, slugC]) {
    const removed = await fetch(`${base}/api/notes/${slug}`, { method: "DELETE", headers: { cookie } });
    assert(removed.ok, `cleanup ${slug} failed: ${removed.status}`);
  }
  console.log("phase 2 http checks passed");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
