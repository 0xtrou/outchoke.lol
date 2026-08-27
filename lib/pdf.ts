/**
 * Minimal single-font PDF writer — statements and transaction receipts
 * without pulling a PDF runtime dependency into the stack.
 *
 * Text-only Helvetica/WinAnsi. Formal register only: the generator renders
 * what the spec says, letterhead-style; keep copy neutral and precise.
 */

export interface PdfColumn {
  label: string;
  x: number;
  /** right-edge alignment for numeric columns (x = right edge) */
  align?: "left" | "right";
}

export interface PdfSpec {
  /** letterhead brand line */
  brand?: string;
  title: string;
  sublines: string[];
  columns?: PdfColumn[];
  /** row cells aligned to `columns`; one array per row */
  rows?: string[][];
  /** standalone key/value sections rendered under the table */
  sections?: { heading?: string; pairs: [string, string][] }[];
  footerLines?: string[];
  footerRule?: boolean;
}

const PAGE_W = 595; // A4 @72dpi
const PAGE_H = 842;
const TOP = PAGE_H - 64;
const BOTTOM = 70;
const LINE_H = 18;
const LIME = "204 255 0"; // brand accent — used sparingly on the rule

function esc(s: string): string {
  return s.replace(/[^\x20-\x7E]/g, "").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function op(x: number, y: number, size: number, s: string): string {
  return `BT /F1 ${size} Tf ${x} ${y} Td (${esc(s)}) Tj ET`;
}
function opRight(xRight: number, y: number, size: number, s: string): string {
  const w = esc(s).length * size * 0.5; // Helvetica ~0.5em avg — good enough for numerics
  return `BT /F1 ${size} Tf ${Math.max(40, xRight - w)} ${y} Td (${esc(s)}) Tj ET`;
}
function rule(y: number, thickness = 0.7): string {
  return `${thickness} w 40 ${y} m ${PAGE_W - 40} ${y} l S`;
}
function accentRule(y: number): string {
  return `2.2 w ${LIME} rg 40 ${y} m ${PAGE_W - 40} ${y} l S 0 0 0 RG`;
}

/** Build a multi-page PDF buffer from the spec. Synchronous, tiny allocations. */
export function buildPdf(spec: PdfSpec): Buffer {
  const pages: string[][] = [];
  let segs: string[] = [];
  let y = TOP;

  const startPage = () => {
    segs = [];
    y = TOP;
    if (spec.brand) {
      segs.push(op(40, y, 11, spec.brand.toUpperCase()));
      y -= 8;
      segs.push(accentRule(y));
      y -= 20;
    }
    segs.push(op(40, y, 17, spec.title));
    y -= 18;
    for (const line of spec.sublines) {
      if (!line) {
        y -= 7;
        continue;
      }
      segs.push(op(40, y, 9, line));
      y -= 13;
    }
    y -= 4;
    segs.push(rule(y));
    y -= LINE_H;
    if (spec.columns?.length) {
      for (const col of spec.columns) {
        const t = col.label.toUpperCase();
        segs.push(col.align === "right" ? opRight(col.x, y, 8.5, t) : op(col.x, y, 8.5, t));
      }
      y -= LINE_H;
    }
  };
  const flushPage = () => pages.push(segs);

  startPage();

  for (const row of spec.rows ?? []) {
    if (y < BOTTOM + LINE_H * 3) {
      flushPage();
      startPage();
    }
    (spec.columns ?? []).forEach((col, i) => {
      const cell = row[i] ?? "";
      if (cell === "") return;
      segs.push(
        col.align === "right" ? opRight(col.x, y, 9, cell) : op(col.x, y, 9, cell)
      );
    });
    y -= LINE_H;
  }

  for (const section of spec.sections ?? []) {
    if (y < BOTTOM + LINE_H * 6) {
      flushPage();
      startPage();
    }
    y -= 10;
    if (section.heading) {
      segs.push(op(40, y, 10.5, section.heading.toUpperCase()));
      y -= 14;
    }
    for (const [k, v] of section.pairs) {
      segs.push(op(40, y, 9, k));
      const vw = v.length * 9 * 0.5;
      segs.push(opRight(PAGE_W - 40, y, 9, v.length > 62 ? v.slice(0, 61) + "…" : v));
      void vw;
      y -= 15;
    }
    y -= 2;
  }

  if (spec.footerRule !== false && y > BOTTOM) {
    y -= 12;
    segs.push(rule(y, 0.5));
  }
  for (const line of spec.footerLines ?? []) {
    if (y < BOTTOM - 24) break;
    y -= 11;
    segs.push(op(40, y, 7.5, line));
  }
  flushPage();

  // ── assemble objects ──
  const objects: string[] = [];
  const pageCount = pages.length;
  const fontObjNum = 3;
  objects.push(`<< /Type /Catalog /Pages 2 0 R >>`);
  const kids = Array.from({ length: pageCount }, (_, i) => `${4 + i * 2} 0 R`).join(" ");
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`);
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`);

  pages.forEach((pageSegs, i) => {
    const pageNum = 4 + i * 2;
    const contentNum = pageNum + 1;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${fontObjNum} 0 R >> >> /Contents ${contentNum} 0 R >>`
    );
    const stream = pageSegs.join("\n");
    objects.push(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
  });

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(out, "latin1");
}
