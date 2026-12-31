import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildStoryGenerations } from "./storybook.js";

test("follows both ancestral branches, deduplicating shared ancestors and cycles", () => {
  const people = [
    { id: "1", father_id: "2", mother_id: "3" },
    { id: "2", father_id: "4", mother_id: "missing" },
    { id: "3", father_id: "4", mother_id: "1" },
    { id: "4" },
  ];
  assert.deepEqual(buildStoryGenerations(people[0], new Map(people.map((p) => [p.id, p])))
    .map((generation) => generation.map((person) => person.id)), [["1"], ["2", "3"], ["4"]]);
});

test("includes the focus person when no ancestors are recorded", () => {
  const person = { id: "1" };
  assert.deepEqual(buildStoryGenerations(person, new Map([[person.id, person]])), [[person]]);
});
