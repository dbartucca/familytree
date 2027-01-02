import { test } from "node:test";
import { strict as assert } from "node:assert";
import { censusYear, collageFilesByPerson, collectBloodRelatives, collectWikipediaRelatives, indexPhotoFiles, isPortrait, photoPersonIds, portraitCandidates } from "./mosaic.js";

test("indexes single and shared census records while preserving other PDF names", () => {
  assert.deepEqual(photoPersonIds("50_66_101-census-1926.pdf"), ["50", "66", "101"]);
  assert.deepEqual(photoPersonIds("50-census-1926.PDF"), ["50"]);
  assert.deepEqual(photoPersonIds("50_50_66-CENSUS-1926.PDF"), ["50", "66"]);
  assert.deepEqual(photoPersonIds("50_66-record.pdf"), ["50"]);
  assert.equal(censusYear("photos/50_66_101-census-1926.pdf"), "1926");
  assert.equal(censusYear("photos/50_66-record.pdf"), null);
  const path = "photos/50_66_101-census-1926.pdf";
  const byPerson = indexPhotoFiles([{ ids: photoPersonIds(path.split("/").pop()), path }]);
  for (const id of ["50", "66", "101"]) assert.deepEqual(byPerson.get(id), [path]);
  const collage = collageFilesByPerson([{ id: "66" }, { id: "101" }, { id: "50" }], byPerson);
  assert.deepEqual([...collage.values()].flat(), [path]);
});

test("indexes shared image IDs without changing legacy artifact names", () => {
  assert.deepEqual(photoPersonIds("10_20_300.JPG"), ["10", "20", "300"]);
  assert.deepEqual(photoPersonIds("10_10_20.png"), ["10", "20"]);
  assert.deepEqual(photoPersonIds("10.webp"), ["10"]);
  assert.deepEqual(photoPersonIds("10_20_300.webp"), ["10", "20", "300"]);
  assert.deepEqual(photoPersonIds("300_family.png"), ["300"]);
  assert.deepEqual(photoPersonIds("300-obituary.pdf"), ["300"]);
  assert.deepEqual(photoPersonIds("10_20.pdf"), ["10"]);
  assert.deepEqual(photoPersonIds("notes.txt"), []);
  assert.equal(isPortrait("photos/10.webp", "10"), true);
  assert.equal(isPortrait("photos/85-obituary.jpg", "85"), false);
  assert.equal(isPortrait("photos/10_20_300.jpg", "10"), false);
  const byPerson = indexPhotoFiles([
    { ids: photoPersonIds("10_20_300.JPG"), path: "photos/10_20_300.JPG" },
    { ids: photoPersonIds("20.jpg"), path: "photos/20.jpg" },
  ]);
  assert.deepEqual(byPerson.get("10"), ["photos/10_20_300.JPG"]);
  assert.deepEqual(byPerson.get("20"), ["photos/10_20_300.JPG", "photos/20.jpg"]);
  assert.deepEqual(byPerson.get("300"), ["photos/10_20_300.JPG"]);
});

test("collage shows shared files once, assigned to the first included person", () => {
  const byPerson = indexPhotoFiles([
    { ids: ["10", "20", "300"], path: "photos/10_20_300.jpg" },
    { ids: ["20"], path: "photos/20.jpg" },
  ]);
  const result = collageFilesByPerson([{ id: "300" }, { id: "20" }, { id: "10" }], byPerson);
  assert.deepEqual(result.get("300"), ["photos/10_20_300.jpg"]);
  assert.deepEqual(result.get("20"), ["photos/20.jpg"]);
  assert.deepEqual(result.get("10"), []);
  assert.deepEqual(collageFilesByPerson([{ id: "20" }], byPerson).get("20"), ["photos/10_20_300.jpg", "photos/20.jpg"]);
});

test("numbered individual and group photos index every person and appear once in collage", () => {
  const paths = ["photos/6-1.jpg", "photos/6-2.png", "photos/6_10-1.webp", "photos/6_10-2.JPG"];
  const byPerson = indexPhotoFiles(paths.map((path) => ({ path, ids: photoPersonIds(path.split("/").pop()) })));
  assert.deepEqual(byPerson.get("6"), paths);
  assert.deepEqual(byPerson.get("10"), paths.slice(2));
  assert.deepEqual([...collageFilesByPerson([{ id: "6" }, { id: "10" }], byPerson).values()].flat(), paths);
  assert.deepEqual(photoPersonIds("6_10-obituary.jpg"), ["6"]);
});

test("portrait candidates prefer individual photos, then unnumbered and numbered group photos", () => {
  const paths = [
    "photos/6-obituary.jpg", "photos/6-1.jpg", "photos/6_10-2.jpg",
    "photos/6_10-1.JPG", "photos/6_10.webp", "photos/6.PNG", "photos/6.jpg",
    "data/photos/6_10-3.gif", "photos/10_16.jpg", "photos/6_10-census-1926.pdf",
  ];
  assert.deepEqual(portraitCandidates("6", paths), [
    "photos/6.jpg", "photos/6.PNG", "photos/6_10.webp", "photos/6_10-1.JPG",
    "photos/6_10-2.jpg", "data/photos/6_10-3.gif",
  ]);
  assert.deepEqual(portraitCandidates("10", ["photos/6_10-1.JPG"]), ["photos/6_10-1.JPG"]);
  assert.deepEqual(portraitCandidates("6", ["photos/6-obituary.jpg", "photos/6-1.jpg"]), []);
});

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
