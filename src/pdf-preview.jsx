import { useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";

const PREVIEW_WIDTH = 480;
const previews = new Map();

async function renderFirstPage(url) {
  // Loaded on demand so the library only downloads when a document is shown.
  // The legacy build keeps older phone browsers working.
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const assets = `${import.meta.env.BASE_URL}pdfjs/`;
  const task = pdfjs.getDocument({ url, wasmUrl: `${assets}wasm/`, standardFontDataUrl: `${assets}standard_fonts/` });
  try {
    const page = await (await task.promise).getPage(1);
    const viewport = page.getViewport({ scale: PREVIEW_WIDTH / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    await task.destroy();
  }
}

function getPreview(url) {
  if (!previews.has(url)) {
    previews.set(url, renderFirstPage(url).catch((error) => {
      previews.delete(url);
      throw error;
    }));
  }
  return previews.get(url);
}

export default function PdfPreview({ url, className }) {
  const ref = useRef(null);
  const [image, setImage] = useState(null);

  useEffect(() => {
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      getPreview(url)
        .then((result) => { if (active) setImage(result); })
        .catch((error) => console.warn("Could not preview document", url, error));
    }, { rootMargin: "400px" });
    observer.observe(ref.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [url]);

  return (
    <span ref={ref} className={className}>
      {image ? <img src={image} alt="" /> : <FileText size={32} aria-hidden="true" />}
    </span>
  );
}
