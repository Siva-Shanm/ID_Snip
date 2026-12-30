import type { FileFormat, Size } from '../engine/types';

/** 'official-unopened': found on an official page that we couldn't open ourselves to confirm. */
export type Confidence = 'official' | 'official-unopened' | 'third-party' | 'our-default';
export interface Sourced<T> { value: T; confidence: Confidence; sourceUrl?: string; checkedOn?: string }

export interface PhotoPreset {
  id: string;
  country: string; // ISO 3166-1 alpha-2, 'XX' for custom
  label: string;
  physicalMm?: Sourced<Size>;
  /** Size on paper, when the rules only cover an upload. */
  printMm?: Sourced<Size>;
  outputPx: Sourced<Size>;
  /** Smallest size we'd save when the rules leave the pixels open, so a small photo isn't enlarged for nothing. */
  minPx?: Sourced<Size>;
  dpi: number;
  background: Sourced<{ name: string; hex: string }>;
  formats: Sourced<FileFormat[]>;
  maxBytes?: Sourced<number>;
  minBytes?: Sourced<number>;
  headHeightRatio: Sourced<{ min: number; target: number; max: number }>;
  topMarginRatio: number;
  isOfficialDocument: boolean;
  notes: string[];
}
