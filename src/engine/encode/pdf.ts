import { join } from '../metadata/clean';

/** Everything in millimetres from the top left, the way paper is measured. PDF itself counts points from the bottom left. */
export interface PdfPage {
  width: number; height: number;
  image?: { jpeg: Uint8Array; width: number; height: number };
  /** Every place the one embedded image is drawn. */
  places: { x: number; y: number; width: number; height: number }[];
  lines?: { x1: number; y1: number; x2: number; y2: number; width: number; grey: number }[];
  texts?: { x: number; y: number; size: number; text: string }[];
}
const n = (v: number) => String(+v.toFixed(4));
const pt = (mm: number) => (mm / 25.4) * 72;

/** One page at its exact physical size. The JPEG goes in as it is, so nothing is compressed twice. */
export function makePdf({ width, height, image, places, lines = [], texts = [] }: PdfPage): Uint8Array<ArrayBuffer> {
  const y = (mm: number) => pt(height - mm);
  const draw = [
    ...places.map((p) => `q ${n(pt(p.width))} 0 0 ${n(pt(p.height))} ${n(pt(p.x))} ${n(y(p.y + p.height))} cm /I Do Q`),
    ...lines.map((l) => `${n(l.grey)} G ${n(pt(l.width))} w ${n(pt(l.x1))} ${n(y(l.y1))} m ${n(pt(l.x2))} ${n(y(l.y2))} l S`),
    ...texts.map((t) => `BT /F ${n(pt(t.size))} Tf ${n(pt(t.x))} ${n(y(t.y))} Td (${t.text.replace(/[\\()]/g, '\\$&')}) Tj ET`),
  ].join('\n');
  const enc = new TextEncoder(), parts: Uint8Array[] = [], offsets: number[] = [];
  let at = 0;
  const add = (p: string | Uint8Array) => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); at += b.length; };
  const object = (head: string, stream?: string | Uint8Array) => {
    offsets.push(at);
    add(`${offsets.length} 0 obj\n${head}\n`);
    if (stream !== undefined) { add('stream\n'); add(stream); add('\nendstream\n'); }
    add('endobj\n');
  };
  add('%PDF-1.4\n%\u00e2\u00e3\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pt(width))} ${n(pt(height))}] /Contents 4 0 R /Resources << ${image ? '/XObject << /I 6 0 R >> ' : ''}/Font << /F 5 0 R >> >> >>`);
  object(`<< /Length ${enc.encode(draw).length} >>`, draw);
  object('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  if (image) object(`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.length} >>`, image.jpeg);
  const xref = at;
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return join(parts);
}
