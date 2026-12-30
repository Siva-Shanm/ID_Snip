# IDSnip: Product Requirements Document

| | |
|---|---|
| **Status** | All milestones built and tested on desktop browsers. Still pending, all with the owner: phone tests since M1, a ruler check of a printed sheet, a verdict on cutouts and coats, a family test, and the licence |
| **Date** | 30 December 2026 |
| **Audience** | Claude Code, which will build this and keep discussing it with the owner |
| **Name** | IDSnip (working title, may change) |

---

## 0. Read this first (instructions for Claude Code)

This file is the full handover from a planning conversation you were not part of. Treat it as your context.

### 0.1 How to use this document

1. Read all of it before writing code.
2. In your first reply, do not build yet. Give the owner a short summary of your understanding, list anything contradictory or outdated, and ask only the questions in section 18 that block Milestone 0.
3. Create a `CLAUDE.md` in the repo root, under 60 lines, containing: a pointer to this PRD, the hard constraints from section 3, the commands to run/test/build, and the current milestone. Keep it updated.
4. Work one milestone at a time (section 15). Stop at the end of each, show what works, say what doesn't, and wait for a go-ahead.
5. When a decision changes, update this PRD and add a row to the decision log (section 17) in the same commit.

### 0.2 Requirement words

- **Must**: v1 is not done without it.
- **Should**: expected in v1, but can be dropped with the owner's agreement.
- **Could**: only if cheap.
- **[VERIFY]**: believed true but not proven. Test it or check the source before relying on it.
- **[TUNE]**: a starting number picked by judgement. Adjust with real photos.

### 0.3 How the owner likes to work

- Be direct and concise. No filler. If the short answer is complete, stop.
- Don't be a yes-man. Point out bad ideas and wrong assumptions, constructively.
- When offering options, give each a confidence score out of 10.
- Keep the tone casual. No decorative emojis.
- Never invent facts. If you don't know, say so or look it up.
- Recheck code and actually run it before saying it works.
- The owner is a third-year computer science student, so normal technical language is fine.

### 0.4 Honesty rules for progress reports

- Never say something works on iPhone unless it was tried on a real iPhone. Playwright's WebKit is not iOS Safari.
- Never mark a photo spec as verified unless you opened an official source yourself.
- If a test is skipped or a feature is faked with a placeholder, say so plainly.

---

## 1. What we are building

IDSnip is a free web app that turns an ordinary photo into a correctly sized ID or passport photo, on any phone or computer, without the photo ever leaving the device.

A person takes or picks a photo, chooses what it is for (for example "India passport upload"), lines up their head with a guide, optionally changes the background, and exports a file that meets the pixel and KB limits. They can also print several copies on one sheet, resize a signature, or compress any photo.

### 1.1 Why it should exist

- Official portals have fussy rules: exact pixels, KB limits, specific background colours.
- Many existing tools charge, add watermarks, or upload your face to a server.
- Friends and family need this from time to time and shouldn't need Photoshop.

### 1.2 Who it is for

| User | Situation | What they need |
|---|---|---|
| Friends and family (main) | On a phone, one-off task, not technical | Few steps, plain words, nothing to configure |
| The owner | Uses it, maintains it | Easy to add presets, no running costs |
| Portfolio viewers | Recruiters and developers looking at the repo or demo | A fast demo, clean code, a clear README |

### 1.3 Success criteria

1. A family member goes from photo to exported India passport file **in under 2 minutes** without help.
2. The India preset always outputs exactly 630 × 810 px and at most 200 KB.
3. After setup, the installed app works fully in airplane mode.
4. Automated tests prove that no photo data, analytics or other third-party request leaves the device.
5. It costs nothing to run and nothing to use.

### 1.4 Not goals

- Guaranteeing that a government will accept a photo.
- Being a general photo editor.
- Covering every country.
- Making money.

---

## 2. Platform decision

**IDSnip is an installable web app (PWA).** One codebase covers Windows, macOS, Linux, Android, iOS and iPadOS.

Why, given the constraints:

- Everything must be free, which rules out Apple's $99/year developer programme.
- The owner has no Mac, so building and debugging a native iOS app is impractical.
- Sideloading with a free Apple ID expires after 7 days, which is useless for family.
- A PWA needs only free static hosting.

The cost of this choice is the iPhone share menu. iOS does not let web apps register as share targets, so iPhone uses an Apple Shortcut instead (section 7.3).

Keep the image engine separate from the UI so the app could be wrapped with Capacitor later. Do not add Capacitor now.

### 2.1 Supported browsers

| Platform | Target | Share menu |
|---|---|---|
| Android | Current Chrome, installed. Test Samsung Internet too. | Yes, Web Share Target |
| iPhone / iPad | Safari on iOS 17 or later | Through the Apple Shortcut |
| Windows, macOS, Linux | Current Chrome and Edge, Firefox, Safari 17+ | Not required |

---

## 3. Hard constraints

These override everything else in this document. Don't break one without the owner agreeing.

1. **Free.** No paid services, licences, stores or API keys, for the owner or for users. No ads, watermarks or paywalls.
2. **On-device only.** Photos, signatures and derived face data are never sent anywhere.
3. **No backend.** Static files only. No accounts, database, cloud functions or cloud AI.
4. **No tracking.** No analytics, telemetry, crash reporting, or third-party fonts, scripts or CDNs. This includes telemetry inside dependencies (section 9.4). One accepted exception: the host's own error reports (section 9.7).
5. **Works offline** once set up.
6. **Works on iPhone.** It is a v1 requirement, not an extra.
7. **Licence-clean.** Every library, model and image must allow free public use. No AGPL. No non-commercial models.
8. **Honest wording.** Never claim "guaranteed accepted", "compliant" or "approved".
9. **English only** in v1.
10. **Doesn't look AI-made** (section 10).

**What "no cloud" means:** a static host delivers the app files on the first visit and for updates. That is the only network use. No processing happens there.

---

## 4. Scope

### 4.1 In v1

| # | Feature | Priority | Milestone |
|---|---|---|---|
| F1 | Import: camera, gallery, file, drag and drop, paste | Must | M1 |
| F2 | Android share menu | Must | M1 |
| F3 | iPhone Shortcut and Paste flow | Must, if M0 proves it works | M0, M1 |
| F4 | Presets: Kuwait passport, Kuwait Civil ID, India passport upload | Must | M1 |
| F5 | Custom size in mm, cm, inches or px, with DPI and KB limits | Must | M1 |
| F6 | Crop with head-position guides and auto-align | Must | M1 |
| F7 | Editing tools | Must | M1 |
| F8 | Export to JPG, PNG, WebP, PDF | Must | M1, M2 |
| F9 | Metadata removal | Must | M1 |
| F10 | Compression: target size for JPG presets in M1. Lossless, visually lossless and the compress flow in M2 | Must | M1, M2 |
| F11 | Print sheet | Must | M2 |
| F12 | Signature resizer | Must | M2 |
| F13 | Pre-export checks | Must | M2 |
| F14 | Background remover and changer | Must | M3 |
| F15 | Coat overlay | Should, only if quality is acceptable | M4 |
| F16 | Full offline use and install guidance | Must | M1, hardened in M5 |

### 4.2 Later

Arabic with right-to-left layout, more countries, batch compress and convert, dark mode, native wrapper.

### 4.3 Deliberately excluded

- Skin smoothing, face reshaping, beauty filters, AI enhancement, AI upscaling
- Generative AI of any kind, including AI-generated clothing
- Stickers, text, frames, creative filters
- HEIC export
- Uniforms, badges or insignia in the coat feature
- Accounts, sync, cloud backup

Reason: they either change what the person looks like, break the offline or free rules, or turn a focused tool into a cluttered one.

---

## 5. User flows

### 5.1 Main flow

1. **Home, pick what it's for.** The presets drawn at their relative sizes, *Another size*, then *Make a photo file smaller* and *Clean up a signature*. Sources and check dates sit below. A photo can also be dropped or pasted here.
2. **What the photo needs.** Background colour, rules and how to take a good one, before the photo is chosen.
3. **Add a photo.** Take one or choose one.
4. **Line up.** The app detects the face, straightens and crops automatically. The person can adjust it.
5. **Edit (optional).** Light, colour, background, coat.
6. **Check.** Short list of possible problems, each with a fix where one exists.
7. **Export.** Format, compression and file size shown before saving. Save, share, or make a print sheet.

If a photo arrives first (share menu, paste, drop), ask what to do with it, then join the same flow.

### 5.2 Compress flow

Add photo, choose mode, compare before and after, export. No crop required. It must preserve the original dimensions unless the person changes them.

### 5.3 Signature flow

Add photo of a signature on paper, crop, clean up, choose size and KB limit, export.

### 5.4 First run

- Usable immediately without installing.
- Show an install prompt only after the first successful export, or from Settings. Never block on first load.
- Settings has **Set up offline use**, listing each download pack with its size, and a tested "Ready offline" status.
- In the installed app, offer that setup once, clearly.

---

## 6. Photo specs and presets

### 6.1 Preset data

| | Kuwait passport | Kuwait Civil ID | India passport upload |
|---|---|---|---|
| **id** | `kw-passport` | `kw-civil-id` | `in-passport-upload` |
| **Physical size** | 40 × 50 mm | 40 × 60 mm | None official for the upload. Ratio matches 35 × 45 mm |
| **Output pixels** | 800 × 1000 (our choice) | 600 × 900 (our choice) | **630 × 810 exactly** |
| **Fewest pixels, for small photos** | 480 × 600 (our choice, just over 300 DPI) | 500 × 750 (unofficial source) | Same, it's fixed |
| **DPI tag** | 508, less for small photos | 381, less for small photos | 457 |
| **Background** | Blue | Blue | White |
| **Max file size** | None found. Default to 2 MB | 2 MB | Use **200 KB** (see 6.2) |
| **Formats** | None found. Default to JPG | JPG, JPEG, PNG, PDF | JPG |
| **Head height, crown to chin** | 70–80% [VERIFY] | 70–80% [VERIFY] | 80–85% |
| **Status** | Partly verified | Partly verified | Mostly verified |

### 6.2 Where each fact comes from

| Fact | Source | Confidence |
|---|---|---|
| Kuwait passport: 4 × 5 cm, blue background, photo under 6 months old, straight face, hair off the face, hijab allowed with full face visible, no thick or coloured lenses, no blur or red-eye | [Kuwait Government Online](https://e.gov.kw/sites/kgoenglish/Pages/Services/MOI/ApplyforPassport.aspx) | High, official. The page gives no pixels, format or KB limit |
| Civil ID: 2 MB max, JPEG, JPG, PNG or PDF | [PACI photo update page](https://services.paci.gov.kw/cr/non-kuwaiti/photo?lang=en) | High, official |
| Civil ID: 4 × 6 cm, blue background, 500–800 × 700–1000 px | [Visafoto](https://visafoto.com/kuwait/id-card-application) and other photo sites | Medium. One site listed white. Visafoto's [other page](https://visafoto.com/kw-id-card-4x6cm-photo) gives a 38 mm head, about 63%, which conflicts with 70–80% |
| Civil ID: 500×700 to 800×1000 px | [Kuwait Local](https://kuwaitlocal.com/news/steps-to-update-your-photo-on-civil-id) | Medium, unofficial |
| Civil ID: about 500×750 px, face 70–80% of frame | [Times of India](https://timesofindia.indiatimes.com/world/middle-east/want-to-update-your-civil-id-photo-in-kuwait-heres-how-to-do-it-online-via-sahel/articleshow/123010632.cms) | Medium, news |
| India: 630 × 810 px, white background, face 80–85%, eyes open, mouth closed, glasses off, head not tilted, "unaltered by computer software" | [Indian mission guidelines](https://cgireunion.gov.in/public/upload_document/1763964460.pdf) | High, official |
| India: up to 200 KB photo and 100 KB signature. Face measured from top of hair to chin | [Embassy of India, Paris, April 2026](https://www.eoiparis.gov.in/content/Practical_Guidelines_Uploading_Photo_Signature_29_April_26.pdf) | High, official, worded as "generally" |
| India: under 250 KB photo, JPEG, signature up to 100 KB, and only 12 upload attempts | [Upload instructions PDF](https://assets.ctfassets.net/xxg4p8gt3sg6/65N7mZz0hfj57DM1VlnLA2/284bfc9bd711eda8a8564dad5019cc70/PASSPORT_SEVA_PHOTO_UPLOAD_INSTUCTIONS.pdf) | Medium, publisher unclear |
| India: 10 KB minimum | [PhotoGov](https://photogov.net/knowledge/requirements/indian-passport-photo-requirements/) | Low, third party |

**KB conflict:** sources say 200 KB or 250 KB. Targeting 200 KB satisfies both.

**Recheck, 30 December 2026:** both Indian PDFs were read again and every number still matches. The Kuwait government and PACI pages still refuse automated access, and so did Times of India.

**Editing conflict:** Indian guidelines say photos must be unaltered by software, yet the Paris embassy's guide tells applicants to remove the background and replace it with white. So a background swap is common practice but still technically against the general wording. Warn; don't block. Retouching and coats have no such support.

**Blue background:** no official colour code was found. Offer one sensible blue plus a colour picker, and don't call it "the official blue".

### 6.3 Preset rules

- Presets live in one typed data file, not scattered through components.
- Every preset shows its source link and last-checked date in the UI.
- `verified` applies per field. Unverified fields are labelled in the preset details.
- `official-unopened` marks facts from an official page we couldn't open ourselves to confirm. Today that covers the Kuwait government and PACI pages, which refused automated access.
- Before each release, reopen the official sources and update the dates.
- Adding a country must need only data, no new code.

```ts
type Confidence = 'official' | 'official-unopened' | 'third-party' | 'our-default';

interface Sourced<T> {
  value: T;
  confidence: Confidence;
  sourceUrl?: string;
  checkedOn?: string; // ISO date
}

interface PhotoPreset {
  id: string;
  country: string;               // ISO 3166-1 alpha-2, 'XX' for custom
  label: string;
  physicalMm?: Sourced<{ width: number; height: number }>;
  printMm?: Sourced<{ width: number; height: number }>; // print size when the official size is digital only
  outputPx: Sourced<{ width: number; height: number }>;
  dpi: number;
  background: Sourced<{ name: string; hex: string }>;
  formats: Sourced<Array<'jpg' | 'png' | 'webp' | 'pdf'>>;
  maxBytes?: Sourced<number>;
  minBytes?: Sourced<number>;
  headHeightRatio: Sourced<{ min: number; target: number; max: number }>;
  topMarginRatio: number;        // empty space above the crown
  isOfficialDocument: boolean;   // controls the alteration warnings
  notes: string[];
}
```

### 6.4 Units

- `px = mm / 25.4 × dpi`, rounded to the nearest pixel at the end only.
- Treat 1 KB as 1000 bytes and 1 MB as 1,000,000 bytes for maximum limits, so files pass whichever definition a portal uses. For minimum limits use 1024.
- Default DPI for custom physical sizes: 300, with 600 available.

---

## 7. Import and sharing

### 7.1 Import (F1)

- Accept JPG, PNG, WebP, HEIC and HEIF.
- Detect the type from file bytes, not the extension.
- Camera on phones: `<input type="file" accept="image/*" capture="user">`, with a separate option for gallery. On desktop, a `getUserMedia` webcam view is a Could.
- Apply EXIF orientation when decoding.
- HEIC: try the browser's own decoder first (Safari has one). Otherwise lazy-load a WebAssembly decoder.
- Convert everything to sRGB. iPhone photos are often Display P3, so skipping this shifts skin tones.
- Large photos must not crash phones. iOS Safari limits a canvas to 16,777,216 pixels, and a 48 MP photo exceeds that. Downscale on decode to a working image of at most 12 MP [TUNE].
- Reject unsupported or corrupt files with a plain explanation.

### 7.2 Android share menu (F2)

Use Web Share Target in the manifest:

```json
{
  "share_target": {
    "action": "/share-target",
    "method": "POST",
    "enctype": "multipart/form-data",
    "params": {
      "files": [{ "name": "photo", "accept": ["image/*"] }]
    }
  }
}
```

- The service worker intercepts the POST, stores the file temporarily in IndexedDB, and responds with a 303 redirect to `/import?source=share`.
- The import page reads the file and deletes the temporary copy straight away. Clear leftovers on startup.
- The app must be installed for this to appear. Explain that in the install guide.
- If several photos are shared, use the first and say so.
- It must work offline and must never let the POST reach the host.

### 7.3 iPhone share menu (F3)

**Target flow:** Photos → Share → *IDSnip* shortcut → site opens → tap **Paste photo** → continue.

Shortcut steps (exact action names may differ between iOS versions):

1. Accept images from the share sheet.
2. Convert to JPEG at the highest quality, with metadata off.
3. Copy to clipboard.
4. Open `https://<host>/import?source=shortcut`.

On `/import?source=shortcut`, show one large **Paste photo** button. It calls `navigator.clipboard.read()` from the tap. iOS will show its own Paste confirmation. Also support the standard `paste` event, and show a *Choose from Photos instead* button.

**All of this is unproven and is the first thing to test (M0).** Questions to answer on a real iPhone:

- Does the image arrive at full resolution? Is it re-encoded, and as what type?
- Does it work with a HEIC original, a Live Photo and a 48 MP photo?
- Does the link open in Safari or in the installed app? Expected: Safari.
- How many taps in total?

**Known limits to explain to users in simple words:**

- Safari and the home-screen app store data separately. Safari can also delete a site's stored data after 7 days of Safari use without visiting the site. The home-screen app is exempt from that rule. So the Shortcut route may need internet, while the home-screen app is the dependable offline route.
- Each person adds the shortcut once, from an iCloud link. Somebody with an iPhone has to create the shortcut and generate that link. Claude Code can't do this. Provide exact written steps and keep the link in one config value.

**Fallback if it fails M0:** drop the Shortcut, and make "open IDSnip, choose photo" the iPhone flow. Tell the owner before dropping it, since they strongly want the share menu.

### 7.4 Sharing out

Use `navigator.share({ files })` when `navigator.canShare` allows it, so iPhone users can save straight to Photos. Otherwise download. On iPhone, prefer Share over download, because downloads go to the Files app and confuse people.

---

## 8. Feature requirements

### 8.1 Crop and head guides (F6)

**Measurements needed:** eye positions, chin, and crown (top of hair).

- Eyes and chin come from face landmarks.
- As built in M3: once the person is cut out, the app walks up from the forehead to where the hair or head covering ends, and refits the photo if nobody has adjusted it yet. That happens by itself if the background pack is saved, or on devices that surely aren't on mobile data. Otherwise there's a button with the download size.
- Landmark models do not mark the top of the hair. Get the crown from the person or hair mask when available. Otherwise estimate it from face height and label the line as approximate. The user can always drag it.

**Auto-align:**

1. Rotate so the line between the eyes is level.
2. `headHeight = chinY − crownY`
3. `cropHeight = headHeight / preset.headHeightRatio.target`
4. `cropWidth = cropHeight × (outputWidth / outputHeight)`
5. Centre horizontally on the face midline.
6. Place the crown at `topMarginRatio × cropHeight` from the top.

Starting values [TUNE]: India target 0.82, top margin 0.07. Kuwait target 0.75, top margin 0.10.

**UI behaviour:**

- Crop frame stays fixed. The photo moves under it with drag, pinch, wheel and keyboard.
- Guides show the crown range, chin range and centre line. The current head percentage is shown as text too, never colour alone.
- *Reset to auto* button.
- Works by hand if no face is found. If several faces are found, let the user pick one.
- If the crop goes past the photo's edge: fill with the background colour when a background replacement is active. Otherwise say part of the frame is empty and list it as not matching the rules. Export still works.
- Never stretch the image. One of the India instruction PDFs tells people to turn off aspect ratio when resizing. Don't copy that.

### 8.2 Editing (F7)

| Tool | Notes |
|---|---|
| Rotate 90°, straighten | Straighten from −15° to +15° |
| Flip horizontal | Warn that a mirrored face isn't accurate for ID use |
| Brightness, exposure, contrast | |
| White balance | Temperature and tint, plus a neutral-point picker |
| Shadows, highlights | Should |
| Saturation | Small range only |
| Sharpen | Light, capped to avoid halos |
| Undo, redo, reset | At least 30 steps |
| Hold to compare | Shows the original |

- Editing is **non-destructive**: store parameters, and render from the original each time.
- Preview on a reduced copy, export from the full working image, using the same code for both.
- For official presets, say that some offices don't accept edited photos. Don't nag on every slider.

**Render order:** decode and orient → downscale to working size → rotate and flip → light and colour → person mask → background → coat → crop and resize → sharpen → encode.

As built in M1, crop and resize come before light and colour. The preview works on a reduced copy too, so both do the same thing, and a phone never has to colour 12 million pixels.

### 8.3 Pre-export checks (F13)

Results are **OK**, **Doesn't match**, **Worth checking** or **Couldn't check**. Never "pass", "fail" or "compliant".

**Doesn't match** is for limits we have a source for and can measure: head size, background, empty space, file type, KB. Everything else is our own hint, so it's only **Worth checking**.

| Check | Method |
|---|---|
| Resolution | Enlarged to more than 200%. Below that it's stated as a fact, not a warning |
| Head size | Head height against the preset range |
| Head tilt or turn | Eye-line angle and face transformation from landmarks |
| Centring | Face midline against the frame centre |
| Eyes closed, mouth open, smile | Face expression scores |
| Blur | Variance of the Laplacian over the face area |
| Lighting | Uneven left/right brightness, clipped highlights or shadows |
| Background | Colour distance and evenness beside the head, skipping hair and shoulders when the person is cut out |
| Outline | Share of the cut edge that nearly matches the new background |
| Alterations | Lists background change, coat or flip if used on an official preset |
| File limits | Exact pixels, format and bytes, measured on the **actual output file** |

- Each warning says what's wrong and what to do about it.
- **Nothing blocks export.** What doesn't match is repeated on every tab, in the Check list, above the Download button, once more in a dialog when it's pressed, and after saving. The print sheet does the same.
- One button puts right what it can: position, level, flip and background.
- Glasses, age of the photo and head coverings can't be checked reliably. Show these as a short reminder list from the preset notes.
- All thresholds are [TUNE] and live in one file.

### 8.4 Compression (F10)

"As small as possible without losing any quality" is not fully achievable. True lossless saves little on JPEGs. The app offers three honest modes:

**A. Lossless**

- *Untouched JPEG:* remove unneeded metadata without decoding or re-encoding, so pixels stay identical. Keep the ICC colour profile. If orientation isn't normal, keep a minimal orientation tag, because removing it would turn the photo sideways.
- *Untouched PNG:* optimise with OxiPNG and keep pixels identical.
- *Edited photo:* there's no original encoding left to preserve. Output PNG or lossless WebP, and explain that a lossless JPG isn't possible after editing.
- If the result isn't smaller, keep the original picture data and say so. Hidden details are still removed.
- Better JPEG savings need a `jpegtran`-style WebAssembly tool. No suitable ready-made npm package was found during planning. Could, not Must.

**B. Visually lossless (default)**

- Binary-search the lowest quality whose similarity score stays above a threshold. Start with SSIM on luminance ≥ 0.985 [TUNE], checked by eye on real faces.
- Compare against the resized, edited image, not the original.
- JPG through MozJPEG. WebP through libwebp.
- Never re-encode a file that is already smaller than the result.

**C. Target size**

- Input: a maximum in KB, optionally a minimum.
- Binary-search the **highest** quality that fits, aiming 2% below the limit.
- Keep exact pixel dimensions for presets. In the general compress flow, offer downscaling only if quality would drop below about 60 [TUNE], and ask first.
- Always check the real byte count of the final file.
- If a minimum can't be reached at top quality, say so. Don't pad files secretly.

Show original size, new size and percentage saved, with a zoomable before/after comparison.

As built in M2: these modes live in the compress flow. ID photos always use the best quality that fits the limit. Similarity is measured on sample squares, and the worst ones decide. Photos over 12 MP are reduced to 12 MP when re-encoded, and the app says so. Lossless mode keeps full size.

### 8.5 Export (F8, F9)

| Format | Use | Notes |
|---|---|---|
| JPG | Default for ID photos | Flatten transparency onto the chosen background |
| PNG | Lossless, transparency | |
| WebP | Smallest general sharing | Warn that official portals often reject it |
| PDF | Printing, portals that ask for it | Page at the exact physical size, JPEG embedded without re-encoding twice |

- Disable formats a preset doesn't list, with *Use anyway*.
- **Metadata:** strip GPS, camera, dates, thumbnails and everything else by default, on every export, with no toggle needed.
- Write the correct DPI: JFIF density for JPG, `pHYs` for PNG. WebP has no standard field for it.
- Filenames: `idsnip-<preset>-<width>x<height>.<ext>`. Never include a person's name.
- Preview the real encoded file, with its real size, before saving.
- Desktop Firefox saves WebP and PDF files and also opens them in a new tab. That's its default, not ours.

### 8.6 Print sheet (F11)

- Paper: 4 × 6 in (101.6 × 152.4 mm), A4, and custom.
- Output: PDF at exact physical size, and JPG at 300 or 600 DPI for photo shops.
- Tries portrait and landscape and picks whichever fits more photos.
- Options: number of copies, margin, gap, thin cut lines.
- Message: *Print at 100% or "actual size". Turn off "fit to page".* Include a small 50 mm check ruler on A4 sheets.

`perRow = floor((usableWidth + gap) / (photoWidth + gap))`, and the same for rows.

Use these as unit tests. Gap is 2 mm. Margins are 3 mm on 4 × 6 and 5 mm on A4:

| Photo | 4 × 6 in | A4 |
|---|---|---|
| 35 × 45 mm | 8 (landscape, 4 × 2) | 30 (portrait, 5 × 6) |
| 40 × 50 mm | 4 (portrait, 2 × 2) | 20 (portrait, 4 × 5) |
| 40 × 60 mm | 4 (portrait, 2 × 2) | 18 (landscape, 6 × 3) |

For the India preset, whose official upload is digital only, print at 35 × 45 mm and label that as our assumption.

### 8.7 Signature resizer (F12)

- Crop, rotate and optionally correct perspective (Could).
- Clean-up: even out paper shading with an adaptive threshold, keep smooth ink edges, and remove specks. Controls for ink darkness and threshold.
- Ink: keep original, black or dark blue. Background: white or transparent.
- Size in px or mm, with a KB limit.
- **India passport signature** preset: JPG, at most 100 KB, white background. No official pixel size was found, so don't invent one. Keep the shape of the crop.
- Doesn't need any AI model.
- Signatures are sensitive. Never save them between sessions.

### 8.8 Background remover and changer (F14)

One tool. Remove the background, then choose what goes behind.

- Choices: white, blue, custom colour, transparent. Solid colours only.
- Transparent is only available for PNG and lossless or lossy WebP. If the user picks JPG, fill it with the preset's colour, say so, and offer PNG.
- Edge touch-up: keep and erase brushes, size, softness, zoom, and undo.
- Edge feather and shift sliders.
- As built in M3: the model sees only the area around the head, at about 512 px on the short side. It runs in its own worker, which is closed after each photo to free memory. Cancel closes it early.
- As built in M3: the model looks more than once. A wide look finds the person, a closer one of the head does the hair and ears, and photos with little detail get a third, softened look. The close look is trusted right along the outline, further out all of them must agree, and pieces not joined to the person are dropped. This removed blurry lights that one look had kept in small, compressed copies.
- Known weak spot: hair in nearly the same colour as what's behind it can still come out pale. The Keep brush fixes it.
- As built in M3: the wall's colour is estimated around each soft edge and taken out (a fast version of blur-fusion foreground estimation). A colour-guided filter was tried too and left specks, so it isn't used.
- As built in M3: if the crop moves past what was cut out, it cuts again by itself.
- If the page died during a cutout, it doesn't start by itself next time.
- **Remove colour spill:** a photo taken against a green wall leaves green edges in hair. Correct edge colours before compositing.
- Runs in a Web Worker with progress and Cancel.
- Target time: under 5 s on a mid-range phone, under 2 s on a laptop [TUNE]. Not met on the build machine: about 6 s with two looks and 8 to 9 s with three, where one look took 3 to 4 s. Not measured on a phone yet.

**Warning for official presets**, shown on the Background tab and again in the checks. The app never changes the background without a tap:

> **Some passport offices don't accept edited photos.** A plain wall in the right colour is always safer. If you change the background, check the rules for your application first.

### 8.9 Coat overlay (F15)

Makes the person look like they're wearing a formal coat. The owner asked for this "only if possible". It is possible with image templates and not with offline AI generation on ordinary phones.

**Templates**

- 4 to 6 coats in men's and women's cuts, for example navy, charcoal and black.
- Photographed or rendered straight on, with even light and a transparent background, at least 1500 px wide.
- Each has two layers: *back collar* (behind the neck) and *front* (over the body).
- Each has anchor points: neck left and right, collar centre, shoulder left and right.
- **Images must be CC0, similarly free, or made by the owner.** Record source and licence for each. Never scrape shop photos. Until real ones exist, use an obvious grey placeholder and don't call the feature finished.

**Placement**

1. Requires a background cutout first.
2. Find the jaw, the neck width and the shoulder line, from landmarks and the clothes, skin and hair masks.
3. Fit the template using position, scale and rotation. A light warp for shoulder slope is a Should.
4. Stack from back to front: background, back collar, neck and head, front of coat, then hair that falls in front of the shoulders.
5. Remove original clothing that shows outside the coat, filling with the new background.
6. Match the coat's brightness and warmth to the photo within a limited range. Add a soft shadow under the chin and collar.
7. Handles to move, scale, rotate and adjust width.

**Known weak spots:** long hair, tilted bodies, bulky clothes, bare shoulders and strong side lighting. When fit confidence is low, say so and start in manual mode.

**As built, 30 December 2026**

- Two cuts, a suit with a tie and a blazer, in black, charcoal and navy. They're named after the clothes, not men and women, so anyone can wear either.
- Made from two public-domain NASA photos: clothes only, recoloured, no badges. See `coats/SOURCES.md`. They're 1467 and 1308 px wide, a bit under the 1500 asked for. An ID photo never shows them that large.
- The back collar is a drawn shape in the coat's lining colour, not a second picture.
- The old collar is painted over with the person's own neck colour. The slope of the shoulders isn't warped.
- Picking a coat changes the background as well, because it needs the cutout.
- A coat is taken off when switching to an official preset.
- Low confidence means: a head covering, a neck that can't be seen, or a turned head. The app says so. The controls are always open.
- Tried on 16 people: 15 from public-domain NASA portraits and one sample photo. Claude's own count is 14 believable. The two failures were a turned head and a spacesuit ring mistaken for skin. The fit was adjusted on these same photos, so expect a bit worse on new ones. **The owner's verdict is still open.**

**Rules**

- For official document presets, the tool is hidden behind *Show anyway* with this warning:

> **This changes how you look in the photo.** Don't use it for passports, visas or government IDs. It's fine for CVs, profile pictures, and college or office IDs that allow it.

- Plain civilian coats only.

**Quality gate:** test on at least 10 varied photos with consent. The owner decides whether it ships. If fewer than 7 of 10 look believable after minor adjustment, ship v1 without it.

---

## 9. Technical design

### 9.1 Stack

| Area | Choice | Why |
|---|---|---|
| Language | TypeScript, strict | Safer image maths |
| UI | React | Familiar, well documented |
| Build | Vite | Fast, simple |
| PWA | `vite-plugin-pwa` in `injectManifest` mode | Needs a custom service worker for share target |
| State | Zustand | Small |
| Styling | Plain CSS with variables and CSS modules | Avoids the generic component-library look |
| Workers | Comlink | Easier worker calls |
| JPG, PNG, WebP | `@jsquash/jpeg` (MozJPEG), `@jsquash/png`, `@jsquash/webp`, `@jsquash/oxipng` | Apache-2.0, small WebAssembly codecs |
| PDF | Our own small writer | A page with JPEGs, lines and one note needs about 60 lines, so no library |
| Storage | `idb` over IndexedDB | |
| Face landmarks | MediaPipe Face Landmarker | On-device. Gives chin, eyes, tilt and expressions |
| Background | MODNet through `onnxruntime-web` | Made for portraits, soft hair edges, Apache-2.0 |
| Hair, skin, clothes masks | MediaPipe multiclass selfie segmenter | Separate hair and clothes classes for the coat |
| HEIC fallback | `libheif-js` or `heic-to`, lazy-loaded | Only for browsers without HEIC support |
| Tests | Vitest, Playwright | |

Versions on npm on 29 December 2026, for reference: React 19.3, Vite 8.4, vite-plugin-pwa 2.0, TypeScript 7.1, Vitest 5.1, Playwright 1.66, onnxruntime-web 1.31, tasks-vision 1.5. Check that they work together, commit the lockfile, and avoid unnecessary new dependencies.

### 9.2 Download packs

The core app must load fast. Heavy parts load only when needed, then stay cached.

| Pack | Contents | Approximate raw size | Loaded |
|---|---|---|---|
| Core | UI, crop, edit, codecs, print, signature | Goal: under 2 MB compressed | First visit |
| Face | MediaPipe runtime and landmarker | 11.2 MB (0.10.35) + 3.8 MB | First ID photo |
| Background | ONNX runtime (WASM-only build) and MODNet at half precision | 14.9 MB + 13 MB | First background change, or finding the top of the head |
| Coat | Multiclass segmenter and coat images | 16.4 MB + 0.25 MB | First coat use |
| HEIC | Decoder | Measure it | First HEIC file, if needed |

- Show the size before a large download, and don't start one silently on mobile data where that can be detected.
- The app must stay useful if a pack isn't downloaded.
- **Cloudflare Pages limits each file to 25 MiB (26,214,400 bytes).** MODNet is 25,888,640 bytes at full precision, which only just fits, 13 MB at half precision and 6.6 MB quantised. Compare hair quality before choosing. In a first desktop test the quantised version erased part of the body.
- The default and WebGPU builds of `onnxruntime-web` 1.31.1 load WASM files of 28 to 30 MB, over that limit. Use the WASM-only build.
- Self-host all models and WebAssembly files. Save each file's source URL, version, licence and SHA-256 in `models/manifest.json`.

**M3 comparison:** before committing to two runtimes, test whether the multiclass segmenter alone gives acceptable edges. If so, drop MODNet and the ONNX runtime. It works at 256 × 256, so rough hair edges are expected. BiRefNet (MIT) is a higher-quality option but probably too heavy for phones.

**Result, 30 December 2026:** tried on 18 portraits with long, curly, short and grey hair, a hijab, and different skin tones, mostly public-domain NASA photos. The segmenter left faint pieces of flags and emblems and thinned some clothing. MODNet was cleaner and kept curls and long hair, so it stays.

### 9.3 Structure

```
/
├─ CLAUDE.md
├─ PRD.md
├─ README.md
├─ THIRD_PARTY_NOTICES.md
├─ docs/
│  ├─ iphone-shortcut.md
│  └─ m0-findings.md
├─ coats/                 # full-size coat pictures and their sources
├─ public/
│  ├─ _headers            # Cloudflare security headers
│  ├─ models/             # downloaded by the build, not in git
│  ├─ coats/              # small pictures for the picker
│  └─ icons/
├─ src/
│  ├─ app/                # routes, layout, install and offline UI
│  ├─ features/           # import, crop, adjust, background, coat,
│  │                      # checks, compress, export, print, signature
│  ├─ engine/             # pure image code, no React, no DOM where possible
│  │  ├─ decode/
│  │  ├─ geometry/
│  │  ├─ render/
│  │  ├─ encode/
│  │  ├─ metadata/
│  │  ├─ checks/
│  │  └─ vision/          # one interface per model, swappable
│  ├─ workers/
│  ├─ presets/
│  ├─ config/             # app name, URLs, thresholds
│  ├─ ui/                 # shared components and tokens
│  └─ sw.ts
└─ tests/
   ├─ unit/
   ├─ e2e/
   └─ fixtures/           # licence-clean images only
```

- `engine/` never imports from `features/` or React.
- The app name comes from one config value, because it may change.

### 9.4 Privacy enforcement

**Known issue:** `@mediapipe/tasks-vision` 1.5.0 contains a telemetry endpoint, `https://odml.pa.googleapis.com/v1/log`, and there's a [public issue about undocumented telemetry](https://github.com/google-ai-edge/mediapipe/issues/6291). This breaks our constraints unless blocked. Its default path also loads files from a Google CDN, so point it at self-hosted files.

The endpoint is in every stable release from 1.0.0 to 1.5.0 and was not found in 0.10.35. On desktop Chromium both 0.10.35 and 1.5.0 work with the CSP below, and only 1.5.0 attempts the request. Phones are untested.

In M0, confirm the library still works when that request is blocked. If it doesn't, pin an older version that has no telemetry, or replace it.

Block it with a Content Security Policy in `_headers`:

```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(self), geolocation=(), microphone=()
```

Tighten or fix this after testing. Never solve a CSP problem by allowing a third-party domain.

An automated test must run the whole flow and **fail on any request to another origin**, including blocked attempts it can detect. If telemetry attempts are blocked by CSP but still made, record that as an accepted exception and look for a cleaner fix.

### 9.5 State

```ts
interface EditState {
  sourceId: string;
  presetId: string;
  geometry: {
    rotateQuarter: 0 | 1 | 2 | 3;
    straightenDeg: number;
    flipX: boolean;
    crop: { cx: number; cy: number; height: number }; // normalised to source
  };
  head?: { crown: Point; chin: Point; source: 'auto' | 'measured' | 'manual' }; // points, so they survive rotation
  adjust: {
    exposure: number; brightness: number; contrast: number;
    temperature: number; tint: number; saturation: number;
    shadows: number; highlights: number; sharpen: number;
  };
  backdrop?: { colour: string; feather: number; shift: number; strokes: Stroke[] }; // colour is hex or 'clear'
  coat?: { id: string; x: number; y: number; scale: number; rotation: number; widthScale: number };
}
```

- Undo history stores states, never bitmaps.
- Photos stay in memory and are gone when the app closes. Save only custom presets, settings and downloaded packs.
- Warn before leaving with unsaved work.
- Release bitmaps and object URLs explicitly. iPhones kill pages that use too much memory.

### 9.6 Offline behaviour

- Precache the core app. Cache packs in versioned caches after checking their hashes.
- Call `navigator.storage.persist()` in the installed app, and handle refusal and `QuotaExceededError`.
- "Ready offline" must come from checking that every required file is actually cached.
- Updates: download in the background, then offer *Update ready*. Never reload during an edit.
- Don't download a model again when only the UI changed.

### 9.7 Hosting

- **Cloudflare Pages, free plan:** supports the custom headers we need. Limit is 25 MiB per file.
- GitHub Pages is the backup but doesn't support custom headers. In that case use a CSP `<meta>` tag, which can't do everything headers can.
- Use the free subdomain. No paid domain.
- **Accepted exception to constraint 4:** Cloudflare adds a `NEL` header to our `pages.dev` site, which asks Chrome to report failed requests to Cloudflare. It can't be removed through `_headers` and carries no photo data. Privacy wording must not claim that nothing at all is reported. See `docs/m0-findings.md`.
- Run the ONNX runtime single-threaded at first. Multi-threading needs cross-origin isolation headers, so add it only if speed demands it.
- Creating accounts and publishing the site are the owner's actions. Ask before doing either.

### 9.8 Performance targets [TUNE]

| Action | Mid-range phone | Laptop |
|---|---|---|
| Core app usable, first visit on 4G | under 3 s | under 1.5 s |
| Decode a 12 MP photo | under 1.5 s | under 0.5 s |
| Slider response | under 50 ms | under 16 ms |
| Face detection, already loaded | under 1 s | under 0.3 s |
| Export at a target KB | under 3 s | under 1 s |

**Measured, 30 December 2026** with `node scripts/measure.mjs`, Chromium on a 4-core 2.1 GHz server. Slowing the page down four times is only a rough stand-in for a phone, and doesn't slow the workers. No phone has been timed yet.

| Action | This computer | Page slowed 4× | Laptop target |
|---|---|---|---|
| First visit, 9 Mbps 4G | 0.9 s | 1.0 s | met |
| Open a 12 MP JPG | 0.25 s | 0.74 s | met |
| Slider to screen | 17 ms | 30 ms | about met (16 ms) |
| Find the face, already downloaded | 0.8 s | 0.8 s | **missed** (0.3 s). Includes starting the model |
| Save at a target KB | 0.34 s | 0.89 s | met |
| Cut out the person | 4.2 s | 4.5 s | none set |
| Fit a coat | 1.8 s | 1.4 s | none set |

Anything over 300 ms shows progress. Heavy work never runs on the main thread.

---

## 10. Design

### 10.1 Direction

It should feel like a small, well-made utility: closer to a photo shop's tools than a startup's landing page. The owner's only demands are **clean** and **not AI-looking**.

**Avoid:**

- Gradients, glows, glass effects, blurred blobs
- Purple or violet palettes, and cream backgrounds with serif headings
- Sparkle or magic-wand icons, and words like "magic", "AI-powered", "seamless", "effortless"
- Giant hero sections, marketing copy inside the app
- Grids of identical rounded cards with an icon on top
- Large corner radii and big soft shadows everywhere
- Emojis as icons
- Coloured pill badges on everything

**Do:**

- Make the photo the biggest thing on screen.
- Go straight into the tool. No landing page before it.
- Use lines, spacing and type for structure instead of boxes.
- Use a real measurement feel: rulers, millimetre labels, crop marks. It suits the subject.

### 10.2 Starting tokens

| Token | Value | Use |
|---|---|---|
| Ink | `#1B1D1F` | Text |
| Muted | `#5C6266` | Secondary text |
| Surface | `#FFFFFF` | Panels |
| Workspace | `#E9EBEC` | Neutral area around the photo |
| Line | `#D0D4D6` | Dividers |
| Accent | `#0B5D4E` | Main action, selection |
| Warning | `#8A4B00` | Warnings, always with text |

- One accent only. The workspace stays neutral so it doesn't distort how skin tones look.
- System fonts. Tabular numbers for sizes.
- Corner radius 4 to 6 px. Shadows only on things that truly float.
- Simple line icons from one set, with text labels on all main tools.
- Motion under 200 ms, only to explain a change, and off under `prefers-reduced-motion`.

### 10.3 Layout

- **Phone:** photo on top, tool controls below, tool tabs along the bottom, main action always reachable with a thumb. Respect safe areas. Designed first at 360 px wide.
- **Desktop:** photo in the centre, tools on the left, settings on the right.
- **Tabs:** Size, Light, Background, Coat, Check, Save. Background and Coat appear when they're built.
- Touch targets at least 44 × 44 px.

### 10.4 Words

Short, plain, slightly dry. A bit of humour is welcome in low-stakes moments. **Never joke in warnings about rejection, privacy or data loss.**

| Moment | Text |
|---|---|
| Empty state | Add a photo to get started. |
| No face found | Can't find a face. Line it up yourself, or try another photo. |
| Blur | This one's a bit blurry. Hold still and try again. |
| Eyes closed | Looks like you blinked. |
| Under the limit | 187 KB. Fits the 200 KB limit. |
| Not smaller | This file's already as small as it gets without losing quality. |
| Offline ready | Everything's saved on this device. No internet needed. |
| Privacy | Your photos stay on this device. |

### 10.5 Accessibility

- Aim for WCAG 2.2 AA.
- Everything works with a keyboard, including moving and resizing the crop.
- Real labels, visible focus, live announcements for progress and results.
- Never rely on colour alone.
- Works at 200% zoom.

Checked by a test on every screen with axe-core, which only finds part of what can go wrong. Nobody has tried it with a screen reader yet.

---

## 11. Settings and help

- Set up offline use, with pack sizes and status
- Clear saved data
- Install guide for this device
- iPhone share menu setup
- Default units
- About: version, source code link, licences, preset sources, and this statement:

> IDSnip helps you match published photo rules. It isn't connected to any government and can't promise your photo will be accepted. Check the current rules before you apply.

---

## 12. Edge cases

| Case | Expected behaviour |
|---|---|
| Photo is sideways | Orientation is fixed on import |
| 48 MP photo on an older iPhone | Downscaled safely, no crash |
| Photo smaller than the output | Save fewer pixels where the rules allow it. Where they fix the size, enlarge with a Lanczos filter and always say by how much. Warn above 200%. Never AI upscaling |
| Several faces | Pick one |
| Baby lying down, or any age | Manual crop always works. Never guess or display age |
| Hijab or turban | Crown is the top of the covering. Never flagged as an error by itself. Show the preset's own rule text |
| Bald head, large hair | Crown line can be dragged |
| White shirt on a white background | Touch-up brush available, check for a poor edge |
| Transparent PNG imported | Shown on a checkerboard, flattened for JPG |
| Animated image | First frame, and say so |
| Clipboard empty or not an image | Plain message plus the gallery button |
| Clipboard permission denied | Explain and offer the gallery button |
| Pack download interrupted | Resume or retry, never half-installed |
| Storage full | Say what to clear, and keep the core app working |
| WebAssembly or GPU unavailable | Fall back to CPU, or hide the feature with a reason |
| Tab closed by iOS due to memory | Reopens cleanly on Home |

---

## 13. Testing

### 13.1 Unit

- Unit conversion, crop maths, auto-align geometry
- Print layout table in 8.6
- Preset validation: every field present, every official value has a source and date
- Target-size search with a fake encoder, including impossible limits
- Metadata: GPS gone, orientation right, colour profile kept in lossless mode, DPI correct
- Lossless mode decodes to identical pixels

### 13.2 End to end

- Full flow for all three presets. **Reopen the exported file** and check pixels, bytes, format and DPI.
- India output is exactly 630 × 810 and at most 200,000 bytes, over a varied set of photos
- Share target POST, online and offline
- Everything offline after setup
- No requests to other origins
- Chromium, Firefox and WebKit, at phone and desktop sizes

### 13.3 By hand on real devices

At least one real Android phone and one real iPhone, for: camera, share menu or Shortcut, Paste, export to Photos, install, airplane mode, HEIC, a very large photo, and background removal. Print one A4 and one 4 × 6 sheet and **measure them with a ruler**.

### 13.4 Test photos

Use licence-clean photos with a range of skin tones, hair types, head coverings, ages and lighting. Never commit photos of friends or family to a public repo. Check that face detection, brightness checks and background removal work equally well across skin tones.

---

## 14. Licences

- Project licence: MIT, subject to the owner's confirmation.
- `THIRD_PARTY_NOTICES.md` lists every library, model and coat image with its licence.

| Item | Licence | Decision |
|---|---|---|
| jSquash packages, MODNet | Apache-2.0. The WebP one contains libwebp (BSD-3-Clause), the OxiPNG one OxiPNG (MIT) | Use |
| MediaPipe `tasks-vision` | Apache-2.0 | Use 0.10.35, with telemetry blocked. The three Face Landmarker model cards all say Apache-2.0 (read 30 December 2026). Check any other model file separately [VERIFY] |
| `onnxruntime-web`, React, Vite, Zustand | MIT | Use |
| `libheif-js`, `heic-to` | LGPL-3.0 | Use as a separate, unmodified, lazy-loaded file with notices |
| `@imgly/background-removal` | AGPL-3.0 | **Don't use** |
| BRIA RMBG models | Non-commercial | **Don't use** |
| BiRefNet | MIT | Allowed, probably too heavy |

---

## 15. Milestones

Stop after each one for review.

### M0: Prove the risky parts

Small throwaway tests, deployed to a real HTTPS address.

1. iPhone Shortcut and Paste (section 7.3)
2. MediaPipe with telemetry blocked and files self-hosted, on iPhone and Android
3. MODNet on iPhone: speed, memory, hair quality
4. Android share target

**Done when:** `docs/m0-findings.md` records device, OS version, result and recommendation for each. The owner decides whether to continue with, change or drop each part. If no iPhone is available, mark items 1 to 3 as untested and don't present them as working.

### M1: Usable core

Import, Android share, iPhone route, presets, custom size, crop and guides, editing, JPG and PNG export, target-size search for JPG, metadata removal, offline core, install. The crown is estimated from the face and can be dragged; the mask that could find it comes later.

**Done when:** all three presets export correct files on a real phone in airplane mode.

### M2: Files and printing

All compression modes, WebP, PDF, print sheet, signature resizer, pre-export checks.

**Done when:** the KB tests pass and printed sheets measure correctly, within 0.5 mm.

### M3: Background

Remover, colours, transparency, touch-up, spill removal, warnings.

**Done when:** results are acceptable to the owner on at least 10 varied photos, including long and curly hair, and it runs on the test iPhone without crashing.

### M4: Coat

Template system, placement, layers, matching, manual handles.

**Done when:** it passes the quality gate in 8.9, or the owner agrees to leave it out.

### M5: Polish and portfolio

Accessibility pass, performance pass, real family testing, preset source recheck, README.

README should cover: what it does, a live demo, screenshots, how the KB targeting works, how privacy is enforced and tested, the architecture, known limits, and how to add a preset. The portfolio angle is **"private, offline, no server, hits an exact KB limit"**. State only numbers that were actually measured.

---

## 16. Risks

| Risk | Likelihood | Impact | Plan |
|---|---|---|---|
| iPhone Shortcut is unreliable or loses quality | Medium | High | Test first. Fall back to choosing the photo in the app |
| No iPhone for testing | Low, an iPhone 13 Pro is available | High | Needed for M0, not just M1. Don't claim iPhone support without it |
| Models are too slow or heavy on older phones | Medium | Medium | Smaller models, optional packs, manual tools |
| Poor hair edges | High | Medium | Matting model, spill removal, brushes |
| Coat looks fake | High | Low | Built last, quality gate, may be dropped |
| No suitable free coat images | Medium | Low | Owner photographs some |
| Photo rules change | High | Medium | Sources and dates on every preset, recheck each release |
| Dependency telemetry | Confirmed | High | CSP and automated network test |
| Browser deletes stored data | Medium | Medium | Installed app, persistent storage, readiness check |
| Name confusion | Confirmed similar app | Low | "IDSnap" is an existing ID photo app on the App Store. Name is easy to change |

---

## 17. Decision log

| Decision | Reason | Rejected |
|---|---|---|
| PWA | Free, every platform, no Mac | Capacitor or Flutter (Apple fee, Mac), native apps, sideloading |
| Apple Shortcut for iPhone sharing | iOS has no share target for web apps | Paid native app |
| All processing on the device | Privacy, no costs, offline | Any server or cloud API |
| Kuwait and India first | What friends and family need | Launching with 100+ unverified presets |
| Three compression modes | "Smallest with zero loss" isn't physically possible | A single vague slider |
| India limit of 200 KB | Satisfies both published figures | 250 KB |
| Background swap allowed, with a warning | Owner wants it. Kuwait needs blue. An Indian embassy guide describes it | Blocking it |
| No beauty or AI retouching | Changes the person's appearance | "All feasible editing" |
| Coat through templates | Offline AI generation is too heavy | Generative models |
| Coat hidden on official presets | It alters the person's appearance | Offering it equally everywhere |
| Metadata always removed | No reason to keep it in an ID photo | A toggle |
| HEIC import only | Export is difficult and rarely useful | HEIC export |
| English only for now | Owner's choice | Arabic in v1. Still use logical CSS properties and keep text in one file so it's easier later |
| Host on Cloudflare Pages | Supports the custom security headers | GitHub Pages |
| Accept Cloudflare's `NEL` error reports | Can't be turned off, no photo data, and the host already sees every visit | Moving to GitHub Pages and losing custom headers |
| Target-size search moved into M1 | The India export can't promise 200 KB without it | Waiting for M2 |
| Estimated, draggable crown in M1 | Face models stop at the forehead | Adding a 16 MB mask model to M1 |
| MediaPipe pinned to 0.10.35 | Last stable version found without the telemetry endpoint | 1.x with only the CSP block |
| Search the photo in sections if no face is found | The model misses heads under roughly a quarter of the picture | Asking people to stand closer |
| Face finder falls back to the page | WebKit's worker had no WebGL in our tests, and MediaPipe needs it. The page freezes briefly instead | Worker only |
| Write PDFs ourselves | We only place JPEGs, lines and one note on a page. Checked with Poppler | `pdf-lib`, a large dependency last updated in 2022 |
| Compression modes only in the compress flow | An ID photo should use the quality its limit allows, so a choice there only confuses | Mode picker on the Save tab |
| Re-encoded photos stop at 12 MP | Phones run out of memory above that | Full size, with crashes |
| Similarity measured on sample squares | Full-frame checks take too long on 12 MP photos | Whole-image SSIM |
| Warn when head size relies on our guessed crown | The number looks exact but isn't until someone checks the line | Showing it as OK |
| Tabs renamed Light and Save, clearer steps on every screen | Owner asked for clearer instructions after M1 | Adjust and Export |
| M0 test pages deleted | The site now serves the real app | Keeping them |
| Warnings repeat in several places but nothing blocks a download | Owner's request, 30 December 2026 | Blocking empty areas, or a single quiet hint |
| Small photos are saved with fewer pixels when the rules leave that open | Kuwait's pixel sizes are our own choice, so enlarging to reach them only added blur and a warning | Always 800 × 1000 and 600 × 900 |
| Enlarging up to 200% is stated, not warned about | India fixes 630 × 810, and moderate enlarging looked fine | A warning at 101% |
| MODNet at half precision, not the multiclass segmenter | Cleaner on 18 portraits | One runtime less, with worse edges |
| Two or three looks per cutout, not one | Owner asked for cleaner cutouts, 30 December 2026. Removes stray blobs and halos | One look, about twice as fast |
| Top of the head measured from the cutout | Removes the guess, and most of the manual work | Always asking people to drag the line |
| M4 and M5 built in one go | Owner's request, 30 December 2026 | Stopping after each milestone |
| Coats made from NASA photos | Real cloth, free to use, and nobody had to photograph any | Drawn coats, stock photos with unclear licences |
| Picking a coat sets the background too | One tap instead of an error message | Asking people to change the background first |
| Short screens use the side-by-side layout | At 200% zoom or on a phone held sideways, the tabs were out of view | Scrolling to reach them |
| axe-core added for tests only | Finds accessibility mistakes on every push. MPL-2.0, and never shipped | Checking by hand only |
| Name: IDSnip, for now | Owner's choice | Deadpan, Sit Still, Unsmile, Straightface and others were discussed |

---

## 18. Open questions for the owner

**Needed for M0 (answered 29 December 2026)**

1. iPhone 13 Pro. iOS version still to be noted.
2. Two Samsung Galaxy A phones, an Honor and a Galaxy Note 20. Exact models still to be noted.
3. Cloudflare Pages.

**Can wait**

4. Public or private repo at first? Is the MIT licence okay?
5. ~~Coat photos.~~ Answered: made from public-domain NASA photos.
6. Has anyone in the family recently had a Kuwait Civil ID or passport photo accepted? Its size and background would help confirm the unofficial values.
7. Is IDSnip final, given that IDSnap already exists?

---

## 19. Definition of done for v1

- [ ] Every Must feature works on a real Android phone, a real iPhone and a desktop browser
- [ ] All tests pass, including the no-external-requests test
- [ ] Installed app works in airplane mode, including background removal
- [ ] Every preset has a source and a check date from release week
- [ ] No placeholder images, text or fake features remain
- [ ] Third-party notices are complete
- [ ] A family member has exported a photo without help
- [ ] README and `CLAUDE.md` match what was built
- [ ] Running cost is zero
