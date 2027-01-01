import test from "node:test";
import assert from "node:assert/strict";
import { readTreeSettings, writeTreeSettings } from "./tree-url.js";

test("tree settings read shared links and default invalid or missing values", () => {
  assert.deepEqual(readTreeSettings("?view=tree&id=45&sibs=y&spouses=y&genup=3&gendown=3"), {
    aboveGenerations: 3, belowGenerations: 3, showSiblings: true, showSpouses: true,
  });
  assert.deepEqual(readTreeSettings("?genup=0&gendown=10&sibs=Y&spouses=n"), {
    aboveGenerations: 0, belowGenerations: 10, showSiblings: true, showSpouses: false,
  });
  assert.deepEqual(readTreeSettings("?genup=&gendown=2&sibs=maybe"), {
    aboveGenerations: 3, belowGenerations: 1, showSiblings: false, showSpouses: false,
  });
});

test("tree settings serialize and preserve other query parameters", () => {
  const params = new URLSearchParams("view=tree&id=45&other=value");
  const settings = { aboveGenerations: 7, belowGenerations: 0, showSiblings: false, showSpouses: true };
  writeTreeSettings(params, settings);
  assert.deepEqual(readTreeSettings(params.toString()), settings);
  assert.equal(params.get("other"), "value");
  assert.equal(params.get("sibs"), "n");
  assert.equal(params.get("spouses"), "y");
});
