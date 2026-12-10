import assert from "node:assert/strict";
import { after, test } from "node:test";
import { buildDirectory } from "@/lib/directory";
import { closeDb } from "../db";
import { getEnv } from "../env";
import { saveAsset, getAssetByStoredName } from "./assets";
import { createNote, deleteNote, getNoteBySlug, listDirectory, listPublished, setPublished } from "./notes";
import { findUserByEmail } from "./users";

const slug = `visibility-${Date.now()}`;
const title = `私有草稿 ${slug}`;

after(async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  if (ownerUser) {
    const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
    await deleteNote(owner, slug).catch(() => undefined);
  }
  await closeDb();
});

test("drafts stay invisible until published", async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  assert.ok(ownerUser, "run npm run db:seed first");
  const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
  const visitor = { role: "visitor" as const };

  await createNote(owner, { title, slug, content: "不要出现在首页 [[不存在的私密稿]]", domainId: null });
  assert.equal(await getNoteBySlug(visitor, slug), null);
  assert.equal((await listPublished(visitor)).some((note) => note.slug === slug), false);

  const hidden = await listDirectory(visitor);
  const built = buildDirectory(hidden.domains, hidden.notes);
  const visible = JSON.stringify(built);
  assert.equal(visible.includes(title), false);
  assert.equal(visible.includes(slug), false);

  const owned = await getNoteBySlug(owner, slug);
  assert.equal(owned?.title, title);
  assert.equal(owned?.excerpt.includes("不存在的私密稿"), false);

  await setPublished(owner, slug, true);
  const listed = await listPublished(visitor);
  const pub = listed.find((note) => note.slug === slug);
  assert.ok(pub);
  assert.equal(pub.excerpt.includes("不存在的私密稿"), false);
  const shown = await getNoteBySlug(visitor, slug);
  assert.equal(shown?.status, "published");
  assert.ok(shown?.publishedAt);

  const firstPublishedAt = shown?.publishedAt?.getTime();
  await setPublished(owner, slug, false);
  await setPublished(owner, slug, true);
  const again = await getNoteBySlug(owner, slug);
  assert.equal(again?.publishedAt?.getTime(), firstPublishedAt);
});

test("unattached and draft assets are hidden from visitors", async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  assert.ok(ownerUser, "run npm run db:seed first");
  const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
  const visitor = { role: "visitor" as const };
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const file = new File([png], "dot.png", { type: "image/png" });
  const asset = await saveAsset(owner, file, null);
  assert.ok(await getAssetByStoredName(owner, asset.storedName));
  assert.equal(await getAssetByStoredName(visitor, asset.storedName), null);
});
