# IDSnip

Free, on-device ID photo PWA. Read [PRD.md](PRD.md) before working. Section 0 covers how to work with the owner.

**Current milestone: M0** (prove the risky parts). The owner reports everything works on Windows, iOS and Android. Phone logs are still missing, see `docs/m0-findings.md`. Don't start M1 without a go-ahead.

Live M0 test site: https://id-snip.pages.dev (Cloudflare Pages, redeploys on every push).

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

## Commands (run in `m0/`)

- `npm ci` then `npm run build`: assembles `dist/`, downloads hash-checked models
- `npm run serve`: serves `dist/` at http://localhost:8788 with Cloudflare-like headers
- `npm test`: end-to-end checks in desktop Chromium; build first. Needs Playwright available.

## Rules that are easy to forget

- Only say something works on a phone if it was tried on that phone.
- One milestone at a time. Stop and wait for a go-ahead.
- When a decision changes, update the PRD and its decision log in the same commit.
- The repo is public: never commit photos of friends or family.
- `m0/` is throwaway. Don't build the real app on top of it.
