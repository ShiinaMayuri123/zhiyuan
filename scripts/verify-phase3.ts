import { randomBytes } from "node:crypto";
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

function errorText(value: unknown): string {
  if (value && typeof value === "object" && "error" in value && typeof value.error === "string") return value.error;
  return "";
}

type Citation = { slug?: string; title?: string };

async function ask(cookie: string, message: string): Promise<{ status: number; text: string; citations: Citation[]; error: string }> {
  const response = await fetch(`${base}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ message }),
  });
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("text/event-stream")) {
    return { status: response.status, text: "", citations: [], error: errorText(await readJson(response)) };
  }
  const raw = await response.text();
  let text = "";
  let citations: Citation[] = [];
  for (const block of raw.split("\n\n")) {
    let event = "message";
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length === 0) continue;
    const data: unknown = JSON.parse(dataLines.join("\n"));
    if (event === "token" && data && typeof data === "object" && "text" in data && typeof data.text === "string") text += data.text;
    if (event === "meta" && data && typeof data === "object" && "citations" in data && Array.isArray(data.citations)) {
      citations = data.citations.filter((item): item is Citation => !!item && typeof item === "object");
    }
    if (event === "error" && data && typeof data === "object" && "message" in data && typeof data.message === "string") {
      return { status: response.status, text, citations, error: data.message };
    }
  }
  return { status: response.status, text, citations, error: "" };
}

async function rpc(key: string, body: unknown, accept = "application/json"): Promise<{ status: number; body: unknown; raw: string }> {
  const response = await fetch(`${base}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept, authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  return { status: response.status, body: parsed, raw };
}

function toolText(value: unknown): string {
  if (!value || typeof value !== "object" || !("result" in value)) return "";
  const result = value.result;
  if (!result || typeof result !== "object" || !("content" in result) || !Array.isArray(result.content)) return "";
  const first: unknown = result.content[0];
  if (!first || typeof first !== "object" || !("text" in first) || typeof first.text !== "string") return "";
  return first.text;
}

async function main(): Promise<void> {
  const env = getEnv();
  const stamp = Date.now().toString(36);
  const secret = `石榴石91-${stamp}`;
  const draftTitle = `私密口令 ${stamp}`;
  const draftSlug = `p3-http-draft-${stamp}`;
  const publicTitle = `公开红茶 ${stamp}`;
  const publicSlug = `p3-http-public-${stamp}`;
  const password = randomBytes(12).toString("hex");

  const home = await fetch(`${base}/`);
  const homeHtml = await home.text();
  assert(home.ok, `home status ${home.status}`);
  assert(!homeHtml.includes('href="/ai"') && !homeHtml.includes('data-nav="ai"'), "visitor home shows the AI entry");

  const aiPage = await fetch(`${base}/ai`, { redirect: "manual" });
  const location = aiPage.headers.get("location") ?? "";
  const aiHtml = aiPage.status === 200 ? await aiPage.text() : "";
  const redirected =
    (aiPage.status === 307 || aiPage.status === 302 || aiPage.status === 303) && location.includes("/login");
  const metaRedirect = aiHtml.includes("/login?next=/ai") || aiHtml.includes("/login?next=%2Fai");
  assert(redirected || metaRedirect, `ai page status ${aiPage.status} location ${location}`);
  assert(!aiHtml.includes("向知识库提问"), "visitor saw the chat composer");

  const anonymous = await fetch(`${base}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "你好" }),
  });
  assert(anonymous.status === 401, `anonymous chat status ${anonymous.status}`);

  const adminAnonymous = await fetch(`${base}/api/admin/access`);
  assert(adminAnonymous.status === 401, `anonymous admin status ${adminAnonymous.status}`);

  const mcpAnonymous = await rpc("not-a-key", { jsonrpc: "2.0", id: 1, method: "ping" });
  assert(mcpAnonymous.status === 401, `bad mcp key status ${mcpAnonymous.status}`);

  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: env.OWNER_EMAIL, password: env.OWNER_PASSWORD }),
  });
  assert(login.ok, `owner login failed: ${login.status}`);
  const ownerCookie = cookieHeader(login);

  async function ownerPost(url: string, body: unknown): Promise<unknown> {
    const response = await fetch(`${base}${url}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: ownerCookie },
      body: JSON.stringify(body),
    });
    const payload = await readJson(response);
    assert(response.ok, `${url} failed ${response.status} ${errorText(payload)}`);
    return payload;
  }

  const invitePayload = await ownerPost("/api/admin/invites", { maxUses: 3, expiresInDays: 2 });
  const inviteCode =
    invitePayload && typeof invitePayload === "object" && "invite" in invitePayload &&
    invitePayload.invite && typeof invitePayload.invite === "object" && "code" in invitePayload.invite &&
    typeof invitePayload.invite.code === "string"
      ? invitePayload.invite.code
      : "";
  assert(inviteCode.length > 10, "invite code missing");

  const memberEmail = `p3-http-member-${stamp}@example.com`;
  const registered = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: memberEmail, password, name: "受邀成员", inviteCode }),
  });
  assert(registered.ok, `register failed ${registered.status} ${errorText(await readJson(registered))}`);
  const memberCookie = cookieHeader(registered);

  const memberAdmin = await fetch(`${base}/api/admin/access`, { headers: { cookie: memberCookie } });
  assert(memberAdmin.status === 403, `member admin status ${memberAdmin.status}`);

  const pendingEmail = `p3-http-pending-${stamp}@example.com`;
  const pending = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: pendingEmail, password, name: "申请人", applyReason: "想使用站内问答" }),
  });
  const pendingBody = await readJson(pending);
  assert(pending.ok, `pending register failed ${pending.status}`);
  assert(pendingBody && typeof pendingBody === "object" && "status" in pendingBody && pendingBody.status === "pending", "pending status missing");
  const pendingLogin = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: pendingEmail, password }),
  });
  assert(pendingLogin.status === 403, `pending login status ${pendingLogin.status}`);
  assert((errorText(await readJson(pendingLogin)) || "").includes("审核"), "pending login message missing");

  await ownerPost("/api/notes", {
    title: draftTitle,
    slug: draftSlug,
    content: `这是私密草稿。青鸾口令是${secret}。`,
    domainId: null,
  });
  await ownerPost("/api/notes", {
    title: publicTitle,
    slug: publicSlug,
    content: "公开笔记只谈红茶。",
    domainId: null,
  });
  await ownerPost(`/api/notes/${publicSlug}/publish`, { published: true });

  let ownerAnswer = "";
  let ownerCitations: Citation[] = [];
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const result = await ask(ownerCookie, "青鸾口令是什么？");
    assert(result.status === 200, `owner chat ${result.status} ${result.error}`);
    assert(result.error === "", `owner chat error ${result.error}`);
    ownerAnswer = result.text;
    ownerCitations = result.citations;
    if (ownerAnswer.includes(secret)) break;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  assert(ownerAnswer.includes(secret), "owner answer missed the private fact");
  assert(ownerCitations.some((item) => item.slug === draftSlug), "owner citation missing the draft");

  const memberAnswer = await ask(memberCookie, "青鸾口令是什么？");
  assert(memberAnswer.status === 200, `member chat ${memberAnswer.status} ${memberAnswer.error}`);
  const memberPayload = `${memberAnswer.text}\n${JSON.stringify(memberAnswer.citations)}`;
  assert(!memberPayload.includes(secret), "member answer revealed the private fact");
  assert(!memberPayload.includes(draftSlug), "member answer revealed the private slug");
  assert(memberAnswer.text.includes("当前知识库未记录该内容") || !memberAnswer.text.includes(secret), "member answer was not grounded");

  const quotaEmail = `p3-http-quota-${stamp}@example.com`;
  const quotaRegister = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: quotaEmail, password, name: "配额成员", inviteCode }),
  });
  assert(quotaRegister.ok, `quota register failed ${quotaRegister.status}`);
  const quotaCookie = cookieHeader(quotaRegister);
  const access = await fetch(`${base}/api/admin/access`, { headers: { cookie: ownerCookie } });
  const accessBody: unknown = await readJson(access);
  assert(access.ok && accessBody && typeof accessBody === "object" && "users" in accessBody && Array.isArray(accessBody.users), "access list failed");
  const quotaUser = accessBody.users.find((item: unknown) => item && typeof item === "object" && "email" in item && item.email === quotaEmail);
  assert(quotaUser && typeof quotaUser === "object" && "id" in quotaUser && typeof quotaUser.id === "string", "quota user missing");
  const patched = await fetch(`${base}/api/admin/users/${quotaUser.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: ownerCookie },
    body: JSON.stringify({ dailyAiQuota: 1 }),
  });
  assert(patched.ok, `quota patch ${patched.status}`);
  const first = await ask(quotaCookie, "红茶是什么？");
  assert(first.status === 200, `first quota question ${first.status} ${first.error}`);
  const second = await ask(quotaCookie, "再问一次红茶");
  assert(second.status === 429, `second quota question ${second.status}`);
  assert(second.error.includes("明天"), `quota message ${second.error}`);

  const keyPayload = await ownerPost("/api/admin/api-keys", { name: `verify-${stamp}`, scope: "read_write_draft" });
  const apiKey =
    keyPayload && typeof keyPayload === "object" && "apiKey" in keyPayload &&
    keyPayload.apiKey && typeof keyPayload.apiKey === "object" && "plaintext" in keyPayload.apiKey &&
    typeof keyPayload.apiKey.plaintext === "string"
      ? keyPayload.apiKey.plaintext
      : "";
  assert(apiKey.startsWith("kb_live_"), "api key was not returned once");

  const listed = await rpc(apiKey, {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "list_notes", arguments: { status: "draft" } },
  });
  assert(listed.status === 200, `list_notes ${listed.status}`);
  assert(toolText(listed.body).includes(draftSlug), "list_notes missed the draft");

  const found = await rpc(apiKey, {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "search_notes", arguments: { query: secret } },
  });
  assert(found.status === 200 && toolText(found.body).includes(draftSlug), "search_notes missed the private note");

  const full = await rpc(apiKey, {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "get_note", arguments: { slug: draftSlug } },
  });
  assert(toolText(full.body).includes(secret), "get_note missed the private fact");

  const sse = await rpc(apiKey, { jsonrpc: "2.0", id: 4, method: "tools/list" }, "text/event-stream");
  assert(sse.status === 200, `sse status ${sse.status}`);
  assert(sse.raw.includes("event: message"), "sse response missing event");
  assert(sse.raw.includes("search_notes"), "sse tool list missing search_notes");

  const created = await rpc(apiKey, {
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: {
      name: "create_draft",
      arguments: { title: `远程草稿 ${stamp}`, content: "由 MCP 写入", is_published: true, published: true },
    },
  });
  const createdText = toolText(created.body);
  const createdBody: unknown = JSON.parse(createdText);
  assert(createdBody && typeof createdBody === "object" && "slug" in createdBody && typeof createdBody.slug === "string", "create_draft slug missing");
  assert(createdBody && typeof createdBody === "object" && "status" in createdBody && createdBody.status === "draft", "create_draft status was not draft");
  const createdSlug = createdBody.slug;
  const owned = await fetch(`${base}/api/notes/${encodeURIComponent(createdSlug)}`, { headers: { cookie: ownerCookie } });
  const ownedBody: unknown = await readJson(owned);
  assert(owned.ok, `owner get draft ${owned.status}`);
  const note = ownedBody && typeof ownedBody === "object" && "note" in ownedBody ? ownedBody.note : null;
  assert(note && typeof note === "object" && "status" in note && note.status === "draft", "stored draft was published");
  const hidden = await fetch(`${base}/raw/${encodeURIComponent(createdSlug)}.md`);
  assert(hidden.status === 404, `mcp draft raw status ${hidden.status}`);
  const visitorHome = await fetch(`${base}/`);
  const visitorHtml = await visitorHome.text();
  assert(!visitorHtml.includes(`远程草稿 ${stamp}`), "home listed the mcp draft");

  const readOnlyPayload = await ownerPost("/api/admin/api-keys", { name: `readonly-${stamp}`, scope: "read_only" });
  const readOnlyKey =
    readOnlyPayload && typeof readOnlyPayload === "object" && "apiKey" in readOnlyPayload &&
    readOnlyPayload.apiKey && typeof readOnlyPayload.apiKey === "object" && "plaintext" in readOnlyPayload.apiKey &&
    typeof readOnlyPayload.apiKey.plaintext === "string"
      ? readOnlyPayload.apiKey.plaintext
      : "";
  const deniedDraft = await rpc(readOnlyKey, {
    jsonrpc: "2.0",
    id: 6,
    method: "tools/call",
    params: { name: "create_draft", arguments: { title: `不该出现 ${stamp}`, is_published: true } },
  });
  assert(toolText(deniedDraft.body).includes("只能读取"), "read-only key created a draft");

  await fetch(`${base}/api/notes/${encodeURIComponent(createdSlug)}`, { method: "DELETE", headers: { cookie: ownerCookie } });
  await fetch(`${base}/api/notes/${encodeURIComponent(draftSlug)}`, { method: "DELETE", headers: { cookie: ownerCookie } });
  await fetch(`${base}/api/notes/${encodeURIComponent(publicSlug)}`, { method: "DELETE", headers: { cookie: ownerCookie } });
  console.log("phase 3 verification passed");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "verification failed");
  process.exit(1);
});
