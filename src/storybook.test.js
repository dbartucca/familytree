import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildStoryGenerations, groupArticleSections, storyRelationship } from "./storybook.js";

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

test("labels relationships relative to the focused person at any generation", () => {
  assert.equal(storyRelationship(0, "M"), "Focused person");
  assert.equal(storyRelationship(1, "F"), "Mother");
  assert.equal(storyRelationship(2, "M"), "Grandfather");
  assert.equal(storyRelationship(3, "F"), "Great-Grandmother");
  assert.equal(storyRelationship(4, "M"), "2x Great-Grandfather");
  assert.equal(storyRelationship(17, "M"), "15x Great-Grandfather");
  assert.equal(storyRelationship(3, ""), "Great-Grandparent");
});

test("groups article sections by heading level and sets their initial states", () => {
  const sections = groupArticleSections([
    { tag: "p", text: "Introduction" },
    { tag: "h2", text: "Life" },
    { tag: "p", text: "Biography" },
    { tag: "h3", text: "Early life" },
    { tag: "p", text: "Childhood" },
    { tag: "h2", text: "rEfErEnCeS" },
    { tag: "h3", text: "SOURCES" },
    { tag: "p", text: "A source" },
    { tag: "h2", text: "Further   Reading" },
    { tag: "h2", text: "external LINKS" },
    { tag: "h2", text: "Other sources" },
  ]);
  assert.equal(sections[0].text, "Introduction");
  assert.equal(sections[1].defaultOpen, true);
  assert.equal(sections[1].children[1].title, "Early life");
  assert.equal(sections[1].children[1].defaultOpen, true);
  assert.equal(sections[2].defaultOpen, false);
  assert.equal(sections[2].children[0].defaultOpen, false);
  assert.equal(sections[2].children[0].children[0].text, "A source");
  assert.equal(sections[3].defaultOpen, false);
  assert.equal(sections[4].defaultOpen, false);
  assert.equal(sections[5].defaultOpen, true);
});
