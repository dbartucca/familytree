import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildStoryGenerations, buildStoryParts, filterStoryGenerations, groupArticleSections, storyRelationship } from "./storybook.js";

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

test("groups immediate family, ancestors and descendants without duplicates, including through cycles", () => {
  const people = [
    { id: "1", father_id: "2", mother_id: "3" },
    { id: "2", father_id: "4", gender: "M" },
    { id: "3", mother_id: "4", gender: "F" },
    { id: "4", father_id: "1" },
    { id: "5", gender: "F" },
    { id: "6", father_id: "1", mother_id: "5", gender: "M" },
    { id: "7", father_id: "6", gender: "F" },
    { id: "8", mother_id: "7" },
    { id: "9" },
  ];
  const marriages = [
    { husband: "1", wife: "5" },
    { husband: "1", wife: "5" },
    { husband: "1", wife: "missing" },
    { husband: "1", wife: "1" },
  ];
  const story = buildStoryParts(people[0], new Map(people.map((p) => [p.id, p])), marriages);
  assert.deepEqual(story.immediate.map(({ person, relationships }) => [person.id, relationships]), [
    ["5", ["Spouse"]], ["4", ["Child"]], ["6", ["Son"]], ["2", ["Father"]], ["3", ["Mother"]],
  ]);
  assert.deepEqual(story.ancestors, []);
  assert.deepEqual(story.descendants.map(({ depth, people: group }) => [depth, group.map((p) => p.id)]), [
    [2, ["7"]], [3, ["8"]],
  ]);
});

test("groups shared ancestors and descendants in their closest generations", () => {
  const people = [
    { id: "1", father_id: "2", mother_id: "3" },
    { id: "2", father_id: "4" },
    { id: "3", father_id: "4" },
    { id: "4" },
    { id: "5", father_id: "1" },
    { id: "6", father_id: "5", mother_id: "1" },
    { id: "7", father_id: "6" },
  ];
  const story = buildStoryParts(people[0], new Map(people.map((p) => [p.id, p])), []);
  assert.deepEqual(story.immediate.map(({ person }) => person.id), ["5", "6", "2", "3"]);
  assert.deepEqual(story.ancestors.map(({ depth, people: group }) => [depth, group.map((p) => p.id)]), [[2, ["4"]]]);
  assert.deepEqual(story.descendants.map(({ depth, people: group }) => [depth, group.map((p) => p.id)]), [[2, ["7"]]]);
});

test("filters generations by family biography or Wikipedia link without losing later generations", () => {
  const generations = [
    { depth: 2, people: [{ id: "1", description: "  " }, { id: "2", wikipedia: " " }] },
    { depth: 3, people: [{ id: "3", description: " Family biography " }, { id: "4", wikipedia: "https://en.wikipedia.org/wiki/Person" }] },
    { depth: 4, people: [{ id: "5" }] },
  ];
  assert.deepEqual(filterStoryGenerations(generations).map(({ depth, people }) => [depth, people.map((p) => p.id)]), [
    [3, ["3", "4"]],
  ]);
  assert.equal(generations[0].people.length, 2);
});

test("labels relationships relative to the focused person at any generation", () => {
  assert.equal(storyRelationship(0, "M"), "Focused person");
  assert.equal(storyRelationship(1, "F"), "Mother");
  assert.equal(storyRelationship(2, "M"), "Grandfather");
  assert.equal(storyRelationship(3, "F"), "Great-Grandmother");
  assert.equal(storyRelationship(4, "M"), "2x Great-Grandfather");
  assert.equal(storyRelationship(17, "M"), "15x Great-Grandfather");
  assert.equal(storyRelationship(3, ""), "Great-Grandparent");
  assert.equal(storyRelationship(-1, "F"), "Daughter");
  assert.equal(storyRelationship(-2, "M"), "Grandson");
  assert.equal(storyRelationship(-3, ""), "Great-Grandchild");
  assert.equal(storyRelationship(-17, "F"), "15x Great-Granddaughter");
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
    { tag: "h2", text: "fOoTnOtEs" },
    { tag: "p", text: "Footnote" },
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
  assert.equal(sections[5].defaultOpen, false);
  assert.equal(sections[5].children[0].text, "Footnote");
  assert.equal(sections[6].defaultOpen, true);
});

test("collapses every non-focus article section and skips the duplicated lead", () => {
  const sections = groupArticleSections([
    { tag: "p", text: "Lead" },
    { tag: "h2", text: "Life" },
    { tag: "p", text: "Biography" },
    { tag: "h3", text: "Early life" },
    { tag: "p", text: "Childhood" },
    { tag: "h2", text: "Ancestry" },
    { tag: "p", text: "Hidden" },
  ], { collapseAll: true, skipLead: true });
  assert.equal(sections.length, 1);
  assert.equal(sections[0].title, "Life");
  assert.equal(sections[0].defaultOpen, false);
  assert.equal(sections[0].children[1].defaultOpen, false);
  assert.equal(sections[0].children[1].children[0].text, "Childhood");
});

test("biography omits the lead and normally collapsed sections, including nested sections", () => {
  const sections = groupArticleSections([
    { tag: "p", text: "Summary lead" },
    { tag: "h2", text: "Life" },
    { tag: "p", text: "Life story" },
    { tag: "h3", text: "Footnotes" },
    { tag: "p", text: "Hidden note" },
    { tag: "h3", text: "Early life" },
    { tag: "p", text: "Childhood" },
    { tag: "h2", text: "ReFeReNcEs" },
    { tag: "h3", text: "Other" },
    { tag: "p", text: "Hidden source" },
    { tag: "h2", text: "Further   Reading" },
    { tag: "h2", text: "Sources" },
    { tag: "h2", text: "External Links" },
    { tag: "h2", text: "Family tree" },
    { tag: "h2", text: "Ancestry" },
    { tag: "h2", text: "Contents" },
  ], { skipLead: true, excludeInitiallyClosed: true });
  assert.equal(sections.length, 1);
  assert.equal(sections[0].title, "Life");
  assert.equal(sections[0].defaultOpen, true);
  assert.deepEqual(sections[0].children.map((item) => item.title || item.text), ["Life story", "Early life"]);
  assert.equal(sections[0].children[1].defaultOpen, true);
});

test("omits family tree and ancestry sections with their subsections", () => {
  const sections = groupArticleSections([
    { tag: "p", text: "Introduction" },
    { tag: "h2", text: "Family" },
    { tag: "h3", text: "Royal FAMILY   TREE" },
    { tag: "p", text: "Hidden tree" },
    { tag: "h4", text: "Descendants" },
    { tag: "p", text: "Hidden descendants" },
    { tag: "h3", text: "Marriage" },
    { tag: "p", text: "Retained" },
    { tag: "h2", text: " AnCeStRy " },
    { tag: "p", text: "Hidden ancestry" },
    { tag: "h2", text: " cOnTeNtS " },
    { tag: "p", text: "Hidden contents" },
    { tag: "h3", text: "Contents subsection" },
    { tag: "p", text: "Hidden entry" },
    { tag: "h2", text: "Ancestry research" },
    { tag: "p", text: "Retained research" },
  ]);
  assert.equal(sections[0].text, "Introduction");
  assert.deepEqual(sections[1].children.map((item) => item.title), ["Marriage"]);
  assert.equal(sections[1].children[0].children[0].text, "Retained");
  assert.equal(sections[2].title, "Ancestry research");
  assert.equal(sections[2].children[0].text, "Retained research");
  assert.equal(sections.length, 3);
});
