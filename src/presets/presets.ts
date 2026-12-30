import { maxKb, minKb } from '../engine/geometry/units';
import type { Size } from '../engine/types';
import type { PhotoPreset } from './types';

const KW_PASSPORT = 'https://e.gov.kw/sites/kgoenglish/Pages/Services/MOI/ApplyforPassport.aspx';
const KW_CIVIL = 'https://services.paci.gov.kw/cr/non-kuwaiti/photo?lang=en';
const VISAFOTO = 'https://visafoto.com/kuwait/id-card-application';
const TOI = 'https://timesofindia.indiatimes.com/world/middle-east/want-to-update-your-civil-id-photo-in-kuwait-heres-how-to-do-it-online-via-sahel/articleshow/123010632.cms';
const IN_PARIS = 'https://www.eoiparis.gov.in/content/Practical_Guidelines_Uploading_Photo_Signature_29_April_26.pdf';
const IN_REUNION = 'https://cgireunion.gov.in/public/upload_document/1763964460.pdf';
const PHOTOGOV = 'https://photogov.net/knowledge/requirements/indian-passport-photo-requirements/';
/** Both Indian PDFs were opened and read on this date. */
const OPENED = '2026-12-30';
/** No official colour code was found, so this is just a sensible blue. */
const BLUE = { name: 'Blue', hex: '#4A90D9' };

/** Adding a country should only ever mean adding an entry here. */
export const PRESETS: PhotoPreset[] = [
  {
    id: 'in-passport-upload', country: 'IN', label: 'India passport upload',
    outputPx: { value: { width: 630, height: 810 }, confidence: 'official', sourceUrl: IN_REUNION, checkedOn: OPENED },
    printMm: { value: { width: 35, height: 45 }, confidence: 'our-default' },
    dpi: 457,
    background: { value: { name: 'White', hex: '#FFFFFF' }, confidence: 'official', sourceUrl: IN_REUNION, checkedOn: OPENED },
    formats: { value: ['jpg'], confidence: 'official', sourceUrl: IN_PARIS, checkedOn: OPENED },
    maxBytes: { value: maxKb(200), confidence: 'official', sourceUrl: IN_PARIS, checkedOn: OPENED },
    minBytes: { value: minKb(10), confidence: 'third-party', sourceUrl: PHOTOGOV },
    headHeightRatio: { value: { min: 0.8, target: 0.82, max: 0.85 }, confidence: 'official', sourceUrl: IN_PARIS, checkedOn: OPENED },
    topMarginRatio: 0.07, isOfficialDocument: true,
    notes: [
      'Look straight at the camera with your eyes open and mouth closed.',
      'Take glasses off.',
      'Head coverings are only allowed for religious reasons, with the face visible from chin to forehead.',
      'The guidelines say photos should not be altered by software.',
    ],
  },
  {
    id: 'kw-passport', country: 'KW', label: 'Kuwait passport',
    physicalMm: { value: { width: 40, height: 50 }, confidence: 'official-unopened', sourceUrl: KW_PASSPORT },
    outputPx: { value: { width: 800, height: 1000 }, confidence: 'our-default' },
    minPx: { value: { width: 480, height: 600 }, confidence: 'our-default' }, // just over 300 DPI
    dpi: 508,
    background: { value: BLUE, confidence: 'official-unopened', sourceUrl: KW_PASSPORT },
    formats: { value: ['jpg'], confidence: 'our-default' },
    maxBytes: { value: maxKb(2000), confidence: 'our-default' },
    headHeightRatio: { value: { min: 0.7, target: 0.75, max: 0.8 }, confidence: 'our-default' },
    topMarginRatio: 0.1, isOfficialDocument: true,
    notes: [
      'Use a photo taken in the last 6 months.',
      'Keep hair off your face. A hijab is fine if the whole face is visible.',
      'No thick or coloured lenses.',
    ],
  },
  {
    id: 'kw-civil-id', country: 'KW', label: 'Kuwait Civil ID',
    physicalMm: { value: { width: 40, height: 60 }, confidence: 'third-party', sourceUrl: VISAFOTO },
    outputPx: { value: { width: 600, height: 900 }, confidence: 'our-default' },
    minPx: { value: { width: 500, height: 750 }, confidence: 'third-party', sourceUrl: TOI },
    dpi: 381,
    background: { value: BLUE, confidence: 'third-party', sourceUrl: VISAFOTO },
    formats: { value: ['jpg', 'png', 'pdf'], confidence: 'official-unopened', sourceUrl: KW_CIVIL },
    maxBytes: { value: maxKb(2000), confidence: 'official-unopened', sourceUrl: KW_CIVIL },
    headHeightRatio: { value: { min: 0.7, target: 0.75, max: 0.8 }, confidence: 'third-party', sourceUrl: TOI },
    topMarginRatio: 0.1, isOfficialDocument: true,
    notes: ['Sources disagree on the background: most say blue, one says white. Check before you upload.', 'They disagree on head size too. We use 70–80% from a news report. One photo site shows a smaller head, about 63%.'],
  },
];

/** India's rules for an uploaded signature. They give no pixel size, so the crop keeps its own shape. */
export const INDIA_SIGNATURE = { maxBytes: maxKb(100), sourceUrl: IN_PARIS, checkedOn: OPENED };
/** What to print: the official size, our assumption, or the pixels at their DPI. */
export const printSize = (p: PhotoPreset): Size => (p.physicalMm ?? p.printMm)?.value
  ?? { width: (p.outputPx.value.width / p.dpi) * 25.4, height: (p.outputPx.value.height / p.dpi) * 25.4 };

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** The pixels to save. Fixed where the rules fix them, otherwise no more than the photo has. `available` is the crop's height in photo pixels. DPI isn't rounded, so a PDF comes out at the exact size. */
export function outputFor(p: PhotoPreset, available: number): { out: Size; dpi: number } {
  const full = p.outputPx.value, least = p.minPx?.value;
  if (!least || available >= full.height) return { out: full, dpi: p.dpi };
  const g = gcd(full.width, full.height), unit = full.height / g, n = Math.max(Math.ceil(least.height / unit), Math.floor(available / unit));
  return { out: { width: (full.width / g) * n, height: unit * n }, dpi: (unit * n) / (printSize(p).height / 25.4) };
}

export interface CustomSize { id: string; label: string; width: number; height: number; mm?: { width: number; height: number }; dpi: number; maxBytes?: number; minBytes?: number }

export const customPreset = (c: CustomSize): PhotoPreset => {
  const ours = <T,>(value: T) => ({ value, confidence: 'our-default' as const });
  return {
    id: c.id, country: 'XX', label: c.label, dpi: c.dpi,
    physicalMm: c.mm && ours(c.mm),
    outputPx: ours({ width: c.width, height: c.height }),
    background: ours({ name: 'Any', hex: '#FFFFFF' }),
    formats: ours(['jpg', 'png', 'webp', 'pdf']),
    maxBytes: c.maxBytes === undefined ? undefined : ours(c.maxBytes),
    minBytes: c.minBytes === undefined ? undefined : ours(c.minBytes),
    headHeightRatio: ours({ min: 0.7, target: 0.75, max: 0.8 }),
    topMarginRatio: 0.1, isOfficialDocument: false, notes: [],
  };
};
