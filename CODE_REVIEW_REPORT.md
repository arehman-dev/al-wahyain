# Al-Wahyain — Code Review Report

| Field | Value |
| :--- | :--- |
| **Repository** | `arehman-dev/al-wahyain` |
| **Branch / Commit reviewed** | `main` @ `2a44e3f04f707d2304d29a2a194f71c9dfcc57d8` |
| **Commit subject** | `refactor(pre-v1.3): strip Sarf mode, embed Ahmed Yar Urdu I'rab in Tafseer/Translation, pin all 21 raw SHA-256 sources, and update docs` |
| **Review date** | 2026-12-18 |
| **Local checkout** | `/home/alyan-hammad/al-wahyain` |
| **Review dimensions** | Architecture, Data Integrity, Security, UI, Tests & Docs |
| **Environment** | Node `v22.20.0`, npm `10.9.3`, Linux |

---

## 1. Executive summary

Al-Wahyain is a well-structured, offline-first Quranic study workstation with an unusually strong emphasis on **source fidelity and cryptographic provenance**. The server is cleanly modular, the read-only corpus / writable user database split is sound, and Electron hardening is above average. TypeScript typechecking, the production build, and the full automated test suite all pass locally.

The main risks are not in the happy path. They are:

1. **Integrity claims outrun what is actually verified in public CI.** The manifest pins 21 raw files, but a clean clone contains only 4; the verifier silently skips the missing ones and still reports `ok: true`.
2. **CI never exercises the real corpus.** Four local-database gates are skipped when `data/quran_study.db` is absent, so the 6,236-verse corpus, 77,429 words, translations, and provenance are only checked on a developer machine.
3. **A fresh clone cannot run the app** because no DB provisioning step is documented.
4. **Security-critical code lacks tests** — most notably the custom HTML sanitizer — and a few CSP/CORS/ Electron sandbox defaults can be tightened.
5. **Failure handling in the UI is weak:** API errors are logged to the console only, and a failed integrity gate yields a blank-looking application.

Overall assessment: **solid architecture and data governance; needs stronger CI truthfulness, onboarding documentation, error surfacing, and targeted tests before a v1.3 release.**

---

## 2. Verification performed

All checks were run from the cloned repository root.

| Command | Result | Notes |
| :--- | :--- | :--- |
| `git clone https://github.com/arehman-dev/al-wahyain.git` | Passed | Clean checkout at `2a44e3f`. |
| `npm ci --no-audit --no-fund` | Passed | 408 packages. `EBADENGINE` warnings: `jsdom@30.1.3` requires Node `^22.22.2 \|\| ^24.15.0 \|\| >=26`; local Node was `22.20.0`. |
| `npm run typecheck` | Passed | `tsc --noEmit`, no errors. |
| `npm test` | Passed | 27 tests total: **23 pass, 4 skip, 0 fail**. Skips are all local-DB gates. |
| `npm run build` | Passed | Vite 8.3.5, 1,983 modules. Main JS `488.58 kB` (`132.48 kB` gzip); modals split into separate chunks. |

Representative test output:

```text
# tests 27
# pass 23
# fail 0
# skipped 4
```

The four skipped tests are:

- `G1 — Local DB: words has 0 translation_ur_2 / translation_en_2 and corpus_provenance >= 15 valid rows`
- `G3 & G5 — Local DB: verifySacredTextIntegrity passes and all 6,236 ayahs.text_tanzil_uthmani match Tanzil byte-for-byte`
- `G4 — Local DB: Completeness & Translation Integrity`
- `G6 — Local DB: 0 BOM/bidi marks in ayahs, 0 invalid root/POS tags, and no user tables in corpus DB`

---

## 3. Scope and method

The review covered:

- Repository root metadata: `README.md`, `package.json`, `SOURCES.yaml`, `NOTICE.md`, `LICENSE`, `manifests/raw.sha256`, `.github/workflows/ci.yml`.
- Server: `server/index.mjs`, `config.mjs`, `dbContext.mjs`, `httpUtils.mjs`, `sacredTextVerifier.mjs`, all five `server/routes/*.mjs`, `server/start.mjs`, `scripts/lexicalSearch.mjs` (referenced), and corpus scripts inventory.
- Frontend: `src/App.tsx`, all top-level hooks in `src/hooks/`, `src/services/api.ts`, `src/utils/sanitizeHtml.ts`, `src/utils/qcfFontLoader.ts`, and a grep-driven pass over all `dangerouslySetInnerHTML` usages.
- Desktop: `electron/main.mjs`, `electron/preload.cjs`, `electron/afterPack.cjs`.
- Tests: both `tests/*.test.mjs` files and the CI workflow.
- Documentation: `README.md`, `docs/DESIGN_MAP.md`, `docs/ARCHITECTURE_AND_GUIDE.md`.

Method: static reading, targeted grep searches, line-count inventory, and execution of the project's own verification commands. No live user-data database was available in the clone.

---

## 4. Detailed findings by dimension

### 4.1 Architecture

#### Strengths

- **Composable zero-framework server.** `server/index.mjs` (172 lines) only wires configuration, DB context, CORS/CSRF guards, and five route handlers. It stays well under the project's own 400-line guard.
- **Correct database separation.** `server/dbContext.mjs` opens `quran_study.db` with `{ readOnly: true }` and `user_study.db` writable, attaching the corpus as `corpus_db` with `?mode=ro` for cross-database joins. This protects scholarly data from annotation writes.
- **Hook-based frontend composition.** `App.tsx` is 195 lines and delegates to `useStudyPreferences`, `useQuranData`, `useStudyAnnotations`, `useStudyDialogs`, and `useKeyboardNavigation`, plus host components for views and modals.
- **Real code splitting.** The production build emitted separate chunks for `SearchModal`, `OmnibarModal`, `RootExplorerModal`, `StudySuiteModal`, and others.

#### Concerns

| ID | Finding | Location | Impact |
| :--- | :--- | :--- | :--- |
| A-01 | **User-DB init failures are silently warned.** `userDb` can remain `null`, but user routes still call `userDb.prepare(...)`. | `server/dbContext.mjs:74–76`; `server/routes/userRoutes.mjs:29,81,146` | Bookmarks/notes/highlights return 500 with no health indicator. |
| A-02 | **Unbounded fire-and-forget audio caching.** `/api/audio/cache-surah` launches an async loop over every verse with no concurrency limit, cancellation, or completion tracking. | `server/routes/assetsRoutes.mjs:124–139` | Repeated calls can trigger thousands of outbound fetches and writes after server shutdown. |
| A-03 | **Side effect inside a React state updater.** `pendingManualPageRef.current` is mutated inside the `setActiveMushafPage` updater. | `src/hooks/useQuranData.ts:257–263` | Impure updater; risk of double side effects under React StrictMode. |
| A-04 | **No global error boundary or retry state.** Fetch failures are only `console.error`’d; `loading` covers ayahs only. | `useQuranData.ts:37,50,65`; `useStudyAnnotations.ts:39–41` | Users see empty or stale views on API failure. |
| A-05 | **Large components remain.** `MushafSinglePage.tsx` 632, `SubHeaderToolbar.tsx` 629, `SearchModal.tsx` 584, `OmnibarModal.tsx` 529 lines. | `src/components/*` | The modularity gate checks only 3 files (`README.md:83`), so most UI complexity is unguarded. |

There is also a duplicate `/api/integrity` handler: it is handled directly in `server/index.mjs:77–79` and again in `server/routes/integrityRoutes.mjs:64–67`. This is harmless because the first one returns, but it is redundant.

---

### 4.2 Data integrity

#### Strengths

- **Immutable L1 raw layer** with SHA-256 pinning in `manifests/raw.sha256` and rich provenance in `SOURCES.yaml`.
- **Startup cryptographic gate** plus runtime endpoints `/api/integrity`, `/api/verify-quote`, `/api/provenance`.
- **Canonical vs. derived separation:** canonical text columns are never normalized in place; search normalization lives in derived `text_clean` / FTS5 columns.
- **Fail-closed proof tests:** a one-character mutation is rejected by both `verifySacredTextIntegrity` and `verifyQuote`.
- **Tier-A export flow** strips non-redistributable rows, rebuilds FTS5, vacuums, and re-verifies before release.

#### Concerns

| ID | Finding | Location | Impact |
| :--- | :--- | :--- | :--- |
| D-01 | **Manifest coverage is misleading in public clones.** 21 entries are pinned but only 4 raw files exist in a fresh checkout. Missing `raw/local-snapshots/*` and `raw/translations/*` are silently skipped. `/api/integrity` can still be `ok: true` with `rawFilesChecked: 4`. | `manifests/raw.sha256` (21 lines); `find raw -type f` (4 files); `server/sacredTextVerifier.mjs:159–165`; `README.md:24` | The claim “100% raw SHA-256 coverage across all 21” is not true in CI/public distribution. |
| D-02 | **CI never validates the real corpus.** All four local-DB gates skip when `data/quran_study.db` is absent; the API fixture has 11 verses. | `tests/sacred_text_gates.test.mjs`; `tests/api_security.test.mjs:20–158`; `README.md:79–83` | G1/G3/G4/G6 “pass” without checking 6,236 ayahs, 77,429 words, or translations. |
| D-03 | **No documented DB provisioning.** Quick Start goes from `npm install` to `npm start`, but there is no `data/` directory and no `db:build` script. | `README.md:60–103`; repository root listing | Fresh clone fails the integrity gate; app cannot start. |
| D-04 | **Embedded metadata parity is untested.** `mushafLayout.ts` (1,205 lines) hardcodes Tanzil metadata; tests only check `quran-data.xml` counts. | `src/utils/mushafLayout.ts`; `tests/sacred_text_gates.test.mjs` (Tanzil metadata guard) | XML and TypeScript constants can drift unnoticed. |

The verifier does have a good packaged-runtime fallback: when `raw/` is absent it validates `corpus_provenance` digests against a pinned allowlist (`sacredTextVerifier.mjs:213–269`). The issue is not the fallback logic itself; it is that the public documentation describes the full 21-file fixity gate as if it always ran.

---

### 4.3 Security

#### Strengths

- Loopback bind by default (`server/config.mjs:29–38`).
- Non-loopback `Origin` rejected on APIs (`server/httpUtils.mjs:44–48`).
- `Content-Type: application/json` required on POSTs, blocking simple-request CSRF (`httpUtils.mjs:68–79`).
- 1 MB body cap with declared-length and streamed enforcement (`httpUtils.mjs:81–141`).
- Reciter validation, byte-range clamping, and path traversal checks using both prefix and `realpath` validation (`httpUtils.mjs:143–198`; `assetsRoutes.mjs:256–318`).
- CSP applied to static HTML and injected by Electron `onHeadersReceived`.
- Electron: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, navigation allowlist, https-only external IPC (`electron/main.mjs:102–152, 209–222`).
- Custom HTML sanitizer with tag/attribute allowlists and URI-scheme obfuscation handling (`src/utils/sanitizeHtml.ts`).

#### Concerns

| ID | Finding | Location | Impact |
| :--- | :--- | :--- | :--- |
| S-01 | **Security-critical sanitizer has no tests.** No test file references `sanitizeHtml`. | `src/utils/sanitizeHtml.ts`; `tests/` | Regressions/mXSS bypasses would not be caught. |
| S-02 | **`style-src 'unsafe-inline'`.** Required because font loader injects `<style>` elements at runtime. | `server/httpUtils.mjs:7`; `electron/main.mjs:233`; `src/utils/qcfFontLoader.ts:45–55,70–92` | Weakens CSP; can be replaced with nonces/hashes or pre-declared faces. |
| S-03 | **Broad `connect-src`.** Any `http://127.0.0.1:*` / `http://localhost:*` is allowed. | `server/httpUtils.mjs:7`; `electron/main.mjs:229–233` | With an XSS, arbitrary local services could be contacted. |
| S-04 | **CORS reflects any loopback origin.** Any page on `localhost:<any port>` can read API responses. | `server/httpUtils.mjs:33–42` | A malicious local dev page can read user notes/bookmarks. |
| S-05 | **`--no-sandbox` auto-added on Linux** by `desktop:start` when chrome-sandbox is not setuid, bypassing the app's explicit `ALWAHYAIN_NO_SANDBOX=1` opt-in. | `package.json:26`; `electron/main.mjs:9–12` | Weakens desktop sandbox in a common local-dev path. |
| S-06 | **`verse_key` accepted from client without validation** and stored verbatim. | `server/routes/userRoutes.mjs:18–20,58–61,110–126,180–194` | Low-severity data-quality issue; clients can persist arbitrary strings. |

A grep over `src/` found 23 `dangerouslySetInnerHTML` / `innerHTML` usages. The tafsir, I’rab, and translation paths sanitize their HTML, while Mushaf glyph paths render corpus-derived QCF codes without sanitization. That is a reasonable trust boundary, but it should be documented explicitly so future code does not feed user-controlled text into the unsanitized paths.

---

### 4.4 UI

#### Strengths

- Three study modes with hotkeys, true 15-line Madani page rendering, QCF V2 and QCF V4 COLRv1 Tajweed modes.
- Hover morphology, lexical search with dispersion heatmap, Root Explorer, QuickPeek, comparative tafsir layouts, highlights, notes, bookmarks, zen mode, custom shortcuts.
- Theme synchronisation (`light/sepia/dark/oled`) with font-palette classes.

#### Concerns

| ID | Finding | Location | Impact |
| :--- | :--- | :--- | :--- |
| U-01 | **No user-facing error state for integrity/API failures.** All APIs except `/api/integrity` return 503 when the gate fails, but the UI does not surface a global banner or retry. | `server/index.mjs:81–85`; `src/App.tsx`; hooks | App appears empty/broken instead of explaining the gate failure. |
| U-02 | **Ayah-0 selection is not persisted.** `Number(localStorage.getItem('qs_ayah_number')) \|\| 1` turns a stored `0` into `1`. | `src/hooks/useStudyPreferences.ts:95–97` | Surah-intro position is lost on reload. |
| U-03 | **Highlight IDs can collide.** `hl_${Date.now()}` generated client-side. | `src/hooks/useStudyAnnotations.ts:100` | Two highlights in the same millisecond overwrite each other (`INSERT OR REPLACE`). |
| U-04 | **Heavy offline font payload.** ~680 font files / ~102 MB under `public/fonts`; adjacent pages are preloaded. | `public/fonts`; `src/utils/qcfFontLoader.ts:100–109` | Large install size and cold-start cost; worth measuring. |
| U-05 | **No automated accessibility/interaction tests** for modals, drawers, or keyboard navigation. | `tests/` | Focus trapping, Escape handling, and ARIA behaviour are unverified. |

The keyboard hook does correctly ignore `INPUT`, `TEXTAREA`, and `SELECT` targets (`useKeyboardNavigation.ts:52–54`), which is a good baseline.

---

### 4.5 Tests & docs

#### Strengths

- CI runs `npm ci`, blob-size guard, typecheck, production build, and the gate suite on Node 24.
- `api_security.test.mjs` covers the most important local-web-server threats.
- `sacred_text_gates.test.mjs` encodes scholarly invariants as executable checks — an unusually good practice for this domain.

#### Concerns

| ID | Finding | Location | Impact |
| :--- | :--- | :--- | :--- |
| T-01 | **Local-DB gates skipped in CI.** Four key integrity/completeness tests require a private DB that CI does not have. | `README.md:79–82`; test skip messages | Real corpus correctness is unverified in automation. |
| T-02 | **No unit tests for high-risk logic:** `sanitizeHtml`, `lexicalSearch.mjs` (511 lines), `parseByteRange`, `shortcutsHelper`, hooks/components, Tier-A exporter, Electron self-test. | `tests/` contains only 2 files | Large untested surface area. |
| T-03 | **Node version documentation is too loose.** README says Node.js 22+, but `jsdom@30.1.3` requires ≥22.22.2 / ≥24.15. | `README.md:62`; `package.json:43`; observed `EBADENGINE` | Users on Node 22.20 get warnings/unsupported deps. |
| T-04 | **Documentation overstates enforcement.** “100% raw coverage across 21” and “modular codebase” vs. 4 checked files and a 3-file line guard. | `README.md:24,83` | Trust gap between docs and CI. |
| T-05 | **No build/DB guide.** Scripts exist (`scripts/init_db.py`, many seeders, `snapshot_local_raw_sources.mjs`) but Quick Start does not explain how or in what order to run them. | `README.md:60–103`; `scripts/` | New contributors cannot reproduce the runtime dataset. |

---

## 5. Consolidated findings register

Severity key: **High** = blocks release/trust claim; **Medium** = should be fixed soon; **Low** = hygiene/polish.

| ID | Dimension | Severity | Finding |
| :--- | :--- | :--- | :--- |
| D-01 | Data integrity | **High** | 21 pinned raw files, only 4 present; verifier silently skips missing ones yet reports `ok: true`. |
| D-02 | Tests & docs | **High** | Real-corpus gates skipped in CI; fixture has 11 verses. |
| D-03 | Data integrity | **High** | No documented DB provisioning; fresh clone cannot start the app. |
| S-01 | Security | **High** | Custom HTML sanitizer has no tests. |
| T-04 | Tests & docs | Medium | Docs claim coverage/modularity that CI does not enforce. |
| U-01 | UI | Medium | No global error/integrity failure state. |
| A-01 | Architecture | Medium | User-DB init failure is silent; later routes 500. |
| A-02 | Architecture | Medium | Unbounded fire-and-forget audio cache loop. |
| A-03 | Architecture | Medium | Impure React state updater mutates a ref. |
| S-02 | Security | Medium | `style-src 'unsafe-inline'` in CSP. |
| S-03 | Security | Medium | `connect-src` allows arbitrary local ports. |
| S-04 | Security | Medium | CORS reflects any loopback origin. |
| S-05 | Security | Medium | `desktop:start` auto-adds `--no-sandbox`. |
| D-04 | Data integrity | Medium | `mushafLayout.ts` metadata parity with XML untested. |
| T-02 | Tests & docs | Medium | No tests for parsers, hooks, sanitizer, exporter, Electron. |
| T-03 | Tests & docs | Low | Node 22+ claim conflicts with `jsdom` engine requirement. |
| U-02 | UI | Medium | Ayah-0 selection not persisted (`0` coerced to `1`). |
| U-03 | UI | Low | Timestamp-based highlight ID collisions. |
| U-04 | UI | Low | Large font payload / cold-start cost. |
| U-05 | UI | Low | No a11y/interaction tests. |
| A-04 | Architecture | Medium | No error boundary / retry states. |
| A-05 | Architecture | Low | Several very large UI components; line guard too narrow. |
| S-06 | Security | Low | Client-supplied `verse_key` stored unvalidated. |

---

## 6. Prioritized remediation roadmap

### Phase 1 — Restore trust in verification (before v1.3)

1. **Publish a Tier-A-only raw manifest** that CI can verify completely. Keep the 21-entry private manifest for local builds, but make the public one explicit.
2. **Expose `rawFilesChecked` and `skippedFiles` in `/api/integrity`**, and stop reporting unqualified `ok: true` when pinned sources were skipped.
3. **Add a DB bootstrap command** (`npm run db:build` or a documented script sequence) and ship `release/quran_study.public.db` for public verification.
4. **Run at least one gate against the full 6,236-verse corpus in CI**, not only the 11-verse fixture.

### Phase 2 — Close security/testing gaps

5. Add comprehensive tests for `sanitizeHtml` (XSS, mXSS, URI obfuscation, allowed tags), `lexicalSearch`, `parseByteRange`, and `shortcutsHelper`.
6. Tighten CSP: remove `'unsafe-inline'` via nonces/hashes or pre-declared font faces; narrow `connect-src` to the known backend origin.
7. Restrict CORS to the actual frontend origin instead of reflecting any loopback origin.
8. Remove automatic `--no-sandbox` from `desktop:start`; keep it strictly opt-in via `ALWAHYAIN_NO_SANDBOX=1`.

### Phase 3 — Correctness and UX polish

9. Add a global API/integrity error banner and React ErrorBoundary with retry.
10. Fix the impure state updater in `useQuranData` and the `|| 1` coercion that loses Ayah-0 state in `useStudyPreferences`.
11. Generate highlight IDs with `crypto.randomUUID()` or a monotonic counter.
12. Add a parity test between `quran-data.xml` and `src/utils/mushafLayout.ts`.
13. Document the unsanitized-vs-sanitized `dangerouslySetInnerHTML` trust boundary and split the largest UI components.

---

## 7. Appendix A — Key file/line reference index

| Topic | File | Lines |
| :--- | :--- | :--- |
| Server composition | `server/index.mjs` | 27–126 |
| Startup integrity gate | `server/dbContext.mjs` | 44–96 |
| CORS / CSRF / CSP constants | `server/httpUtils.mjs` | 3–7, 32–79 |
| Body parsing / traversal helpers | `server/httpUtils.mjs` | 81–198 |
| Raw fixity verifier | `server/sacredTextVerifier.mjs` | 94–335 |
| Integrity routes | `server/routes/integrityRoutes.mjs` | 63–115 |
| Audio caching loop | `server/routes/assetsRoutes.mjs` | 102–142 |
| Static asset traversal checks | `server/routes/assetsRoutes.mjs` | 256–339 |
| User routes / `verse_key` | `server/routes/userRoutes.mjs` | 18–20, 26–214 |
| Runtime config | `server/config.mjs` | 13–38 |
| App shell | `src/App.tsx` | 15–195 |
| Page/verse sync | `src/hooks/useQuranData.ts` | 96–109, 237–271 |
| Preference coercion bug | `src/hooks/useStudyPreferences.ts` | 92–136 |
| Highlight ID generation | `src/hooks/useStudyAnnotations.ts` | 96–119 |
| Sanitizer | `src/utils/sanitizeHtml.ts` | 1–321 |
| Font injection | `src/utils/qcfFontLoader.ts` | 21–109 |
| Electron security config | `electron/main.mjs` | 9–12, 91–152, 224–245 |
| CI pipeline | `.github/workflows/ci.yml` | 17–53 |
| Node/instructions | `README.md` | 60–103 |
| Provenance manifest | `SOURCES.yaml` | 1–319 |

---

## 8. Appendix B — Raw source inventory observed

`manifests/raw.sha256` contains 21 entries. A clean checkout of `main` contains only these 4 files:

```text
raw/leeds-corpus/v0.4/morphology.txt
raw/quran-foundation/2026-12-16/quran-uthmani.json
raw/tanzil/2026-12-16/quran-data.xml
raw/tanzil/2026-12-16/quran-uthmani.txt
```

All 12 `raw/local-snapshots/*.jsonl` files and both `raw/translations/*.json` files are absent by design (gitignored / Tier D), but their digests remain in the public manifest and are silently skipped by the public verifier. This is the concrete basis for finding **D-01**.

---

*End of report.*
