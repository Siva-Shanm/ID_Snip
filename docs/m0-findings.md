# M0 findings

**Owner's report, 30 December 2026: everything works on Windows, iOS and Android.** No logs, OS versions, timings or per-phone details were given yet, so the table below stays open on those. Everything under "Desktop" ran in Chromium on a Linux machine and says nothing about phones.

## Desktop results, 29 December 2026

| Item | Result |
|---|---|
| Paste button | Reads a clipboard image |
| 48 MP JPEG with sideways EXIF | Rotated correctly, scaled to 12 MP |
| Share target | Works online and with the server off. No POST reached the server while the service worker was active |
| MediaPipe 0.10.35, self-hosted | Works. No telemetry attempt seen |
| MediaPipe 1.5.0, self-hosted | Works. Tries to reach `odml.pa.googleapis.com`, CSP blocks it |
| MODNet, WASM, one thread | About 1.5 s per run for all three sizes |
| MODNet quality, one photo | Quantised (6.6 MB) erased part of the torso. Half precision (13 MB) and full (25.9 MB) looked clean |

## Live site, 29 December 2026

https://id-snip.pages.dev serves the same files as the local build, with our security headers. The import, face detection and MODNet pages work there in desktop Chromium.

**Accepted exception: Cloudflare adds a Network Error Logging (`NEL`) header.** It asks supporting browsers, such as Chrome, to report failed requests to `a.nel.cloudflare.com`. A report covers the connection (page address, error type, timing), never photo contents. CSP doesn't cover these reports, and page tests can't see them. Setting our own `NEL` header in `_headers` was tried and Cloudflare overwrote it. This conflicts with PRD constraint 4. The owner accepted it as an exception on 29 December 2026.

## MODNet sample from the owner, 29 December 2026

One portrait with a blurred city background (not committed, it's a watermarked photo). The owner's result, device and model size not recorded, showed a leftover smudge beside one ear and a greenish edge on the jacket. Rerun on desktop with all three sizes:

| Size | Smudge by the ear | Edges |
|---|---|---|
| Quantised | Yes | Thin fringe of the old background |
| Half precision | No | Same fringe |
| Full | No | Same fringe |

Half precision looked the same as full. Quantised has now failed on both photos tried. The fringe is what spill removal (PRD 8.8, M3) is for.

## Phones

Overall result from the owner: works on iOS and Android. Which of the Android phones were used wasn't stated. Still not recorded:

- Whether the Shortcut keeps full resolution (HEIC, Live Photo, 48 MP), and whether it opens Safari or the installed app
- MODNet speed on the iPhone, and whether five runs in a row survive
- OS versions and exact Android models

| Phone | OS version | 1 Shortcut + Paste | 2 Face detection | 3 MODNet | 4 Share target |
|---|---|---|---|---|---|
| iPhone 13 Pro | ? | works, details missing | works, details missing | works, details missing | n/a |
| Galaxy Note 20 | ? | n/a | not itemised | not itemised | not itemised |
| Galaxy A (1), model? | ? | n/a | not itemised | not itemised | not itemised |
| Galaxy A (2), model? | ? | n/a | not itemised | not itemised | not itemised |
| Honor, model? | ? | n/a | not itemised | not itemised | not itemised |

Type the phone and OS version on the first page, run the tests, tap **Copy results**, and send the text over.

### What to run

**1. Shortcut and Paste (iPhone).** Set up [the Shortcut](iphone-shortcut.md), then share: a normal HEIC photo, a Live Photo, and a 48 MP or larger photo. The 13 Pro's camera only takes 12 MP, so send one across from an Android phone that shoots 48 MP or more, as a file so it isn't shrunk. For each, compare the logged size with the size Photos shows. Also note the number of taps and whether Safari or the installed app opens.

**2. Face detection.** Use 0.10.35 on CPU, then GPU. Check the green lines sit on the eyes and chin, and wait over a minute for any "BLOCKED" line. Repeat with 1.5.0.

**3. MODNet (iPhone matters most).** Run half precision with 5 repeats on a normal 12 MP portrait. Look closely at the hair on blue using "actual size". Try the other two sizes. If the page reloads or dies, reopen it: it records that.

**4. Share target (Android).** In Chrome, open the site, choose **Install app** (not just a shortcut), then share a photo to it from Gallery. Repeat in airplane mode. Try sharing two photos. On the Honor, first check whether it has Google Play: without it, Chrome may not be able to install the app in a way that appears in the share menu.

## Recommendations

- MODNet: use half precision, drop quantised. Provisional, based on two photos on desktop.
- iPhone Shortcut and Paste: continue, provided the logs show full resolution.
- MediaPipe: continue with 0.10.35 pinned and the CSP block kept.
- Android share target: continue.

The owner gave the go-ahead for M1 on 30 December 2026. Shortcut resolution, iPhone timings and OS versions were still not recorded.
