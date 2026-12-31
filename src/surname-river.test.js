import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildSurnameRiver } from "./surname-river.js";

test("groups birth surnames by closest generation and counts recorded parent links", () => {
  const people = [
    { id: "1", last_name: " Smith ", father_id: "2", mother_id: "3" },
    { id: "2", last_name: "SMITH", father_id: "4", mother_id: "5" },
    { id: "3", last_name: "smith", married_name: "Other", father_id: "4", mother_id: "missing" },
    { id: "4", last_name: "Jones", father_id: "1" },
    { id: "5", last_name: "", married_name: "Smith" },
    { id: "6", last_name: "Unrelated" },
  ];
  const river = buildSurnameRiver(people[0], new Map(people.map((p) => [p.id, p])));
  assert.equal(river.peopleCount, 5);
  assert.deepEqual(river.groups.map((groups) => groups.map((group) => [group.key, group.people.length])), [
    [["smith", 1]], [["smith", 2]], [["jones", 1], ["", 1]],
  ]);
  assert.deepEqual(river.links, [
    { depth: 0, from: "smith", to: "smith", count: 2 },
    { depth: 1, from: "smith", to: "jones", count: 2 },
    { depth: 1, from: "smith", to: "", count: 1 },
  ]);
});

test("handles a focus person with no recorded parents", () => {
  const person = { id: "1" };
  const river = buildSurnameRiver(person, new Map([[person.id, person]]));
  assert.equal(river.groups[0][0].name, "Unknown surname");
  assert.deepEqual(river.links, []);
});
