import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getEnv } from "../src/server/env";

const exec = promisify(execFile);
const base = process.env.BASE_URL ?? "http://127.0.0.1:43123";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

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
  const email = env.OWNER_EMAIL;
  const password = env.OWNER_PASSWORD;
  const stamp = Date.now().toString(36);
  const slug = `yan-shou-${stamp}`;
  const title = `验收 ${stamp}`;
  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert(login.ok, `login failed: ${login.status}`);
  const cookie = cookieHeader(login);

  const created = await fetch(`${base}/api/notes`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({
      title,
      slug,
      domainId: null,
      content: ["## 小节", "", "正文。", "", "```ts", "const answer = 42;", "```", "", "```mermaid", "graph TD", "  草稿 --> 发布", "```", ""].join("\n"),
    }),
  });
  assert(created.status === 201, `create failed: ${created.status} ${JSON.stringify(await readJson(created))}`);

  const hidden = await fetch(`${base}/notes/${slug}`);
  assert(hidden.status === 404, `draft URL status ${hidden.status}, expected 404`);
  const hiddenText = await hidden.text();
  assert(!hiddenText.includes(title), "draft response leaked the title");

  const homeHidden = await fetch(`${base}/`);
  const directoryHidden = await fetch(`${base}/directory`);
  assert(homeHidden.ok && directoryHidden.ok, "public pages failed");
  const homeHiddenText = await homeHidden.text();
  const directoryHiddenText = await directoryHidden.text();
  assert(!homeHiddenText.includes(title), "homepage listed a draft");
  assert(!directoryHiddenText.includes(title), "directory listed a draft");

  const file = new File([png], "dot.png", { type: "image/png" });
  const body = new FormData();
  body.set("file", file);
  const uploaded = await fetch(`${base}/api/assets`, { method: "POST", headers: { cookie }, body });
  const uploadedJson: unknown = await readJson(uploaded);
  assert(uploaded.status === 201, `upload failed: ${uploaded.status}`);
  assert(
    uploadedJson && typeof uploadedJson === "object" && "url" in uploadedJson && typeof uploadedJson.url === "string",
    "upload response missing url",
  );
  const imageUrl = uploadedJson.url;

  const patched = await fetch(`${base}/api/notes/${slug}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({
      title,
      slug,
      domainId: null,
      content: ["保存后的正文。", "", `![点](${imageUrl})`, "", "```ts", "const answer = 42;", "```", "", "```mermaid", "graph TD", "  草稿 --> 发布", "```", ""].join("\n"),
    }),
  });
  assert(patched.ok, `save failed: ${patched.status}`);
  const reread = await fetch(`${base}/api/notes/${slug}`, { headers: { cookie } });
  const rereadJson: unknown = await readJson(reread);
  assert(
    rereadJson &&
      typeof rereadJson === "object" &&
      "note" in rereadJson &&
      rereadJson.note &&
      typeof rereadJson.note === "object" &&
      "content" in rereadJson.note &&
      typeof rereadJson.note.content === "string" &&
      rereadJson.note.content.includes(imageUrl),
    "saved note lost the image",
  );

  const published = await fetch(`${base}/api/notes/${slug}/publish`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ published: true }),
  });
  assert(published.ok, `publish failed: ${published.status}`);

  const home = await fetch(`${base}/`);
  const directory = await fetch(`${base}/directory`);
  const article = await fetch(`${base}/notes/${slug}`);
  const homeText = await home.text();
  const directoryText = await directory.text();
  const articleText = await article.text();
  assert(home.ok && homeText.includes(title), "homepage did not show the published note");
  assert(directory.ok && directoryText.includes(title), "directory did not show the published note");
  assert(article.status === 200, `published article status ${article.status}`);
  assert(articleText.includes("hljs"), "code block was not highlighted");
  assert(articleText.includes("mermaid"), "mermaid block missing");
  assert(articleText.includes(imageUrl), "article missing image");

  const image = await fetch(`${base}${imageUrl}`);
  assert(image.ok && image.headers.get("content-type") === "image/png", "image was not served");

  const backup = await exec("npm", ["run", "backup"], { cwd: process.cwd() });
  const output = `${backup.stdout}\n${backup.stderr}`;
  assert(output.includes("offsite sync skipped: no remote configured"), output);
  const packageLine = output.split("\n").find((line) => line.startsWith("backup package: "));
  assert(packageLine, "backup did not print a package path");
  const archive = packageLine.slice("backup package: ".length).trim();
  const listing = await exec("tar", ["-tzf", archive]);
  const names = listing.stdout;
  assert(names.includes("database.dump"), "package missing database.dump");
  assert(names.includes(`notes/${slug}.md`), "package missing markdown export");
  assert(names.includes(`uploads/${imageUrl.split("/").pop()}`), "package missing upload");
  console.log(`dod http checks passed for ${title}`);
  console.log(packageLine);
  console.log(output.includes("offsite sync skipped: no remote configured") ? "offsite sync skipped: no remote configured" : "");

  const removed = await fetch(`${base}/api/notes/${slug}`, { method: "DELETE", headers: { cookie } });
  assert(removed.ok, `cleanup failed: ${removed.status}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
