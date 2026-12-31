import { test } from "node:test";
import { strict as assert } from "node:assert";
import { anniversaryEvents, namePatterns, peopleDuringYear } from "./family-discoveries.js";

test("historical matches require known, consistent birth and death years", () => {
  const people = [{ id: "1", birth_year: "1900", death_year: "1950" }, { id: "2", birth_year: "1900" }, { id: "3", birth_year: "1950", death_year: "1900" }, { id: "4", birth_year: "1914", death_year: "1914" }];
  assert.deepEqual(peopleDuringYear(people, 1914).map((p) => p.id), ["1", "4"]);
  assert.deepEqual(peopleDuringYear(people, 1969), []);
});

test("name patterns normalize case and whitespace and retain people", () => {
  const people = [{ id: "1", first_name: " Mary " }, { id: "2", first_name: "MARY" }, { id: "3", first_name: "  " }, { id: "4", first_name: "Anne" }];
  assert.deepEqual(namePatterns(people, "first_name").map((g) => [g.name, g.people.map((p) => p.id)]), [["Mary", ["1", "2"]], ["Anne", ["4"]]]);
});

test("anniversaries match exact month and day and include recorded spouses", () => {
  const people = [{ id: "1", birth_month: "2", birth_day: "29" }, { id: "2", birth_month: "2", birth_day: "" }];
  const spouse = { id: "3" };
  const map = new Map([...people, spouse].map((p) => [p.id, p]));
  const marriages = [{ husband: "1", wife: "3", month: "2", day: "29" }, { husband: "3", month: "2", day: "29" }];
  const result = anniversaryEvents(people, map, marriages, 2, 29);
  assert.deepEqual(result.birthdays.map((p) => p.id), ["1"]);
  assert.deepEqual(result.weddings.map((w) => w.partners.map((p) => p.id)), [["1", "3"]]);
  assert.deepEqual(anniversaryEvents(people, map, marriages, 2, 28).birthdays, []);
});
