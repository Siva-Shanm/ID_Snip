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
/** Enlarging up to this much still looked fine. Past it, say so. */
export const MAX_ENLARGE = 2;

// Background
/** Below the first share a pixel is all wall, and above the second it's all person. */
export const TIGHT = { from: 0.08, to: 0.94 };
/** Half the side of the closer look at the head, in head heights. */
export const CLOSE_REACH = 0.95;
/** Photos with less detail than this many times what the model takes in get a third, softened look. */
export const SOFT_LOOK_BELOW = 1.5;
/** Further than this from the solid outline, in head heights, the wide and the close look have to agree. */
export const AGREE_BEYOND = 0.015;
/** Nothing further out than this is kept, in head heights. */
export const STRAY_REACH = 0.11;
/** Anything at least this solid that isn't joined to the person is dropped. */
export const LOOSE_PIECE = 0.2;
/** Half the side of the square cut out around the head, in head heights. */
export const CUTOUT_REACH = 1.5;
/** The head ends where less than this share of its width is still filled. */
export const CROWN_COVER = 0.12;
/** Share of the outline that may blend into the new background. */
export const MAX_FAINT_EDGE = 0.35;

// Coat
/** Usual neck width as a share of the face's, for when hair or clothes hide the neck. */
export const FACE_TO_NECK = 0.66; // seven portraits measured 0.50 to 0.72
/** Necks measured outside this range, in face widths, are really hair or shoulders. */
export const NECK_RANGE = [0.45, 1] as const;

// Smaller files
/** SSIM a file needs before we call it "looks the same". */
export const SAME_LOOK = 0.985;
export const QUALITY_RANGE = [40, 95] as const;
/** Photos bigger than this many pixels are judged on sample squares of this size. */
export const SAMPLE_ABOVE = 1_500_000;
export const SAMPLE_TILE = 384;
/** When quality would fall under LOW_QUALITY, suggest the dimensions that would allow this instead. */
export const SUGGEST_QUALITY = 75;
export const PRINT_QUALITY = 92;
export const PRINT_DPI = 600;
/** iPhones refuse canvases over 16.7 million pixels. */
export const MAX_SHEET_PIXELS = 16_000_000;
export const SIGNATURE_LONG_EDGE = 1200;

// Checks before saving
export const MAX_LEAN = 3; // degrees
export const MAX_YAW = 12;
export const MAX_PITCH = 25; // two straight portraits measured 10 and 14
export const MAX_OFF_CENTRE = 0.04; // share of the width
export const BLINK = 0.5;
export const MOUTH_OPEN = 0.12;
export const SMILE = 0.45;
export const BLUR_FACE_SIZE = 160;
export const MIN_SHARPNESS = 10; // sharp portraits: 20 and 171. The same ones blurred: 0.5 and 7
export const MAX_SIDE_RATIO = 2.4; // ordinary side light: 1.3 and 2.0. brighter half over darker half, in linear light
export const MAX_GLARE = 0.03;
export const MAX_SHADOW = 0.12;
export const MAX_BACKDROP_SPREAD = 22;
export const MAX_BACKDROP_DISTANCE = 75;
