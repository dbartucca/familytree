import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildMosaic, MOSAIC_CARD_HEIGHT } from "./mosaic.js";

test("groups unique ancestors at their closest generation, ignoring missing parents and cycles", () => {
  const people = [
    { id: "1", father_id: "2", mother_id: "3" },
    { id: "2", father_id: "4", mother_id: "missing" },
    { id: "3", father_id: "4", mother_id: "1" },
    { id: "4" },
  ];
  const byId = new Map(people.map((person) => [person.id, person]));
  const mosaic = buildMosaic(people[0], byId, 10);
  assert.deepEqual(mosaic.generations.map(({ nodes }) => nodes.map(({ person }) => person.id)), [
    ["1"], ["2", "3"], ["4"],
  ]);
  assert.equal(mosaic.knownAncestors, 3);
  assert.equal(buildMosaic(people[0], byId, 0).knownAncestors, 0);
  assert.equal(buildMosaic(people[0], byId, 1).knownAncestors, 2);
});

test("wraps wide generations without overlapping the next generation", () => {
  const people = Array.from({ length: 31 }, (_, index) => ({
    id: String(index + 1),
    father_id: String(2 * (index + 1)),
    mother_id: String(2 * (index + 1) + 1),
  }));
  const mosaic = buildMosaic(people[0], new Map(people.map((person) => [person.id, person])), 4);
  const generation = mosaic.generations[4].nodes;
  assert.equal(generation.length, 16);
  assert.equal(generation[8].x, generation[0].x);
  assert.ok(generation[8].y >= generation[0].y + MOSAIC_CARD_HEIGHT);
  assert.ok(mosaic.height > generation[15].y + MOSAIC_CARD_HEIGHT);
});
