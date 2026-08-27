/**
 * Minimal single-font PDF writer — statements without pulling a PDF runtime
 * dependency into the stack. Text-only Helvetica; input must be ASCII-ish
 * (non-latin1 chars are stripped by esc()).
 */

export interface PdfColumn {
  label: string;
  x: number;
}

export interface PdfSpec {
  title: string;
  sublines: string[];
  columns: PdfColumn[];
  /** row cells aligned to `columns`; one array per row */
  rows: string[][];
  footer?: string;
}

const PAGE_W = 595; // A4 @72dpi
const PAGE_H = 842;
const TOP = PAGE_H - 60;
const BOTTOM = 60;
const LINE_H = 18;
const ROWS_PER_PAGE = Math.floor((TOP - BOTTOM) / LINE_H) - 6;

function esc(s: string): string {
  return s
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function text(x: number, y: number, size: number, s: string): string {
  return `BT /F1 ${size} Tf ${x} ${y} Td (${esc(s)}) Tj ET`;
}

/** Build a multi-page PDF buffer from the spec. Synchronous, tiny allocations. */
export function buildPdf(spec: PdfSpec): Buffer {
  const pages: string[][] = [];
  let segs: string[] = [];
  let y = TOP;

  const startPage = () => {
    segs = [];
    y = TOP;
    segs.push(text(40, y, 16, spec.title));
    y -= 22;
    for (const line of spec.sublines) {
      segs.push(text(40, y, 9, line));
      y -= 13;
    }
    y -= 8;
    for (const col of spec.columns) segs.push(text(col.x, y, 9, col.label.toUpperCase()));
    y -= LINE_H;
  };
  startPage();

  const pushPage = () => {
    pages.push(segs);
  };

  for (const row of spec.rows) {
    if (y < BOTTOM) {
      pushPage();
      startPage();
    }
    spec.columns.forEach((col, i) => {
      const cell = row[i] ?? "";
      if (cell !== "") segs.push(text(col.x, y, 9, cell));
    });
    y -= LINE_H;
  }
  // trailing summary line
  if (spec.footer) {
    if (y < BOTTOM) {
      pushPage();
      startPage();
    }
    y -= 10;
    segs.push(text(40, y, 9, spec.footer));
  }
  pushPage();

  // ── assemble objects ──
  const objects: string[] = [];
  // 1 catalog, 2 pages tree, 3 font, then pairs (page, contents)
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
  for (const off of offsets) {
    out += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(out, "latin1");
}
