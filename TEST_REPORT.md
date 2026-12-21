# Test Report — vikukumar.github.io (profile site)

**Date:** 2026-10-17 · **Build under test:** Next.js 16.2.4 static export (`out/`) · **Browser:** Google Chrome (Playwright, `channel: "chrome"`) · **Host:** Windows, Node 24.14

## 1. Summary

| Layer | Tool | Result |
|---|---|---|
| Unit | Vitest + jsdom | **53 / 53 pass** (profile data, `cn`, GitHub library) |
| Integration | Vitest + Testing Library | **30 / 30 pass** (components rendered with real profile data and the real `github-data.json`) |
| End-to-end / UI | Playwright, 3 device profiles | **92 pass, 4 skipped, 0 failed, 0 flaky** |
| Accessibility | axe-core (WCAG 2.0/2.1 A + AA) | **0 violations** on desktop, tablet and mobile |
| Performance | Playwright navigation timing | Within budget on all 3 profiles |
| Load | autocannon, 10 → 250 connections | **0 errors / 0 timeouts**; 1 stage over the p99 budget (see F-1) |
| Build | `next build` | Passes (3 static pages) |

Total automated checks: **179** (83 unit/integration + 96 E2E, 4 skipped by design).

**Verdict:** The site is functionally correct, accessible and fast under load. Four real defects were found and fixed during testing (section 4). Open findings are mostly asset weight and pre-existing lint/config debt (section 5).

## 2. How to run

```
pnpm test                # unit + integration
pnpm test:coverage       # + coverage report in test-results/coverage
pnpm build; pnpm test:e2e  # E2E (serves ./out on :4173 automatically)
pnpm test:load           # load test (serves ./out on :4180; LOAD_DURATION=15 by default)
```

Artifacts are written to `test-results/` (git-ignored): `vitest.json`, `coverage/`, `playwright-report/`, `playwright.json`, `axe-*.json`, `perf-*.json`, `load.json`.

## 3. Results by layer

### 3.1 Unit tests (53)
- **Profile data integrity:** identity and link validity (https only), no duplicate skills/certifications/awards, every project has tags and http(s) links, AI skills present (RAG, fine-tuning, agents, Responsible AI, prompt).
- **Experience data:** every role has highlights, a story and story skills; newest-first ordering with no overlapping periods; exactly one "Present" role; no duplicates.
- **Company theming:** current company derives from the "Present" role (`Microsoft` → `microsoft`); a CSS palette exists for every company in the experience list; headline, summary and SEO description mention the current employer; README doesn't claim a stale employer.
- **GitHub library (`buildDashboard` + fetch helpers):** forks/archived excluded; precalculated vs derived language percentages; zero-size guard (no `NaN`); 30-language cap; event label mapping, invalid-timestamp drop, 8-event cap, relative-time formatting; yearly/monthly chart bucketing with the clock pinned; streak fallbacks; Bearer token sent only when valid (placeholders `""`, `"undefined"`, `"null"` ignored); error messages on 403/429; graceful degradation for orgs/languages.

### 3.2 Integration tests (30)
- Company icons: four-colour Microsoft mark, Infosys blue, NASSCOM orange, themed fallback, `aria-hidden`.
- Experience timeline, story (chronological order, narratives, skill tags, chapter numbering), skills grid, projects grid (safe external links), section, nav (anchors, mobile menu open/close), theme cycling system → dark → light → system with persistence, provider guard.
- GitHub stats against the real `public/github-data.json`: loading skeleton, all sections, yearly/monthly toggle, local-first fetch, fallback to live API, "sync limited" state when both fail, malformed JSON recovery.
- Regression tests for fixes D-1 and D-2 below.

**Coverage:** 79.7 % lines · 77.0 % branches · 83.6 % functions. `github.ts` 95 %, `github-stats.tsx` 98 %, all section components 100 %. Uncovered by unit tests (animation/scroll-only; they render in every E2E run, but only the 3D transforms and reduced-motion behaviour are asserted): `cursor-glow`, `hero-orbs`, `lenis-provider`, `parallax`, `scroll-progress`, `scroll-ticker`, `theme-script`, `scroll-scene`.

### 3.3 E2E / UI (96 tests × desktop 1440×900, iPad, Pixel 7)
Page load (200, title, description, OG image, canonical, no console errors, no failed requests, static assets, 404); every section present and a single `h1`; company theming (Microsoft palette resolves to `80 160 255`, light/dark switch, persistence across reload, OS colour-scheme honoured); company icons render with correct colours and non-zero size in both Experience and Story; Story chronological order; Experience newest-first; expanded AI skills; GitHub stats render from bundled data; chart toggle; education year; nav anchors; safe external links; no horizontal overflow; responsive hamburger; 3D perspective on story cards; 3D hover tilt; **reduced-motion disables 3D**; accessible names; image alt text; keyboard theme toggle.
Skipped by design (4): hover tilt and keyboard-toggle tests on the two touch profiles.

### 3.4 Performance (local static build, no network throttling)

| Profile | TTFB | FCP | Load | Transfer |
|---|---|---|---|---|
| Desktop | 31 ms | 596 ms | 655 ms | 929 KB |
| Tablet | 18 ms | 608 ms | 730 ms | 929 KB |
| Mobile | 34 ms | 872 ms | 1.22 s | 910 KB |

Budgets asserted: TTFB < 800 ms, FCP < 3 s, load < 6 s. These are un-throttled local numbers; real-world numbers over GitHub Pages will be higher.

### 3.5 Load test (autocannon, 15 s per stage, `serve` on localhost)

| Endpoint | Conns | Req/s | p50 | p99 | Errors |
|---|---|---|---|---|---|
| `/` | 10 / 50 / 100 / 250 | 1433 / 2079 / 2197 / 2023 | 6 / 23 / 45 / 122 ms | 14 / 36 / 64 / 153 ms | 0 |
| `/github-data.json` | 10 / 50 / 100 / 250 | 1276 / 1209 / 1086 / 1126 | 7 / 40 / 89 / 216 ms | 15 / 60 / 132 / 297 ms | 0 |
| `/favicon.png` | 10 / 50 / 100 / 250 | 139 / 147 / 198 / 196 | 72 / 365 / 766 / 1884 ms | 98 / 429 / 847 / **2227 ms** | 0 |

Budget: p99 ≤ 1 s, zero non-2xx/errors/timeouts. The page itself held ~2000 req/s with p99 < 160 ms at 250 concurrent connections. Only `favicon.png` at 250 connections breached the budget (finding F-1).

## 4. Defects found and fixed

| ID | Defect | Found by | Fix |
|---|---|---|---|
| D-1 | Icon-only links (GitHub, LinkedIn, email, project repo/demo) had **no accessible name** | axe `link-name` + E2E | Added `aria-label` support to `ButtonLink` and labels on all icon-only usages |
| D-2 | Certifications/awards `<ul>` contained `<div>` children (invalid list markup) | axe `list` | `RevealItem` gained an `as="li"` variant, used in both lists |
| D-3 | Theme toggle's accessible name didn't contain its visible text ("system") | axe `label-content-name-mismatch` | Label is now `Toggle theme <preference>` (the parenthesised form still failed axe's normalisation) |
| D-4 | Education section's large graduation year rendered **blank** (`split("-")` on an en-dash string) | E2E | Split on either dash |
| D-5 | Custom Tailwind colours (`text-brand`, `bg-card`, …) were never generated — the v4 setup ignored `tailwind.config.ts` | Code review before testing; confirmed by computed-style assertions | Registered colours via `@theme inline` in `globals.css` |
| D-6 | README still said "currently working at Infosys" | Unit test | Updated to Microsoft |

Test-side fixes (not product bugs): mock `matchMedia` must report a dark system theme; Playwright defaults to light; tablet width (810 px) is "mobile" to Playwright but uses the desktop nav, so layout tests key off viewport width.

## 5. Open findings (not changed)

| ID | Severity | Finding | Recommendation |
|---|---|---|---|
| F-1 | Medium | `public/favicon.png` is **583 KB** and is also the 24 px nav logo → p99 2.2 s at 250 connections; it loads on every visit | Resize/compress to ≤ 20 KB (e.g. 64×64 PNG/WebP) and ship proper icon sizes |
| F-2 | Low–Med | `github-data.json` is 401 KB, fetched client-side on every visit; first-load transfer ≈ 930 KB, JS+CSS ≈ 920 KB uncompressed | Trim unused fields in `scripts/fetch-github-data.mjs`; lazy-load the stats section; GitHub Pages gzip helps in production |
| F-3 | Low | 8 pre-existing ESLint errors: unused `Phone`, `SITE` in `page.tsx`; unused `Reveal`, `RevealItem` in `section.tsx`; 4 in `.github/modernize/.../guardModernizeDelegation.mjs`. Plus an `<img>` warning in `site-nav.tsx` | Remove unused imports |
| F-4 | Low | `tsc --noEmit` fails under TypeScript 6 with TS5101 (`baseUrl` deprecated). `next build` is unaffected | Add `"ignoreDeprecations": "6.0"` or migrate `paths` |
| F-5 | Low | `public/resume.pdf` is 7 KB, while the local resume PDFs are 398 KB / 32 KB. Tests only verify it returns 200 | Confirm the published file is the intended resume |
| F-6 | Info | Dev-mode console warning from Framer Motion: scroll `container` should have non-static position | Cosmetic |

Lint config note: `eslint.config.mjs` now also covers `.mjs` files and ignores `test-results/`, which cleared 17 `no-undef` errors in existing scripts.

## 6. Scope and limitations
- **Chrome only.** Firefox/Safari were not run. Playwright "tablet/mobile" are Chrome device emulation, not real devices.
- **Load test target is a local Node static server on the same machine as the load generator**, so absolute numbers are indicative; it measures payload weight and the build, not GitHub Pages/CDN behaviour.
- **No live GitHub API calls in tests** (mocked / bundled data) to avoid rate limits; the token path is unit-tested only.
- **Not covered:** visual-regression screenshots, Lighthouse scoring, WebGL/canvas pixel output of the background scene, security scanning, SEO crawling beyond meta tags.
- Colour-contrast was checked by axe only; it reported none, but axe can't evaluate text over the animated canvas background.
