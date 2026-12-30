import type { ImageFormat, Size } from '../engine/types';

/** 'official-unopened': found on an official page that we couldn't open ourselves to confirm. */
export type Confidence = 'official' | 'official-unopened' | 'third-party' | 'our-default';
export interface Sourced<T> { value: T; confidence: Confidence; sourceUrl?: string; checkedOn?: string }

export interface PhotoPreset {
  id: string;
  country: string; // ISO 3166-1 alpha-2, 'XX' for custom
  label: string;
  physicalMm?: Sourced<Size>;
  outputPx: Sourced<Size>;
  dpi: number;
  background: Sourced<{ name: string; hex: string }>;
  formats: Sourced<ImageFormat[]>;
  maxBytes?: Sourced<number>;
  minBytes?: Sourced<number>;
  headHeightRatio: Sourced<{ min: number; target: number; max: number }>;
  topMarginRatio: number;
  isOfficialDocument: boolean;
  notes: string[];
}
