import { test } from "node:test";
import { strict as assert } from "node:assert";
import { fetchWikipediaArtifacts } from "./wikipedia.js";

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
