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

test("visible partners show an ancestor arrow only when a parent is recorded", () => {
  const people = [
    { id: "root", father_id: "ancestor" }, { id: "ancestor" },
    { id: "ancestor-spouse", father_id: "partner-parent" },
    { id: "root-partner", father_id: "partner-parent" },
    { id: "partner-parent" }, { id: "child", father_id: "root", mother_id: "root-partner" },
    { id: "child-partner", mother_id: "partner-parent" },
    { id: "grandchild", father_id: "child", mother_id: "child-partner" },
    { id: "extra-partner", father_id: "missing" },
  ];
  const marriages = [
    { husband: "root", wife: "extra-partner" },
    { husband: "ancestor", wife: "ancestor-spouse" },
  ];
  const byId = new Map(people.map((person) => [person.id, person]));
  for (const showSpouses of [false, true]) {
    const web = buildWeb(byId.get("root"), byId, marriages, 3, 2, false, showSpouses);
    const nodes = web.rows.flat();
    assert.equal(nodes.find((node) => node.person.id === "root-partner").hasMoreAncestors, true);
    assert.equal(nodes.find((node) => node.person.id === "child-partner").hasMoreAncestors, true);
    if (showSpouses) {
      assert.equal(nodes.find((node) => node.person.id === "extra-partner").hasMoreAncestors, false);
      assert.equal(nodes.find((node) => node.person.id === "ancestor-spouse").hasMoreAncestors, true);
    }
    assert.equal(nodes.find((node) => node.person.id === "root").hasMoreAncestors, false);
  }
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

test("descendant branches reserve space for partners and all generations", () => {
  const people = [
    { id: "root" }, { id: "root-partner" },
    { id: "a", father_id: "root", mother_id: "root-partner", birth_year: "1950" },
    { id: "b", father_id: "root", mother_id: "root-partner", birth_year: "1951" },
    { id: "ap" }, { id: "bp" }, { id: "a1p" }, { id: "b1p" },
    { id: "a1", father_id: "a", mother_id: "ap", birth_year: "1970" },
    { id: "a2", father_id: "a", mother_id: "ap", birth_year: "1971" },
    { id: "b1", father_id: "b", mother_id: "bp", birth_year: "1972" },
    { id: "b2", father_id: "b", mother_id: "bp", birth_year: "1973" },
    { id: "a11", father_id: "a1", mother_id: "a1p" },
    { id: "a21", father_id: "a2" },
    { id: "b11", father_id: "b1", mother_id: "b1p" },
    { id: "b21", father_id: "b2" },
  ];
  const byId = new Map(people.map((person) => [person.id, person]));
  for (const showSpouses of [false, true]) {
    const web = buildWeb(byId.get("root"), byId, [], 0, 3, false, showSpouses);
    for (const row of web.rows) {
      const sorted = row.slice().sort((a, b) => a.x - b.x);
      for (let i = 1; i < sorted.length; i += 1) {
        assert.ok(sorted[i].x - sorted[i - 1].x >= 154,
          `${sorted[i - 1].person.id} overlaps ${sorted[i].person.id}`);
      }
    }
  }
});

test("separate families in adjacent branches do not overlap", () => {
  const people = [{ id: "0" }];
  const addChildren = (parent, partner, count, shared) => {
    if (shared.length) people.push({ id: partner });
    for (let i = 0; i < count; i += 1) {
      people.push({
        id: `${parent}-${i}`, father_id: parent, birth_year: String(1900 + i),
        mother_id: shared.includes(i) ? partner : "",
      });
    }
  };
  addChildren("0", "p0", 3, [0, 2]);
  addChildren("0-0", "p1", 1, [0]);
  addChildren("0-1", "p2", 3, [0, 2]);
  addChildren("0-2", "p3", 3, [0, 2]);
  addChildren("0-0-0", "p4", 1, [0]);
  addChildren("0-1-0", "p5", 3, [0, 2]);
  addChildren("0-1-1", "p6", 1, [0]);
  addChildren("0-1-2", "p7", 2, [0]);
  for (const id of ["0-2-0", "0-2-1", "0-2-2"]) addChildren(id, "", 1, []);
  const byId = new Map(people.map((person) => [person.id, person]));
  for (const showSpouses of [false, true]) {
    const web = buildWeb(byId.get("0"), byId, [], 0, 3, false, showSpouses);
    for (const row of web.rows) {
      const sorted = row.slice().sort((a, b) => a.x - b.x);
      for (let i = 1; i < sorted.length; i += 1) {
        assert.ok(sorted[i].x - sorted[i - 1].x >= 154,
          `${sorted[i - 1].person.id} overlaps ${sorted[i].person.id}`);
      }
    }
  }
});

test("spouse insertion keeps great-grandchildren centered beneath their parents", () => {
  const people = [
    { id: "root" }, { id: "root-spouse" },
    { id: "a", father_id: "root", mother_id: "root-spouse", birth_year: "1950" },
    { id: "b", father_id: "root", mother_id: "root-spouse", birth_year: "1951" },
    { id: "a-spouse" }, { id: "b-spouse" },
    { id: "a1", father_id: "a", mother_id: "a-spouse" },
    { id: "b1", father_id: "b", mother_id: "b-spouse" },
    { id: "a1-spouse" }, { id: "b1-spouse" },
    { id: "a11", father_id: "a1", mother_id: "a1-spouse", birth_year: "2000" },
    { id: "a12", father_id: "a1", mother_id: "a1-spouse", birth_year: "2001" },
    { id: "b11", father_id: "b1", mother_id: "b1-spouse", birth_year: "2000" },
    { id: "b12", father_id: "b1", mother_id: "b1-spouse", birth_year: "2001" },
    { id: "a11-spouse" }, { id: "a12-spouse" },
  ];
  const marriages = [
    { husband: "a11", wife: "a11-spouse" },
    { husband: "a12", wife: "a12-spouse" },
  ];
  const byId = new Map(people.map((person) => [person.id, person]));
  for (const showSpouses of [false, true]) {
    const web = buildWeb(byId.get("root"), byId, marriages, 0, 3, true, showSpouses);
    for (const id of ["a1", "b1"]) {
      const family = web.families.find((item) => item.parent.person.id === id);
      assert.equal((family.children[0].x + family.children[1].x) / 2,
        (family.parent.x + family.partner.x) / 2);
    }
    for (const row of web.rows) {
      const ordered = row.slice().sort((a, b) => a.x - b.x);
      for (let i = 1; i < ordered.length; i += 1) {
        assert.ok(ordered[i].x - ordered[i - 1].x >= 154);
      }
    }
  }
});

test("recentering a focused person with siblings keeps their children below the couple", () => {
  const { byId, marriages } = fixture();
  const web = buildWeb(byId.get("focus"), byId, marriages, 1, 1, true, true);
  const family = web.families.find((item) => item.parent.person.id === "focus");
  assert.equal(family.children[0].x, (family.parent.x + family.partner.x) / 2);
});
