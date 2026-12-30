// Every number here is [TUNE]: picked by judgement, to be adjusted with real photos.
export const MAX_WORKING_PIXELS = 12_000_000;
export const PREVIEW_LONG_EDGE = 1200;
export const FACE_INPUT_LONG_EDGE = 1280;
/** Section sizes to try when no face is found, as a share of the photo's short edge. */
export const FACE_SECTIONS = [0.6, 0.3];
/** Crown above landmark 10 (upper forehead), as a share of forehead-to-chin height. */
export const CROWN_ABOVE_FOREHEAD = 0.42; // two test photos measured roughly 0.40 and 0.52
/** Half-height of the crown guide band, as a share of the frame. */
export const CROWN_BAND = 0.03;
/** Aim this far below a size limit. */
export const SIZE_SAFETY = 0.98;
export const MAX_JPEG_QUALITY = 95;
/** Below this, tell the person that detail was lost to meet the limit. */
export const LOW_QUALITY = 60;
export const MAX_STRAIGHTEN = 15;
export const HISTORY_LIMIT = 60;
