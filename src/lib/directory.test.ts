import assert from "node:assert/strict";
import test from "node:test";
import { buildDirectory, type DirectoryDomain, type DirectoryNote } from "./directory";

test("nests domains and leaves unknown notes uncategorized", () => {
  const domains: DirectoryDomain[] = [
    { id: "a", name: "技术", slug: "tech", description: "", parentId: null, sortOrder: 0, colorHex: "#3B82F6" },
    { id: "b", name: "前端", slug: "fe", description: "", parentId: "a", sortOrder: 0, colorHex: "#8D3A2C" },
  ];
  const notes: DirectoryNote[] = [
    { title: "组件", slug: "components", domainId: "b" },
    { title: "散记", slug: "loose", domainId: null },
  ];
  const built = buildDirectory(domains, notes);
  assert.equal(built.tree[0]?.name, "技术");
  assert.equal(built.tree[0]?.children[0]?.name, "前端");
  assert.equal(built.tree[0]?.children[0]?.notes[0]?.slug, "components");
  assert.deepEqual(
    built.uncategorized.map((note) => note.slug),
    ["loose"],
  );
});
