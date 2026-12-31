import { test } from "node:test";
import { strict as assert } from "node:assert";
import { collectBloodRelatives, collectWikipediaRelatives } from "./mosaic.js";

test("includes ancestors, descendants, siblings and cousins, but not unrelated spouses", () => {
  const people = [
    { id: "1", father_id: "2", mother_id: "3" },
    { id: "2", father_id: "4" },
    { id: "3" }, { id: "4", father_id: "2" },
    { id: "5", father_id: "2", mother_id: "6" },
    { id: "6" }, { id: "7", father_id: "5", mother_id: "8" },
    { id: "8" }, { id: "9", father_id: "1", mother_id: "10" }, { id: "10" },
  ];
  const result = collectBloodRelatives(people[0], new Map(people.map((p) => [p.id, p])));
  assert.deepEqual(result.map((p) => p.id).sort(), ["1", "2", "3", "4", "5", "7", "9"]);
});

test("collects only blood relatives with Wikipedia links, including the focus when linked", () => {
  const people = [
    { id: "1", father_id: "2", wikipedia: "https://en.wikipedia.org/wiki/Focus" },
    { id: "2", father_id: "3" },
    { id: "3", wikipedia: "https://en.wikipedia.org/wiki/Ancestor" },
    { id: "4", father_id: "2", mother_id: "5", wikipedia: "https://en.wikipedia.org/wiki/Sibling" },
    { id: "5", wikipedia: "https://en.wikipedia.org/wiki/Unrelated" },
    { id: "6", father_id: "1", wikipedia: "  " },
  ];
  const byId = new Map(people.map((person) => [person.id, person]));
  assert.deepEqual(collectWikipediaRelatives(people[0], byId).map((person) => person.id).sort(), ["1", "3", "4"]);
  assert.deepEqual(collectWikipediaRelatives(people[5], byId).map((person) => person.id).sort(), ["1", "3", "4"]);
});
