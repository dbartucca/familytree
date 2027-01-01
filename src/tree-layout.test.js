import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server;
let buildWeb;
let descendantArrowX;
before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom" });
  ({ buildWeb, descendantArrowX } = await server.ssrLoadModule("/src/ancestor-web.jsx"));
});
after(async () => { await server?.close(); });

function fixture() {
  const people = [
    { id: "father" }, { id: "mother" }, { id: "other-parent" },
    { id: "older", birth_year: "1980", father_id: "father", mother_id: "mother" },
    { id: "focus", birth_year: "1985", father_id: "father", mother_id: "mother" },
    { id: "younger", birth_year: "1990", father_id: "father", mother_id: "mother" },
    { id: "half", birth_year: "1995", father_id: "father", mother_id: "other-parent" },
    { id: "older-spouse" }, { id: "focus-spouse" }, { id: "younger-spouse" },
    { id: "older-child", father_id: "older", mother_id: "older-spouse" },
    { id: "focus-child", father_id: "focus", mother_id: "focus-spouse" },
    { id: "half-child", father_id: "half" },
  ];
  const byId = new Map(people.map((person) => [person.id, person]));
  const marriages = [
    { husband: "older", wife: "older-spouse" },
    { husband: "focus", wife: "focus-spouse" },
    { husband: "younger", wife: "younger-spouse" },
  ];
  return { byId, marriages };
}

test("siblings connect to their actual parents in birth order, without their descendants", () => {
  const { byId, marriages } = fixture();
  for (const showSpouses of [false, true]) {
    const web = buildWeb(byId.get("focus"), byId, marriages, 3, 3, true, showSpouses);
    const row = web.rows[web.aboveGenerations].slice().sort((a, b) => a.x - b.x);
    const node = (id) => row.find((item) => item.person.id === id);
    assert.deepEqual(row.filter((item) => ["root", "sibling"].includes(item.kind)).map((item) => item.person.id),
      ["older", "focus", "younger", "half"]);
    assert.ok(row.every((item, index) => !index || item.x - row[index - 1].x >= 154));
    const family = web.families.find((item) => item.key === "focus.parents");
    assert.equal((family.parent.x + family.partner.x) / 2, node("focus").x);
    assert.deepEqual(new Set(family.children.map((item) => item.person.id)), new Set(["focus", "older", "younger"]));
    const halfFamily = web.families.find((item) => item.key === "sibling.half.parent");
    assert.equal(halfFamily.parent.person.id, "father");
    assert.equal(halfFamily.partner, null);
    assert.equal(node("older").hasMoreDescendants, true);
    assert.equal(node("younger").hasMoreDescendants, false);
    assert.equal(node("half").hasMoreDescendants, true);
    assert.ok(web.rows.flat().some((item) => item.person.id === "focus-child"));
    assert.ok(!web.rows.flat().some((item) => ["older-child", "half-child"].includes(item.person.id)));
    if (showSpouses) {
      assert.ok(node("older").x < node("older-spouse").x && node("older-spouse").x < node("focus").x);
      assert.ok(node("younger").x < node("younger-spouse").x && node("younger-spouse").x < node("half").x);
    }
  }
});

test("siblings remain visible without parents and indicate hidden children", () => {
  const { byId, marriages } = fixture();
  const web = buildWeb(byId.get("focus"), byId, marriages, 0, 0, true, true);
  const row = web.rows[0];
  assert.ok(row.find((node) => node.person.id === "older").hasMoreDescendants);
  assert.ok(!web.families.some((family) => family.key === "focus.parents"));
  assert.ok(!web.rows.flat().some((node) => node.person.id === "older-child"));
});

test("descendant arrows sit between connected spouses, or below an unaccompanied person", () => {
  const { byId, marriages } = fixture();
  byId.set("child-spouse", { id: "child-spouse" });
  byId.set("grandchild", { id: "grandchild", father_id: "focus-child", mother_id: "child-spouse" });
  marriages.push({ husband: "focus-child", wife: "child-spouse" });

  for (const showSpouses of [false, true]) {
    const web = buildWeb(byId.get("focus"), byId, marriages, 1, 1, true, showSpouses);
    const node = (id) => web.rows.flat().find((item) => item.person.id === id);
    for (const [id, spouseId] of [["older", "older-spouse"], ["focus-child", "child-spouse"]]) {
      const person = node(id);
      assert.equal(person.hasMoreDescendants, true);
      assert.equal(descendantArrowX(person, web),
        showSpouses ? (person.x + node(spouseId).x) / 2 : person.x);
    }
    assert.equal(descendantArrowX(node("half"), web), node("half").x);
  }
});

test("descendant arrows use the nearest connected partner", () => {
  const node = { x: 100, person: { id: "person" } };
  const near = { x: 200, person: { id: "near" } };
  const far = { x: 400, person: { id: "far" } };
  const web = {
    spouseLinks: [{ from: node, to: far }, { from: near, to: node }],
    families: [],
    rows: [[node, near, far]],
    spousesByPerson: new Map(),
  };
  assert.equal(descendantArrowX(node, web), 150);
  assert.equal(descendantArrowX(node, {
    spouseLinks: [],
    families: [{ parent: node, partner: near }],
    rows: [[node, near]],
    spousesByPerson: new Map(),
  }), 150);
  assert.equal(descendantArrowX(node, {
    spouseLinks: [],
    families: [],
    rows: [[node, near]],
    spousesByPerson: new Map([["person", new Set(["near"])]]),
  }), 150);
});
