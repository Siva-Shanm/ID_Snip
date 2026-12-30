# IDSnip

Free, on-device ID photo PWA. Read [PRD.md](PRD.md) before working. Section 0 covers how to work with the owner.

**All milestones, M0 to M5, are built** and tested on desktop browsers. What's left only the owner can do: phone tests of everything since M1, a ruler check of a printed sheet, a verdict on cutouts and coats, a family test, and confirming the MIT licence.

https://id-snip.pages.dev is Cloudflare Pages and redeploys on every push.

## Hard constraints (PRD section 3; don't break without the owner agreeing)

1. Free: no paid services, licences, keys, ads or watermarks.
2. Photos, signatures and face data never leave the device.
3. No backend. Static files only.
4. No tracking or third-party requests, including telemetry inside dependencies. Only accepted exception: Cloudflare's NEL error reports (PRD 9.7).
5. Works offline once set up.
6. Works on iPhone.
7. Licence-clean: no AGPL, no non-commercial models.
8. Never claim "guaranteed accepted", "compliant" or "approved".
9. English only in v1.
10. Doesn't look AI-made (PRD section 10).

## Commands

- `npm ci`, then `npm run dev`
- `npm run build`: fetches hash-checked models, type-checks, builds `dist/`, checks file sizes
- `npm run preview`: serves `dist/` at http://localhost:4173 with Cloudflare-like headers
- `npm test`: unit tests. `npm run test:e2e -- --project chromium-phone`: browser tests, build first
- GitHub Actions runs the browser tests in Chromium, Firefox and WebKit on every push. Firefox opens a window, so without a screen use `xvfb-run -a`

## Where things are

- `src/engine/`: pure image code, no React. `src/workers/`: runs it off the main thread
- `src/presets/presets.ts`: the photo rules. `src/config/thresholds.ts`: every [TUNE] number
- `src/ui/text.ts`: every sentence the app shows
- `models/manifest.json`: large files, their hashes and licences. `coats/`: the coat pictures and where they came from
- `node scripts/measure.mjs`: times the speed targets in PRD 9.8

## Rules that are easy to forget

- Only say something works on a phone if it was tried on that phone.
- New features need a go-ahead from the owner first.
- Before a release, reopen the preset sources and update the dates.
- When a decision changes, update the PRD and its decision log in the same commit.
- The repo is public: never commit photos of friends or family.
- Never save signatures between sessions.
- Warnings never block a download. Only sourced rules get "Doesn't match".
