import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { closeDb } from "../db";
import { getEnv } from "../env";
import { llmsIndex, rawMarkdown } from "../llms";
import { invalidatePublicTextCache } from "../public-text-cache";
import { renderNoteContent } from "../services/render-note";
import { getGlobalGraph, getNoteGraph } from "./graph";
import { createNote, deleteNote, setPublished, updateNote } from "./notes";
import { findUserByEmail } from "./users";

const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const titleA = `文章 A ${stamp}`;
const titleB = `文章 B ${stamp}`;
const titleC = `私密草稿 C ${stamp}`;
const titleCode = `代码里的标题 ${stamp}`;
const slugA = `a-${stamp}`;
const slugB = `b-${stamp}`;
const slugC = `c-${stamp}`;
const slugCode = `code-${stamp}`;
const origin = "http://phase2.test";

after(async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  if (ownerUser) {
    const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
    for (const slug of [slugA, slugB, slugC, slugCode]) {
      await deleteNote(owner, slug).catch(() => undefined);
    }
  }
  invalidatePublicTextCache();
  await closeDb();
});

describe("wikilink privacy", { concurrency: 1 }, () => {
  test("repairs links and hides unpublished notes from visitors", async () => {
    const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
    assert.ok(ownerUser, "run npm run db:seed first");
    const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
    const visitor = { role: "visitor" as const };
    invalidatePublicTextCache();

    const contentA = [`见 [[${titleB}]] 与 [[${titleC}]]。`, "", "```", `[[${titleCode}]]`, "```", ""].join("\n");
    await createNote(owner, { title: titleA, slug: slugA, content: contentA, domainId: null });
    await setPublished(owner, slugA, true);

    const before = await getNoteGraph(visitor, (await getGlobalGraph(visitor)).nodes.find((node) => node.slug === slugA)?.id ?? "");
    assert.equal(before?.graph.nodes.some((node) => node.slug === slugB), false);

    await createNote(owner, { title: titleB, slug: slugB, content: "B 的正文。", domainId: null });
    await setPublished(owner, slugB, true);
    await createNote(owner, { title: titleCode, slug: slugCode, content: "代码标题不该连上。", domainId: null });
    await setPublished(owner, slugCode, true);
    await createNote(owner, { title: titleC, slug: slugC, content: "只有主人该看到的句子。", domainId: null });

    const publishedA = (await getGlobalGraph(visitor)).nodes.find((node) => node.slug === slugA);
    assert.ok(publishedA);
    const localVisitor = await getNoteGraph(visitor, publishedA.id);
    assert.ok(localVisitor);
    assert.equal(localVisitor.graph.nodes.some((node) => node.slug === slugB), true);
    assert.equal(localVisitor.graph.nodes.some((node) => node.slug === slugC), false);
    assert.equal(localVisitor.graph.nodes.some((node) => node.slug === slugCode), false);
    assert.equal(JSON.stringify(localVisitor).includes(slugC), false);
    assert.equal(JSON.stringify(localVisitor).includes("只有主人该看到的句子"), false);

    const localB = await getNoteGraph(visitor, (await getGlobalGraph(visitor)).nodes.find((node) => node.slug === slugB)?.id ?? "");
    assert.equal(localB?.backlinks.some((item) => item.slug === slugA), true);

    const globalVisitor = await getGlobalGraph(visitor);
    assert.equal(globalVisitor.nodes.some((node) => node.slug === slugC || node.title === titleC), false);
    const idA = globalVisitor.nodes.find((node) => node.slug === slugA)?.id;
    const idB = globalVisitor.nodes.find((node) => node.slug === slugB)?.id;
    assert.ok(idA && idB);
    assert.equal(
      globalVisitor.links.some((link) => (link.source === idA && link.target === idB) || (link.source === idB && link.target === idA)),
      true,
    );
    const idCode = globalVisitor.nodes.find((node) => node.slug === slugCode)?.id;
    assert.ok(idCode);
    assert.equal(
      globalVisitor.links.some((link) => link.source === idA && link.target === idCode),
      false,
    );

    const ownerGraph = await getGlobalGraph(owner);
    assert.equal(ownerGraph.nodes.some((node) => node.slug === slugC), true);

    const indexBefore = await llmsIndex(origin);
    assert.match(indexBefore, new RegExp(`/raw/${slugB}\\.md`));
    assert.equal(indexBefore.includes("私密草稿 C"), false);
    assert.equal(indexBefore.includes(titleC), false);
    assert.equal(indexBefore.includes(slugC), false);
    assert.equal(indexBefore.includes("<html"), false);

    const rawB = await rawMarkdown(slugB);
    assert.ok(rawB);
    assert.match(rawB, /^---\n/);
    assert.match(rawB, /B 的正文。/);
    assert.equal(rawB.includes("<html"), false);
    assert.equal(await rawMarkdown(slugC), null);

    const rendered = await renderNoteContent(visitor, contentA);
    assert.match(rendered.html, new RegExp(`href="/notes/${slugB}"`));
    assert.equal(rendered.html.includes(slugC), false);
    assert.equal(rendered.html.includes(`/notes/${slugCode}`), false);
    assert.match(rendered.html, new RegExp(titleC));

    await setPublished(owner, slugC, true);
    const indexAfter = await llmsIndex(origin);
    assert.match(indexAfter, new RegExp(`/raw/${slugC}\\.md`));

    await updateNote(owner, slugA, { title: titleA, slug: slugA, content: `只留下 [[${titleB}]]。`, domainId: null });
    const afterEdit = await getNoteGraph(visitor, publishedA.id);
    assert.equal(afterEdit?.graph.nodes.some((node) => node.slug === slugC), false);
    assert.equal(afterEdit?.graph.nodes.some((node) => node.slug === slugB), true);
  });
});
