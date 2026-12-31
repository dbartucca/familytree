const MAX_CONCURRENT_REQUESTS = 4;
const summaryCache = new Map();
const mediaCache = new Map();
const articleCache = new Map();
const queue = [];
let activeRequests = 0;

// A chart can ask for hundreds of photos at once, which Wikipedia would rate limit.
function runQueued(task) {
  return new Promise((resolve, reject) => {
    queue.push(() => task().then(resolve, reject).finally(() => {
      activeRequests -= 1;
      startNext();
    }));
    startNext();
  });
}

function startNext() {
  while (activeRequests < MAX_CONCURRENT_REQUESTS && queue.length) {
    activeRequests += 1;
    queue.shift()();
  }
}

// Failed requests are dropped from the cache so they can be retried later.
function cached(cache, key, load) {
  if (!cache.has(key)) {
    cache.set(key, runQueued(load).catch((error) => {
      cache.delete(key);
      throw error;
    }));
  }
  return cache.get(key);
}

export function getWikipediaPage(link) {
  const url = new URL(String(link || "").trim());
  if (url.protocol !== "https:" || !/^[a-z0-9-]+\.wikipedia\.org$/i.test(url.hostname)) {
    throw new Error("This is not a supported Wikipedia article link.");
  }
  const match = url.pathname.match(/^\/wiki\/(.+)$/);
  if (!match) throw new Error("The Wikipedia link does not point to an article.");
  const title = match[1].split("/").map((part) => decodeURIComponent(part).replace(/_/g, " ")).join("/");
  if (!title.trim()) throw new Error("The Wikipedia link does not include an article title.");
  return {
    articleUrl: `https://${url.hostname}/wiki/${match[1]}`,
    host: url.hostname,
    title,
    encodedTitle: encodeURIComponent(title.replace(/ /g, "_")),
  };
}

async function requestPage(page, kind) {
  const response = await fetch(`https://${page.host}/api/rest_v1/page/${kind}/${page.encodedTitle}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Wikipedia ${kind} request failed (${response.status}).`);
  return response.json();
}

function absoluteUrl(source) {
  if (!source) return "";
  return source.startsWith("//") ? `https:${source}` : source;
}

function filePage(page, fileName) {
  return `https://${page.host}/wiki/File:${encodeURIComponent(fileName.replace(/ /g, "_"))}`;
}

export function fetchWikipediaSummary(link) {
  const page = getWikipediaPage(link);
  return cached(summaryCache, page.articleUrl, async () => {
    const result = await requestPage(page, "summary");
    const original = result.originalimage?.source || "";
    let image = null;
    // SVG lead images are crests, maps and placeholders rather than pictures.
    if (result.thumbnail?.source && original && !/\.svg$/i.test(original)) {
      const fileName = decodeURIComponent(original.split("?")[0].split("/").pop()).replace(/_/g, " ");
      image = {
        fileName,
        src: absoluteUrl(result.thumbnail.source),
        largeSrc: absoluteUrl(original),
        pageUrl: filePage(page, fileName),
        caption: "",
      };
    }
    return { description: result.description || "", extract: result.extract || "", image };
  });
}

export function fetchWikipediaFullArticle(link) {
  const page = getWikipediaPage(link);
  return cached(articleCache, page.articleUrl, async () => {
    const params = new URLSearchParams({
      action: "parse", page: page.title, prop: "text", format: "json", formatversion: "2", origin: "*",
    });
    const response = await fetch(`https://${page.host}/w/api.php?${params}`, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`Wikipedia article request failed (${response.status}).`);
    const result = await response.json();
    if (result.error) throw new Error(result.error.info || "Wikipedia article could not be loaded.");
    if (typeof result.parse?.text !== "string") throw new Error("Wikipedia article content is missing.");
    return result.parse.text;
  });
}

export function fetchWikipediaMedia(link) {
  const page = getWikipediaPage(link);
  return cached(mediaCache, page.articleUrl, async () => {
    const result = await requestPage(page, "media-list");
    return (result.items || [])
      // showInGallery excludes interface icons; SVGs are mostly flags, crests and maps.
      .filter((item) => item.type === "image" && item.showInGallery !== false
        && item.title && !/\.svg$/i.test(item.title) && item.srcset?.[0]?.src)
      .map((item) => {
        const fileName = item.title.replace(/^[^:]+:/, "").replace(/_/g, " ");
        return {
          fileName,
          src: absoluteUrl(item.srcset[0].src),
          largeSrc: absoluteUrl(item.srcset[item.srcset.length - 1].src),
          pageUrl: filePage(page, fileName),
          caption: item.caption?.text || "",
        };
      });
  });
}

// The main image (when there is one) comes first, followed by the rest of the page's files.
export async function fetchWikipediaArtifacts(link) {
  const [summary, media] = await Promise.all([
    fetchWikipediaSummary(link).catch(() => null),
    fetchWikipediaMedia(link),
  ]);
  const main = summary?.image;
  const artifacts = new Map();
  if (main) artifacts.set(main.fileName, main);
  media.forEach((item) => {
    if (!artifacts.has(item.fileName)) artifacts.set(item.fileName, item);
    else if (!artifacts.get(item.fileName).caption) {
      artifacts.set(item.fileName, { ...artifacts.get(item.fileName), caption: item.caption });
    }
  });
  return [...artifacts.values()];
}

export async function fetchWikipediaPhoto(link) {
  const { image } = await fetchWikipediaSummary(link);
  return image || (await fetchWikipediaMedia(link))[0] || null;
}
