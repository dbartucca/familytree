import { test } from "node:test";
import { strict as assert } from "node:assert";
import { fetchWikipediaArtifacts, fetchWikipediaFullArticle } from "./wikipedia.js";

test("artifacts retain thumbnails and expose larger images for the viewer", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => ({
    ok: true,
    json: async () => url.includes("/summary/")
      ? {
        thumbnail: { source: "https://upload.wikimedia.org/thumb/main.jpg" },
        originalimage: { source: "https://upload.wikimedia.org/main.jpg" },
      }
      : { items: [
        { type: "image", title: "File:main.jpg", srcset: [{ src: "//upload.wikimedia.org/small.jpg" }], caption: { text: "Portrait" } },
        { type: "image", title: "File:document.jpg", srcset: [{ src: "//upload.wikimedia.org/doc-small.jpg" }, { src: "//upload.wikimedia.org/doc-large.jpg" }] },
      ] },
  });
  try {
    const items = await fetchWikipediaArtifacts("https://en.wikipedia.org/wiki/Artifact_viewer_test");
    assert.equal(items.length, 2);
    assert.equal(items[0].largeSrc, "https://upload.wikimedia.org/main.jpg");
    assert.equal(items[0].caption, "Portrait");
    assert.equal(items[1].src, "https://upload.wikimedia.org/doc-small.jpg");
    assert.equal(items[1].largeSrc, "https://upload.wikimedia.org/doc-large.jpg");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("loads and caches full article text from the linked Wikipedia host", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(new URL(url));
    return { ok: true, json: async () => ({ parse: { text: "<h2>History</h2><p>Text</p>" } }) };
  };
  try {
    const url = "https://en.wikipedia.org/wiki/Full_article_test";
    assert.equal(await fetchWikipediaFullArticle(url), "<h2>History</h2><p>Text</p>");
    await fetchWikipediaFullArticle(url);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].searchParams.get("page"), "Full article test");
    assert.equal(requests[0].searchParams.get("origin"), "*");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reports Wikipedia API errors and permits retry", async () => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ++attempts === 1 ? { error: { info: "Page not found" } } : { parse: { text: "<p>Recovered</p>" } },
  });
  try {
    const url = "https://en.wikipedia.org/wiki/Article_retry_test";
    await assert.rejects(fetchWikipediaFullArticle(url), /Page not found/);
    assert.equal(await fetchWikipediaFullArticle(url), "<p>Recovered</p>");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
