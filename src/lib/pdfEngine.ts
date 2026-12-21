import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfPageContent } from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedPdfResult {
  pageCount: number;
  pages: PdfPageContent[];
  fullText: string;
}

/**
 * Extracts real text page-by-page ([PAGE N]) locally from a PDF File or Blob using bundled pdfjs-dist.
 * 100% offline, zero CDN, MV3 CSP compliant.
 */
export async function extractPdfPages(source: Blob | ArrayBuffer): Promise<ExtractedPdfResult> {
  const data = source instanceof ArrayBuffer ? new Uint8Array(source) : new Uint8Array(await source.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data, useSystemFonts: true });
  const pdf = await loadingTask.promise;

  const pages: PdfPageContent[] = [];
  const allLines: string[] = [];

  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Reconstruct lines by grouping items with close vertical (y) positions
    const lineBuckets = new Map<number, string[]>();
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = item.str.trim();
      if (!str) continue;
      const y = Math.round((item.transform?.[5] ?? 0) / 4) * 4;
      const existing = lineBuckets.get(y);
      if (existing) existing.push(str);
      else lineBuckets.set(y, [str]);
    }

    const sortedYs = [...lineBuckets.keys()].sort((a, b) => b - a);
    const lines = sortedYs
      .map((y) => (lineBuckets.get(y) ?? []).join(' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    allLines.push(...lines);

    const heading = lines[0]?.slice(0, 120) || `Page ${p}`;
    const bodyLines = lines.slice(1);
    const paragraphs: string[] = [];

    // Group body lines into readable paragraphs (~260 chars each)
    let buf = '';
    for (const ln of bodyLines) {
      if (buf.length + ln.length > 260 && buf.length > 0) {
        paragraphs.push(buf.trim());
        buf = ln;
      } else {
        buf = buf ? `${buf} ${ln}` : ln;
      }
    }
    if (buf.trim()) paragraphs.push(buf.trim());
    if (paragraphs.length === 0 && lines[0]) paragraphs.push(lines[0]);

    pages.push({
      page: p,
      heading,
      paragraphs,
    });
  }

  return {
    pageCount: pdf.numPages,
    pages,
    fullText: allLines.join('\n'),
  };
}

/**
 * Renders a real binary PDF page from a Blob into an HTMLCanvasElement.
 */
export async function renderPdfPageToCanvas(
  blob: Blob,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.35
): Promise<{ numPages: number }> {
  const data = new Uint8Array(await blob.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;
  const safePage = Math.min(Math.max(1, pageNumber), pdf.numPages);
  const page = await pdf.getPage(safePage);
  const viewport = page.getViewport({ scale });

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  canvas.width = Math.floor(viewport.width * dpr);
  canvas.height = Math.floor(viewport.height * dpr);
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { numPages: pdf.numPages };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return { numPages: pdf.numPages };
}
