"use client";

import { useEffect, useId, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowSquareOutIcon,
  ArrowsOutIcon,
  DownloadSimpleIcon,
  FileDocIcon,
  FilePdfIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";

export type FileFormat = "pdf" | "docx";

/** Asks /api/cv-export for a file. `body` says which document (CV or letter) and template. */
export async function fetchDocument(body: Record<string, unknown>, format: FileFormat, signal?: AbortSignal) {
  const response = await fetch("/api/cv-export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, format }),
    signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Couldn't create the file");
  }
  return response.blob();
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Give the browser a moment to start the download before freeing the file
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const secondaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-input px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const iconButton =
  "inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

type Props = {
  /** What's being shown, e.g. "CV" or "Cover letter" */
  label: string;
  /** File name for each format, e.g. Jane-Doe-Data-Analyst-CV.pdf */
  fileName: (format: FileFormat) => string;
  /**
   * Makes the file. Called again whenever this function changes, so memoise it
   * (useCallback) on the document's content and template.
   */
  load: (format: FileFormat, signal?: AbortSignal) => Promise<Blob>;
};

/**
 * PDF preview with downloads, used for both the CV and the cover letter.
 *
 * "Expand" opens the same PDF in a large modal <dialog> over a blurred page, for reading it
 * properly before downloading. The dialog closes with Esc, the close button, or a click on
 * the blurred area around it.
 */
export function DocumentViewer({ label, fileName, load }: Props) {
  const [preview, setPreview] = useState<{ url: string; blob: Blob; load: Props["load"] } | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [downloading, setDownloading] = useState<FileFormat | null>(null);
  const [expanded, setExpanded] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Render the PDF preview whenever the document or template changes
  useEffect(() => {
    const controller = new AbortController();
    let url = "";
    setPreviewError("");
    load("pdf", controller.signal)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setPreview({ url, blob, load });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setPreviewError(error instanceof Error ? error.message : "Preview failed");
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [load]);

  // Light dismiss: `closedby="any"` closes on a backdrop click where supported (not Safari yet).
  // Elsewhere, a click on the dialog element itself outside its box is a backdrop click.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    const onClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY && event.clientY <= rect.bottom && rect.left <= event.clientX && event.clientX <= rect.right;
      if (!inside) dialog.close();
    };
    dialog.addEventListener("click", onClick);
    return () => dialog.removeEventListener("click", onClick);
  }, []);

  const previewReady = preview?.load === load;
  const pdfName = fileName("pdf");

  const download = async (format: FileFormat) => {
    setDownloading(format);
    try {
      const blob = format === "pdf" && previewReady ? preview.blob : await load(format);
      saveBlob(blob, fileName(format));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download failed");
    } finally {
      setDownloading(null);
    }
  };

  const open = () => {
    setExpanded(true);
    dialogRef.current?.showModal();
  };

  const downloadButtons = (size: "full" | "compact") => (
    <>
      <button type="button" onClick={() => download("pdf")} disabled={downloading !== null} className={primaryButton}>
        <FilePdfIcon className="size-4" aria-hidden="true" />
        {downloading === "pdf" ? "Preparing…" : size === "full" ? "Download PDF" : "PDF"}
      </button>
      <button type="button" onClick={() => download("docx")} disabled={downloading !== null} className={secondaryButton}>
        <FileDocIcon className="size-4" aria-hidden="true" />
        {downloading === "docx" ? "Preparing…" : size === "full" ? "Download Word (.docx)" : "Word"}
      </button>
    </>
  );

  // The PDF viewer's own controls are hidden: its download button would use a random file name
  const frameSrc = preview ? `${preview.url}#toolbar=0&view=FitH` : "";

  return (
    <div className="space-y-4">
      {/* Inline preview */}
      <div className="overflow-hidden rounded-lg border border-border bg-background" aria-busy={!previewReady && !previewError}>
        <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2">
          <span className="truncate text-sm text-muted-foreground">{pdfName}</span>
          <button
            type="button"
            onClick={open}
            disabled={!preview}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <ArrowsOutIcon className="size-4" aria-hidden="true" />
            Expand
          </button>
        </div>
        {previewError ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            {previewError}
          </p>
        ) : preview ? (
          <iframe
            title={`Preview of ${pdfName}`}
            src={frameSrc}
            className={`h-[42rem] w-full bg-white transition-opacity ${previewReady ? "" : "opacity-50"}`}
          />
        ) : (
          <div className="grid h-[42rem] place-items-center text-sm text-muted-foreground">Preparing preview…</div>
        )}
      </div>

      {/* Downloads */}
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row">{downloadButtons("full")}</div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <DownloadSimpleIcon className="size-3.5" aria-hidden="true" />
          Saves as {pdfName.replace(/\.pdf$/, "")}
        </p>
      </div>

      {/* Pop-out view */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setExpanded(false)}
        className="document-viewer m-auto h-dvh max-h-none w-screen max-w-none overflow-hidden bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-md sm:h-[calc(100dvh-3rem)] sm:w-[min(62rem,calc(100vw-3rem))] sm:rounded-xl sm:border sm:border-border"
      >
        <div className="flex h-full flex-col">
          <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="font-semibold">
                {label} preview
              </h2>
              <p className="truncate text-xs text-muted-foreground">{pdfName}</p>
            </div>
            <div className="flex items-center gap-2">
              {downloadButtons("compact")}
              {preview && (
                <a href={preview.url} target="_blank" rel="noopener" className={iconButton} title="Open in a new tab">
                  <ArrowSquareOutIcon className="size-5" aria-hidden="true" />
                  <span className="sr-only">Open in a new tab</span>
                </a>
              )}
              <button type="button" onClick={() => dialogRef.current?.close()} className={iconButton} autoFocus>
                <XIcon className="size-5" aria-hidden="true" />
                <span className="sr-only">Close preview</span>
              </button>
            </div>
          </header>
          {/* Only loaded while open, so the PDF isn't rendered twice in the background */}
          {expanded && preview ? (
            <iframe title={`${label}: ${pdfName}`} src={frameSrc} className="min-h-0 w-full flex-1 bg-neutral-600" />
          ) : null}
        </div>
      </dialog>
    </div>
  );
}
