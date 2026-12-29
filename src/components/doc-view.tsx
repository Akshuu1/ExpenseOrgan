"use client";
import { Download, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { download } from "@/lib/files";
import { openPdf, renderPage, sniff } from "@/lib/read";
import type { Doc } from "@/lib/types";
import { Button, useFileUrl } from "./ui";

/** Shows the original bill. PDFs are drawn as pictures, so nothing inside them can run. */
export function DocView({ doc, tall }: { doc: Doc; tall?: boolean }) {
  const file = useFileUrl(doc.id);
  const pages = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(false);
  const [kind, setKind] = useState<{ id: string; type: "image" | "pdf" | "bad" } | null>(null);

  useEffect(() => {
    if (!file) return;
    let live = true;
    (async () => {
      if ((await sniff(file.blob)) !== "pdf") return live && setKind({ id: doc.id, type: "image" });
      const pdf = await openPdf(file.blob);
      const made: HTMLCanvasElement[] = [];
      for (let n = 1; n <= Math.min(pdf.numPages, 10); n++) made.push(await renderPage(pdf, n, 1400));
      void pdf.loadingTask.destroy();
      if (!live) return;
      made.forEach((c, i) => { c.className = "w-full"; c.setAttribute("role", "img"); c.setAttribute("aria-label", `${doc.name}, page ${i + 1}`); });
      pages.current?.replaceChildren(...made);
      setKind({ id: doc.id, type: "pdf" });
    })().catch(() => live && setKind({ id: doc.id, type: "bad" }));
    return () => { live = false; };
  }, [file, doc.id, doc.name]);

  return (
    <figure className="overflow-hidden rounded-xl border border-line bg-wash">
      <figcaption className="flex items-center gap-1 border-b border-line bg-paper py-1 pr-1 pl-4">
        <span className="min-w-0 flex-1 truncate font-semibold" title={doc.name}>{doc.name}</span>
        <Button look="text" aria-label={zoom ? "Fit to width" : "Zoom in"} onClick={() => setZoom(!zoom)}>{zoom ? <ZoomOut size={20} aria-hidden /> : <ZoomIn size={20} aria-hidden />}</Button>
        <Button look="text" aria-label="Download original" disabled={!file} onClick={() => file && download(file.blob, doc.name)}><Download size={20} aria-hidden /></Button>
      </figcaption>
      <div tabIndex={0} role="region" aria-label="Original bill" className={tall ? "max-h-[45dvh] overflow-auto lg:max-h-[calc(100dvh-8rem)]" : "max-h-[34rem] overflow-auto"}>
        <div className={zoom ? "w-[220%]" : "w-full"}>
          <div ref={pages} />
          {file && kind?.id === doc.id && kind.type === "image" && (
            // eslint-disable-next-line @next/next/no-img-element -- a private local file, nothing to optimise
            <img src={file.url} alt={`Original: ${doc.name}`} className="w-full" onError={() => setKind({ id: doc.id, type: "bad" })} />
          )}
          {kind?.type === "bad" && <p className="p-6 text-soft">This browser cannot preview the file, but it is saved safely. Download it to open it.</p>}
        </div>
      </div>
    </figure>
  );
}
