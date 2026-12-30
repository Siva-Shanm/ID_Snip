# IDSnip

ID and passport photos, made on your own device. Private, works offline, no server, and it hits an exact KB limit.

**Try it: https://id-snip.pages.dev**

![Four screens: choosing a size, lining up the head, changing the background, and saving](docs/images/screens.png)

## What it does

- Lines up the head for an India passport upload, a Kuwait passport, a Kuwait Civil ID, or any size you type in
- Swaps the background, fixes the light, and checks the result against the published rules
- Saves a JPG, PNG, WebP or PDF under a KB limit, or a print sheet with cut lines
- Makes any photo file smaller, and cleans up a photo of a signature
- Can put on a suit or blazer, for CVs and profile pictures only

It's a web app you can install. It's free, with no account, ads or watermark.

IDSnip helps you match published photo rules. It isn't connected to any government and can't promise your photo will be accepted. Check the current rules before you apply.

## Hitting a KB limit

Many forms refuse anything over, say, 200 KB. The app encodes the photo with MozJPEG at different quality levels and searches for the highest one that fits under 98% of the limit. It never changes the pixel size to get there, because the form often fixes that too. If even the lowest quality is too big, it says so instead of saving a file that breaks the rule quietly. One test feeds it random noise, the hardest picture there is to compress, and checks that the 630 × 810 file still comes out under 200,000 bytes.

## Privacy

- There's no server to send photos to. The site is static files.
- A strict Content Security Policy tells the browser to refuse every request to another site.
- Every browser test fails if the app so much as tries one.
- MediaPipe is pinned to 0.10.35, the last stable version we found without a telemetry address in it.
- Location and camera details are always removed. Tests read the saved files back to check.
- Photos and signatures are only ever in memory. They're gone when you close the app.

One exception: the host, Cloudflare, asks browsers to report failed page loads to it. Those reports never include photos.

## How it's built

React and TypeScript for the screens. The image work is plain code in web workers.

| Folder | What's in it |
|---|---|
| `src/engine` | Cropping, colour, cutout, coat, checks, encoding, PDF. No React |
| `src/workers` | Runs the engine off the main thread. The cutout model gets its own worker, so its memory is freed afterwards |
| `src/features` | One folder per tool |
| `src/presets` | The photo rules, each with its source and how sure we are |
| `models/manifest.json` | Every large file with its source, hash and licence |

Three models run on the device: MediaPipe Face Landmarker finds the face, MODNet cuts out the person, and MediaPipe's multiclass segmenter tells hair, skin and clothes apart for the coat. They download the first time they're needed, or all at once from Settings.

## Speed

Measured on 30 December 2026 in Chromium on a 4-core 2.1 GHz server, with `node scripts/measure.mjs`. Not measured on a phone yet.

| | Median |
|---|---|
| First visit on a simulated 9 Mbps 4G connection | 0.9 s |
| Open a 12-megapixel JPG | 0.25 s |
| Find the face | 0.8 s |
| Move a slider and see it | 17 ms |
| Save at a target KB | 0.34 s |
| Cut out the person | 4.2 s |

The app itself is 657 KB compressed, before the models.

## Known limits

- Kuwait's official pages refuse automated access, so those presets rely partly on unofficial sources. The app marks which facts are which.
- Fine hair against a busy background can leave rough edges. There's a brush for touching up.
- The coat needs a photo facing straight ahead. Turned heads, bulky collars and hidden necks may need adjusting by hand.
- iPhones can't list a web app in the share menu. A small Shortcut gets round that: see [docs/iphone-shortcut.md](docs/iphone-shortcut.md).
- Tested automatically in Chromium, Firefox and WebKit. WebKit isn't the same thing as Safari on an iPhone.

## Adding a photo size

Add one entry to `src/presets/presets.ts`. No other code changes. Every value needs a confidence level, and an official one needs a link and the date you read it. The unit tests check that.

## Running it

Needs Node 22.

```bash
npm ci
npm run dev
```

`npm test` runs the unit tests. For the browser tests, run `npm run build` and then `npm run test:e2e -- --project chromium-phone`.

Libraries, models and pictures are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The full plan and the reasons behind it are in [PRD.md](PRD.md).
