# Al-Wahyain (`v1.2.5`)

**Offline-First Quranic Study, Verbatim Morphology & Comparative Tafseer Workstation**

> **Al-Wahyain** is a local-first scholarly workstation for studying the Noble Qur'an across **604 page-accurate Medina Mushaf pages (`QCF V2` & `QCF V4 COLRv1 Tajweed`)**, **University of Leeds `v0.4` Morphological Analysis (`77,429` words / `128,219` sub-word morphemes powering hover word breakdowns, lexical `root:`/`lem:`/`pos:` search, and the Root Concordance Explorer)**, **Prof. Hafiz Ahmed Yar's Urdu *I'rab* Treatise (`340` passages)**, **114 Surah Introductions in Urdu & English**, **Precision Lexical Search (Tanzil-style operators & 114-Surah dispersion heatmap)**, **2 authentic Word-by-Word interlinear gloss sets (`154,858` glosses)**, **9 verse translations (6 Urdu + 3 English)**, and **6 Urdu Tafaseer**—backed by a cryptographic **Sacred Text Preservation Layer** and running both in the browser and as an Electron Desktop Application *(with dedicated Sarf paradigm tables deferred to a future release)*.

- **License & Provenance**:
  - Application Source Code: **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)** — see [`LICENSE`](./LICENSE).
  - Per-Dataset Copyright, Attribution & Redistribution Tiers (`Tier A` Redistributable vs. `Tier D` Local-Only): see [`NOTICE.md`](./NOTICE.md) and [`SOURCES.yaml`](./SOURCES.yaml).
- **Architecture & Design Map**:
  - 1-Page System Boundaries & Gates: [`docs/DESIGN_MAP.md`](./docs/DESIGN_MAP.md)
  - Full Schema, API & Expansion Reference: [`docs/ARCHITECTURE_AND_GUIDE.md`](./docs/ARCHITECTURE_AND_GUIDE.md)
- **Developer & Architect**: **Abdul Rehman (`@arehman-dev`)**
  - Portfolio Site: [https://arehman-dev.github.io/](https://arehman-dev.github.io/)
  - Personal Editorial Site: [https://arehman-dev.github.io/me/](https://arehman-dev.github.io/me/)
  - GitHub: [https://github.com/arehman-dev](https://github.com/arehman-dev) • [Repository](https://github.com/arehman-dev/al-wahyain)
  - X (Twitter): [https://x.com/arehman_dev](https://x.com/arehman_dev)

---

## Core Pillars & Capabilities

1. **Sacred Text Preservation Layer (`Rule Zero: "Preserve, don't improve"`)**:
   - **Immutable L1 Raw Sources & `100%` `corpus_provenance` Coverage**: Canonical upstream files under `raw/` (including Tanzil Uthmani v1.1 `raw/tanzil/2026-12-16/quran-uthmani.txt`, Tanzil canonical metadata `raw/tanzil/2026-12-16/quran-data.xml`, and University of Leeds `raw/leeds-corpus/v0.4/morphology.txt`) plus deterministic read-only JSONL snapshots (`raw/local-snapshots/*.jsonl` generated via `scripts/snapshot_local_raw_sources.mjs`) provide `100%` `raw/` SHA-256 coverage across all `21` `corpus_provenance` datasets in [`SOURCES.yaml`](./SOURCES.yaml) and [`manifests/raw.sha256`](./manifests/raw.sha256).
   - **Startup Cryptographic Gate & Live Quote Verification**: On startup, `server/dbContext.mjs` (invoked by `server/index.mjs`) verifies `manifests/raw.sha256` digests, opens `data/quran_study.db` with `{ readOnly: true }`, and exposes runtime verification endpoints (`/api/integrity`, `/api/verify-quote`, `/api/provenance`) via `server/routes/integrityRoutes.mjs`.
   - **Canonical vs. Derived Separation**: Canonical texts (`ayahs.text_tanzil_uthmani`, `ayahs.text_uthmani`, `word_morphemes`) are never stripped or normalized in place; search normalization lives strictly in derived L3 columns/indices (`text_clean`, FTS5 `unicode61 remove_diacritics 2`).

2. **Authentic 15-Line Medina Mushaf Typography (`QCF V2` & `QCF V4 COLRv1 Tajweed`)**:
   - Every Quranic word across the 15-line Continuous Mushaf, Translation cards, Word-by-Word interlinear boxes, Root Explorer, and Quick-Peek drawer renders using authentic **King Fahd Glorious Quran Printing Complex (KFGQPC) QCF V2 page-specific glyphs** (`public/fonts/qcf_v2/p1.woff2` – `p604.woff2`).
   - True 15-line Madani Mushaf rendering in [`src/components/MushafSinglePage.tsx`](./src/components/MushafSinglePage.tsx) groups words by `pageData.lines` (`1..15`) from `/api/page/:number` so every page mirrors the printed Madani layout line-for-line.
   - One-click **QCF V4 COLRv1 Tajweed mode** dynamically loads multi-layer color vector fonts (`/api/fonts/qcf_v4/p{1..604}.woff2`) with theme-aware CSS `font-palette` (`--Light`, `--Dark`, `--Sepia`).
   - Includes complete 114-Surah canonical Tanzil metadata pinned in [`raw/tanzil/2026-12-16/quran-data.xml`](./raw/tanzil/2026-12-16/quran-data.xml) (`556` Rukus, `240` Hizb quarters, `30` Juz page boundaries, `15` *Sajdah Tilawat* markers, `7` Manzils, and `604` pages) surfaced in [`src/utils/mushafLayout.ts`](./src/utils/mushafLayout.ts) and [`src/utils/juzMapping.ts`](./src/utils/juzMapping.ts).

3. **3 Integrated Study Modes (`1` – `3` Hotkeys)**:
   - **`1` — Mushaf Mode**: Continuous 604-page, 15-line Medina Mushaf with QCF V2 & QCF V4 COLRv1 Tajweed typography (`page_number`, `line_number`, `code_v2`, `end_code_v2`), `556` Rukus / `240` Hizb quarters / `15` Sajdahs, word hover morphology breakdown (powered by University of Leeds `v0.4` `word_morphemes`), Root Concordance Explorer, and synchronized per-word audio highlighting.
   - **`2` — Translation & Interlinear WBW Mode**: Side-by-side primary and comparative secondary translations (9 translations: 6 Urdu + 3 English in local workspaces) with toggleable interlinear Word-by-Word boxes (**2 authentic WBW gloss sets**: Hafiz Nazar Ahmad Urdu + English WBW) and inline toggleable **Prof. Hafiz Ahmed Yar Urdu *I'rab & Lughat*** per verse.
   - **`3` — Comparative Tafseer & Urdu *I'rab* Mode**: Study 6 complete Urdu Tafaseer in **Single-Author Focus Mode** or **Stacked Comparative Mode** with custom ordering, an integrated **Prof. Hafiz Ahmed Yar Urdu *I'rab*** tab/panel (`340` classical passages), persistent 3-color text highlighting (`Yellow`, `Sky Blue`, `Light Green`), and interactive cross-reference verse pills. *(Dedicated Sarf paradigm tables are deferred to a future release.)*

4. **Dual-Database Local Engine (`quran_study.db` + `user_study.db`)**:
   - Powered by Node.js built-in `node:sqlite` (`DatabaseSync`) with SQLite FTS5 (`unicode61 remove_diacritics 2`).
   - Separates the **read-only scholarly corpus** (`data/quran_study.db`, opened `{ readOnly: true }` and attached `?mode=ro` as `corpus_db`) from the **writable user study database** (`data/user_study.db`), ensuring personal bookmarks, notes, and Tafsir highlights are never overwritten by corpus rebuilds.

---

## Local Corpus Summary & Redistribution Tiers

> **Important Licensing Note**: Public Git commits and open-source releases include **only `Tier A` / `Tier B` redistributable sources** (Tanzil Uthmani text, Leeds `v0.4` morphology under GPL-3.0, open fonts, and public-domain classical translations). Modern copyrighted translations and Urdu *Tafaseer* (`Tier D`) listed below are supported in private local `data/quran_study.db` workspaces for personal/educational study and are **excluded from public redistribution** (see [`NOTICE.md`](./NOTICE.md)).

| Dataset Category | Count | Details & Provenance |
| :--- | :--- | :--- |
| **Quranic Script & Pages** | **114 Surahs • 6,236 Ayahs • 604 Pages** | Verbatim Tanzil Uthmani v1.1 (`text_tanzil_uthmani`), KFGQPC/Quran.Foundation Uthmani (`text_uthmani`), Indo-Pak script (`text_indopak`), QCF V2 glyph codes (`code_v2`, `end_code_v2`), and 15-line Mushaf coordinates. |
| **Morphology & Roots** | **77,429 Words • 128,219 Morphemes • 1,648+ Roots** | Verbatim University of Leeds Quranic Arabic Corpus `v0.4` (`GPL-3.0`) in `word_morphemes` + `words` (`STEM`-accurate POS), powering hover word breakdown, lexical `root:`/`lem:`/`pos:` search, and the Root Concordance Explorer *(dedicated Sarf paradigm tables deferred to a future release)*. |
| **Authentic Word-by-Word Glosses (2)** | **154,858 Word Glosses** | 1. Hafiz Nazar Ahmad Urdu WBW (`translation_ur` — `77,429` words)<br>2. English Word-by-Word Gloss (`translation_en` — `77,429` words) |
| **Urdu Translations (6)** | **37,416 Verse Translations** | **Public Domain (`Tier A`)**: Fateh Muhammad Jalandhari (`jalandhari`, `quran.com:234`), Maulana Muhammad Junagarhi (`junagarhi`), Shaykh al-Hind Mahmud al-Hasan (`mahmud_hasan`).<br>**Local-Only (`Tier D`)**: Mufti Muhammad Taqi Usmani (`taqi_usmani`), Sayyid Abul A'la Maududi (`maududi`), Dr. Israr Ahmad (`israr_ahmad`). |
| **English Translations (3)** | **18,708 Verse Translations** | **Local-Only (`Tier D`)**: Saheeh International (`sahih_intl`), Mufti Taqi Usmani English (`taqi_usmani_en`), Prof. M.A.S. Abdel Haleem (`abdel_haleem`, © OUP). |
| **Urdu Tafaseer (6) & Surah Intros** | **37,623 Commentary Rows • 114 Surah Intros** | **Local-Only (`Tier D`)**: *Bayan-ul-Quran* (`bayan_ul_quran`), *Tafheem-ul-Quran* (`tafheem`, incl. 114 Urdu/English Surah Introductions), *Ma'ariful Quran* (`maarif`), *Tafsir Ibn Kathir* (`ibn_kathir`), *Tafsir As-Sa'di* (`saadi`), *Taysir-ul-Quran* (`tayseer`), plus Prof. Hafiz Ahmed Yar's Urdu *I'rab* (`340` passages). |

---

## Quick Start & Verification Gates (`G1` – `G6`)

### 1. Web Application Workflow (Node.js 22+ / Node.js 24 Recommended)
```bash
# Install dependencies
npm install

# Run TypeScript typecheck and Sacred Text Verification Gates (G1–G6)
npm run typecheck
npm test

# Start both the Node.js SQLite Backend (port 3001) and Vite Frontend (port 5173)
npm run start
```
- **Frontend UI**: `http://localhost:5173`
- **Backend SQLite & Integrity API**: `http://localhost:3001/api/integrity`

### 2. Verification Suite (`npm test` — Gates `G1`–`G6` & API Security)
- **`G1` — No Generated Content, Governance & Provenance Gate**: Verifies `SOURCES.yaml`, `LICENSE`, `NOTICE.md`, `docs/DESIGN_MAP.md`, and `manifests/raw.sha256` exist and are non-empty; enforces no `>300`-char string literals in `scripts/`; and verifies `corpus_provenance` is populated (`>= 15` rows, `0` NULL `raw_path`/`raw_sha256` rows) while synthetic `translation_ur_2` / `translation_en_2` WBW columns are cleared.
- **`G2` — Raw SHA-256 Fixity Gate**: Verifies all `>= 20` pinned L1 raw & local-snapshot files (currently `21` entries, including `raw/tanzil/2026-12-16/quran-data.xml` XML structure) match their cryptographic SHA-256 digests in `manifests/raw.sha256` (gracefully skipping gitignored `raw/translations/` & `raw/local-snapshots/` only when absent in clean public CI clones).
- **`G3` & `G5` — Lossless Tanzil Round-Trip, Canonical Spot Checks & Fail-Closed Mutation Proof**: Verifies lossless Tanzil Uthmani v1.1 parsing (`114` Surahs, `6,236` Ayahs), canonical spot checks (`1:1`, `2:255`, `112:1–4`), byte-for-byte DB match, and fail-closed proof that `verifySacredTextIntegrity` & `verifyQuote` reject 1-char mutations.
- **`G4` — Structural Completeness & Translation Integrity Gate**: Verifies `114` Surahs, `6,236` Ayahs, `77,429` words, `128,219` `word_morphemes`, `56,124` translations (`9 × 6,236`), `UNIQUE` index (`idx_translations_unique`), `0` Hebrew codepoints, and `0` NULL `resource_id` / `author_name` values.
- **`G6` — Script Hygiene, `STEM` Morphology, User-DB Isolation & Stripped Sarf Guard**: Verifies `0` BOM/bidi marks in `ayahs`, `0` prefix POS tags on rooted words, no user tables (`bookmarks`, `notes`, `highlights`) in `quran_study.db`, and confirms stripped Sarf/treebank files do not exist pre-v1.3.
- **Tanzil Canonical Metadata & Modular Codebase Guard**: Verifies `raw/tanzil/2026-12-16/quran-data.xml` contains `114` `<sura>`, `556` `<ruku>`, `240` `<quarter>`, `30` `<juz>`, `15` `<sajda>`, and `604` `<page>` entries, and enforces `<= 400` lines on `server/index.mjs`, `src/App.tsx`, and `src/components/SidebarDrawer.tsx`.
- **API Security & Runtime Gate (`tests/api_security.test.mjs`)**: Verifies loopback CORS (`403`), CSRF `Content-Type` (`415`), malformed JSON (`400`), `reciter` & static path-traversal blocking (`400`/`403`), `/api/integrity`, `/api/verify-quote`, `/api/roots/:root` attested gloss enrichment, and HTML CSP headers.

### 3. Public `Tier A` Database Export (`scripts/export_redistributable_db.mjs`)
```bash
# Produce a clean Tier A (redistributable = 1) SQLite DB in release/quran_study.public.db
npm run db:export-public
```
Strips all `Tier D` (`redistributable = 0`) translations, `tafasir`, `surah_introductions`, and `urdu_irab_ahmedyar`, rebuilds FTS5 indices, compacts via `VACUUM`, and verifies `verifySacredTextIntegrity` before moving the artifact into place.

### 4. Desktop Application Workflow (Electron + `electron-builder`)
```bash
# Launch the compiled Desktop App locally
npm run desktop:start

# Package unpacked desktop directory for testing
npm run desktop:pack

# Build distributable installers (.AppImage / .deb on Linux, .exe on Windows, .dmg on macOS)
npm run desktop:build
```

---

## Repository Structure

```text
al-wahyain/
├── .github/workflows/ci.yml      # Node 24 CI: >50MB blob guard, typecheck, build & test gates
├── raw/                          # L1 Immutable Raw Sources (Tanzil Uthmani, Leeds v0.4 morphology)
├── manifests/raw.sha256          # Cryptographic SHA-256 digests verified at server startup & G2
├── SOURCES.yaml                  # Complete machine-readable provenance & licensing manifest
├── LICENSE                       # GNU General Public License v3.0 (GPL-3.0-or-later)
├── NOTICE.md                     # Per-dataset copyright, attribution & Tier A–D redistribution notice
├── data/                         # Git-ignored local SQLite databases & on-demand audio cache
│   ├── quran_study.db            # Read-Only Scholarly Corpus SQLite + FTS5 Database (L2 + L3)
│   └── user_study.db             # Auto-created Writable User DB (L4: Bookmarks, Notes, Highlights)
├── docs/
│   ├── DESIGN_MAP.md             # 1-Page System Boundaries, L1–L4 Promise & Gates G1–G6
│   └── ARCHITECTURE_AND_GUIDE.md # Actual Schema, REST API Contract, Scripts & Expansion Guide
├── electron/                     # Electron Main Process (ephemeral loopback port) & Preload Bridge
├── public/fonts/                 # Offline Fonts (604 QCF V2 + cached QCF V4 COLRv1 + IBM Plex Sans Arabic)
├── scripts/                      # Corpus Ingestion, Snapshot Pinning, Public DB Exporter & FTS5 Scripts
│   ├── snapshot_local_raw_sources.mjs # Pins deterministic JSONL raw/local-snapshots/* & 100% raw.sha256
│   └── export_redistributable_db.mjs  # Strips Tier D rows -> clean Tier A release/quran_study.public.db
├── server/                       # Modular Zero-Framework Node.js HTTP + node:sqlite Backend
│   ├── index.mjs                 # Server composition & loopback listener (createAppServer / startServer)
│   ├── config.mjs                # Dynamic runtime & listen configuration (env-aware)
│   ├── dbContext.mjs             # Read-only corpus DB + writable user DB + startup integrity gate
│   ├── httpUtils.mjs             # Loopback CORS, CSRF guards, body parsing & range/path helpers
│   ├── routes/                   # Modular route handlers
│   │   ├── integrityRoutes.mjs   # /api/integrity, /api/verify-quote, /api/provenance
│   │   ├── assetsRoutes.mjs      # /api/fonts/*, /api/audio/*, static asset serving & CSP
│   │   ├── quranContentRoutes.mjs# /api/surahs, /api/ayahs, /api/page/:number, /api/tafasir, /api/irab
│   │   ├── morphologySearchRoutes.mjs # /api/roots/:root, lexical (`root:`/`lem:`/`pos:`) & FTS5 search
│   │   └── userRoutes.mjs        # /api/bookmarks, /api/notes, /api/highlights (user_study.db)
│   ├── sacredTextVerifier.mjs    # Cryptographic manifest & canonical Quran quote verifier
│   └── lexicalSearch.mjs         # Precision Arabic lexical query parser & dispersion engine
└── src/                          # React 19 + TypeScript UI (3 Study Modes, Modals, QCF Font Loader)
    ├── App.tsx                   # Top-level study shell composing hooks & app host components
    ├── hooks/                    # Study hooks (useStudyPreferences, useQuranData, useStudyAnnotations, useStudyDialogs, useKeyboardNavigation)
    ├── components/               # Study mode views, 15-line MushafSinglePage, modals & drawers
    │   ├── app/                  # App-level composition hosts (AppStudyViews, AppModalsHost)
    │   ├── SidebarDrawer.tsx     # Modular drawer shell
    │   └── sidebar/              # Extracted tab panels (Settings, Docs, Verification, About, Shortcuts, Audio)
    ├── utils/                    # QCF font loader, canonical mushafLayout, juzMapping, sanitizers
    └── services/api.ts           # Typed frontend REST client
```

---

## Connect with the Developer

Built and maintained by **Abdul Rehman (`@arehman-dev`)**:
- **Engineering Portfolio**: [https://arehman-dev.github.io/](https://arehman-dev.github.io/)
- **Personal Editorial Space**: [https://arehman-dev.github.io/me/](https://arehman-dev.github.io/me/)
- **GitHub**: [https://github.com/arehman-dev](https://github.com/arehman-dev)
- **X (Twitter)**: [https://x.com/arehman_dev](https://x.com/arehman_dev)
