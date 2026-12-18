# Al-Wahyain — Comprehensive Architecture, Schema, API & Expansion Guide

This document is the authoritative technical reference for **Al-Wahyain**. Every table name, column definition, font path, and HTTP endpoint documented here corresponds directly to the running implementation in [`server/index.mjs`](../server/index.mjs), [`SOURCES.yaml`](../SOURCES.yaml), and [`manifests/raw.sha256`](../manifests/raw.sha256). For a 1-page summary of architectural invariants and verification gates (`G1–G6`), see [`docs/DESIGN_MAP.md`](./DESIGN_MAP.md).

---

## 1. High-Level System Architecture & L1–L4 Data Layers

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React 19 + TypeScript)                    │
│  ┌─────────────────────────┐  ┌───────────────────────┐  ┌──────────────┐  │
│  │ 1. Mushaf Mode          │  │ 2. Translation & WBW  │  │ 3. Tafseer & │  │
│  │ (QCF V2/V4 604 Pages,   │  │ (9 Transl., 2 WBW +   │  │ Urdu I'rab   │  │
│  │  Hover Morph & Roots)   │  │  Inline Ahmed Yar)    │  │ (6 + Panel)  │  │
│  └───────────┬─────────────┘  └───────────┬───────────┘  └──────┬───────┘  │
│              └────────────────────────────┼─────────────────────┘          │
│                                           ▼                                │
│             Dynamic QCF Font Loader (src/utils/qcfFontLoader.ts)           │
│       Loads /fonts/qcf_v2/p{1..604}.woff2 & /api/fonts/qcf_v4/p{1..604}    │
└───────────────────────────────────────┬────────────────────────────────────┘
                                        │ HTTP JSON (/api/*) on 127.0.0.1
                                        ▼
┌────────────────────────────────────────────────────────────────────────────┐
│             BACKEND ENGINE (server/index.mjs — node:http + node:sqlite)    │
│  • Zero external runtime frameworks (built-in node:http, node:crypto,      │
│    node:sqlite DatabaseSync)                                               │
│  • Modular composition: server/config.mjs, server/dbContext.mjs,           │
│    server/httpUtils.mjs, server/routes/{integrity,assets,quranContent,     │
│    morphologySearch,user}Routes.mjs                                        │
│  • Startup SHA-256 Verification Gate against manifests/raw.sha256          │
│                                                                            │
│  ┌───────────────────────┐  ┌─────────────────────────┐  ┌──────────────┐  │
│  │ L1: raw/ + manifests/ │  │ L2+L3: quran_study.db   │  │ L4: Writable │  │
│  │ • raw/tanzil/...      │─▶│ ({ readOnly: true } +   │  │ user_study.db│  │
│  │ • raw/leeds-corpus/.. │  │  attached ?mode=ro as   │  │ (corpus_db   │  │
│  │ • raw/local-snapshots/│  │  corpus_db)             │  │  attached RO)│  │
│  │ • SOURCES.yaml        │  │ • surahs (114)          │  │ • bookmarks  │  │
│  │ • manifests/raw.sha256│  │ • ayahs (6,236)         │  │ • notes      │  │
│  └───────────────────────┘  │ • words (77,429)        │  │ • highlights │  │
│                             │ • word_morphemes(128219)│  └──────────────┘  │
│                             │ • translations (56,124) │                    │
│                             │ • tafasir (37,623)      │                    │
│                             │ • corpus_provenance     │                    │
│                             │ • ayahs_fts, tafasir_fts│                    │
│                             └─────────────────────────┘                    │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Typography & Calligraphic Rendering Engine

### 2.1 Page-Specific Madani Mushaf Fonts (`QCF V2` & `QCF V4 COLRv1`)
Standard OpenType Arabic shaping cannot guarantee line-for-line glyph identity with the printed 604-page **King Fahd Glorious Quran Printing Complex (KFGQPC)** Medina Mushaf. Al-Wahyain renders exact page-specific Private Use Area glyphs:

1. **604 Dedicated Page Font Files**:
   - **Standard Mushaf (`QCF V2`)**: `public/fonts/qcf_v2/p1.woff2` – `p604.woff2` (registered dynamically as `@font-face` family `'p{page}-v2'`).
   - **Color Tajweed (`QCF V4 COLRv1`)**: Served via `/api/fonts/qcf_v4/p{1..604}.woff2` and cached locally in `public/fonts/qcf_v4/p{1..604}.woff2` (registered as `'p{page}-v4'`).
2. **Database & Line Coordinates (`pageData.lines` `1..15`)**:
   - `words` stores `page_number` (`1..604`), `line_number` (`1..15`), `code_v2` (word glyph), and `end_code_v2`.
   - `ayahs` stores `page_madani` (`1..604`) and `end_code_v2` (ornate verse-end glyph).
   - `GET /api/page/:number` returns `lines` keyed `1..15`, and [`src/components/MushafSinglePage.tsx`](../src/components/MushafSinglePage.tsx) renders each Madani line slot (`1..15`) line-for-line with inline Surah banners and ayah-end ornaments.
3. **Dynamic Injection & Preloading**:
   - [`src/utils/qcfFontLoader.ts`](../src/utils/qcfFontLoader.ts) injects `@font-face` declarations on demand and preloads `page - 1` and `page + 1` for instant page turns.
4. **Canonical 114-Surah Layout Metadata**:
   - [`raw/tanzil/2026-12-16/quran-data.xml`](../raw/tanzil/2026-12-16/quran-data.xml) (pinned in `manifests/raw.sha256`) provides canonical Tanzil Metadata v1.0 boundaries across all 114 Surahs: `556` `<ruku>`, `240` `<quarter>` (Hizb quarters), `30` `<juz>`, `15` `<sajda>`, `7` `<manzil>`, and `604` `<page>` markers.
   - [`src/utils/mushafLayout.ts`](../src/utils/mushafLayout.ts) surfaces complete 114-Surah mappings (`RUKU_END_AYAHS`, `QUARTER_AYAHS`, `SAJDAH_AYAHS`, `SURAH_NAMES_AR`, `SURAH_AYAH_COUNTS`, `getManzilForSurah`), and [`src/utils/juzMapping.ts`](../src/utils/juzMapping.ts) derives `JUZ_START_PAGES` (`30` Juz page boundaries) verified against `ayahs.page_madani`.

### 2.3 Modular Frontend Structure
- **Study Shell, Hooks & App Hosts**: [`src/App.tsx`](../src/App.tsx) composes focused state/navigation hooks under [`src/hooks/`](../src/hooks/) (`useStudyPreferences.ts`, `useQuranData.ts`, `useStudyAnnotations.ts`, `useStudyDialogs.ts`, `useKeyboardNavigation.ts`) and host components under [`src/components/app/`](../src/components/app/) (`AppStudyViews.tsx`, `AppModalsHost.tsx`) to coordinate the **3 Integrated Study Modes (`1`–`3` Hotkeys)**:
  1. **Mushaf Mode** (`MushafView.tsx` — 604-page, 15-line Medina Mushaf, QCF V2 & V4 COLRv1 Tajweed, 556 Rukus / 240 Hizb quarters / 15 Sajdahs, word hover morphology & Root Explorer).
  2. **Translation & Interlinear WBW Mode** (`TranslationView.tsx` — 9 translations, 2 authentic WBW glosses, inline toggleable **Prof. Hafiz Ahmed Yar Urdu *I'rab & Lughat*** per verse).
  3. **Comparative Tafseer & Urdu *I'rab* Mode** (`TafsirView.tsx` — 6 complete Urdu Tafasir in Single-Author or Stacked Comparative mode + integrated **Prof. Hafiz Ahmed Yar Urdu *I'rab*** tab/panel, 3-color highlights, cross-reference pills).
  *(Word-level University of Leeds `v0.4` morphology `77,429` words / `128,219` `word_morphemes` powers hover word breakdown, lexical `root:`/`lem:`/`pos:` search, and the Root Concordance Explorer; dedicated Sarf paradigm tables are deferred to a future release.)*
- **Modular Settings & Provenance Sidebar**: [`src/components/SidebarDrawer.tsx`](../src/components/SidebarDrawer.tsx) composes focused tab panels under [`src/components/sidebar/`](../src/components/sidebar/) (`SidebarSettingsTab.tsx`, `SidebarDocsTab.tsx`, `SidebarVerificationTab.tsx`, `SidebarAboutSourcesTab.tsx`, `SidebarShortcutsTab.tsx`, `SidebarAudioOfflineTab.tsx`).

### 2.2 COLRv1 Theme-Aware Tajweed Palettes
[`src/utils/qcfFontLoader.ts`](../src/utils/qcfFontLoader.ts) and [`src/index.css`](../src/index.css) bind `@font-palette-values` (`--Light` palette `0`, `--Dark` palette `1`, `--Sepia` palette `2`) so vector Tajweed color layers adapt cleanly across Light, Dark, OLED, and Sepia themes.

---

## 3. Actual SQLite Database Schema (`quran_study.db` & `user_study.db`)

### 3.1 Scholarly Corpus Tables (`data/quran_study.db` — opened `{ readOnly: true }`, attached `?mode=ro` as `corpus_db`)

1. **`surahs` (`114` rows)**:
   - `id` (`INTEGER PRIMARY KEY`, 1–114)
   - `name_arabic` (`TEXT NOT NULL`), `name_simple` (`TEXT NOT NULL`), `name_urdu` (`TEXT NOT NULL`)
   - `revelation_place` (`TEXT NOT NULL`)
   - `verses_count` (`INTEGER NOT NULL`), `page_start` (`INTEGER NOT NULL`), `page_end` (`INTEGER NOT NULL`)

2. **`ayahs` (`6,236` rows)**:
   - `id` (`INTEGER PRIMARY KEY`, 1–6236)
   - `surah_id` (`INTEGER NOT NULL`), `ayah_number` (`INTEGER NOT NULL`), `verse_key` (`TEXT NOT NULL UNIQUE`, e.g. `'2:255'`)
   - **L2 Canonical Script Columns**:
     - `text_tanzil_uthmani` (`TEXT` — verbatim Tanzil Uthmani v1.1 text imported from `raw/tanzil/2026-12-16/quran-uthmani.txt`)
     - `text_uthmani` (`TEXT NOT NULL` — KFGQPC / Quran.Foundation v4 Uthmani script)
     - `text_indopak` (`TEXT NOT NULL` — 15-line Indo-Pak Nastaleeq script)
     - `text_tajweed` (`TEXT NOT NULL`)
   - **L3 Derived & Presentation Columns**:
     - `text_clean` (`TEXT` — normalized diacritic-stripped projection strictly for lexical search)
     - `page_madani` (`INTEGER NOT NULL`, 1–604), `page_indopak` (`INTEGER NOT NULL`)
     - `end_code_v2` (`TEXT` — QCF V2 verse-end ornament glyph)
     - `audio_url` (`TEXT`), `audio_segments` (`TEXT` — JSON array of per-word timing segments)

3. **`words` (`77,429` rows)**:
   - `id` (`INTEGER PRIMARY KEY`)
   - `surah_id` (`INTEGER NOT NULL`), `ayah_number` (`INTEGER NOT NULL`), `position` (`INTEGER NOT NULL`)
   - `location` (`TEXT NOT NULL UNIQUE`, e.g. `'1:1:1'`)
   - `text_uthmani` (`TEXT NOT NULL`), `text_indopak` (`TEXT NOT NULL`), `text_clean` (`TEXT`)
   - `page_number` (`INTEGER`, 1–604), `line_number` (`INTEGER`, 1–15), `code_v2` (`TEXT`), `end_code_v2` (`TEXT`)
   - **2 Authentic Word-by-Word Gloss Columns (`154,858` glosses total)**:
     - `translation_ur` (`TEXT` — Hafiz Nazar Ahmad Urdu WBW)
     - `translation_en` (`TEXT` — English WBW)
     - *(Legacy duplicate columns `translation_ur_2` / `translation_en_2` are cleared/deprecated so synthetic duplicates are never served.)*
   - **STEM-Accurate Morphology Summary**:
     - `root` (`TEXT`), `lemma` (`TEXT`), `pos_tag` (`TEXT` — resolved from the word's `STEM` morpheme rather than prefix conjunctions/prepositions), `grammar_details` (`TEXT`), `audio_url` (`TEXT`)

4. **`word_morphemes` (`128,219` rows — Verbatim University of Leeds `v0.4` Sub-Word Table)**:
   - Stores every sub-word segment from `raw/leeds-corpus/v0.4/morphology.txt` (`1:1:1:1` through `114:6:3:1`):
   - `id`, `surah_id`, `ayah_number`, `position`, `location` (e.g. `'2:255:1'`), `segment_index`, `UNIQUE(location, segment_index)`
   - `segment_type` (`'PREFIX'` | `'STEM'` | `'SUFFIX'`), `form_buckwalter`, `form_arabic`, `pos_code`, `pos_tag`, `features_raw`, `root`, `lemma`

5. **`translations` (`56,124` deduplicated rows = 9 authors × 6,236 ayahs)**:
   - `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
   - `surah_id` (`INTEGER NOT NULL`), `ayah_number` (`INTEGER NOT NULL`)
   - `author_id` (`TEXT NOT NULL`: `'taqi_usmani'`, `'maududi'`, `'junagarhi'`, `'mahmud_hasan'`, `'israr_ahmad'`, `'jalandhari'`, `'sahih_intl'`, `'taqi_usmani_en'`, `'abdel_haleem'`)
   - `author_name` (`TEXT NOT NULL`), `language` (`'ur'` | `'en'`), `text` (`TEXT NOT NULL`)
   - `resource_id` (`TEXT` — upstream provenance key, e.g. `'quran.com:234'` for Fateh Muhammad Jalandhari)
   - Enforces **`UNIQUE(surah_id, ayah_number, author_id)`**.

6. **`tafasir` (`37,623` rows across 6 Urdu Tafaseer, including `0-intro` rows)**:
   - `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
   - `tafsir_slug` (`TEXT NOT NULL`: `'bayan_ul_quran'`, `'tafheem'`, `'maarif'`, `'ibn_kathir'`, `'saadi'`, `'tayseer'`)
   - `tafsir_name` (`TEXT NOT NULL`), `author_name` (`TEXT NOT NULL`)
   - `surah_id` (`INTEGER NOT NULL`), `ayah_from` (`INTEGER NOT NULL`), `ayah_to` (`INTEGER NOT NULL`)
   - `title` (`TEXT`), `content_html` (`TEXT NOT NULL`), `footnotes_json` (`TEXT`), `source_attribution` (`TEXT`), `source_url` (`TEXT`)

7. **Supporting Lexical, *I'rab*, Introduction & Provenance Tables**:
   - **`roots`**: `(root PRIMARY KEY, root_arabic, meanings_ur, meanings_en, occurrences_count)`
   - **`lexical_dictionary`**: `(id, token_clean, token_uthmani, root, lemma, occurrences_count)` — powers instant lexical autocomplete and dispersion statistics.
   - **`urdu_irab_ahmedyar` (`340` rows)**: `(id, surah_id, ayah_start, ayah_end, title_ur, url, content_html)` — Prof. Hafiz Ahmed Yar's Urdu *I'rab* & *Lughat* passages.
   - **`surah_introductions` (`114` rows)**: `(id, surah_id UNIQUE, title_ur, title_en, source_ur, source_en, short_text_ur, short_text_en, text_html_ur, text_html_en)`
   - **`corpus_provenance`**: Stores machine-verifiable edition records (`edition_id`, `corpus_type`, `title`, `author`, `source_url`, `pinned_version`, `licence`, `redistributable`, `raw_path`, `raw_sha256`, `record_count`, `verified_at`) synchronized with [`SOURCES.yaml`](../SOURCES.yaml) and [`manifests/raw.sha256`](../manifests/raw.sha256) at `100%` coverage (`0` unpinned `NULL` rows via [`scripts/snapshot_local_raw_sources.mjs`](../scripts/snapshot_local_raw_sources.mjs)).

8. **FTS5 Full-Text Search Virtual Tables (`unicode61 remove_diacritics 2`)**:
   - **`ayahs_fts`**: `(surah_id UNINDEXED, ayah_number UNINDEXED, verse_key, text_uthmani, text_tanzil_uthmani, text_clean, text_indopak, translations_text, tokenize = 'unicode61 remove_diacritics 2')` — indexes Arabic verse scripts and aggregated verse translations with full Arabic diacritic folding.
   - **`tafasir_fts`**: `(surah_id UNINDEXED, ayah_from UNINDEXED, ayah_to UNINDEXED, tafsir_slug UNINDEXED, tafsir_name, author_name, content_text, tokenize = 'unicode61 remove_diacritics 2')`

### 3.2 Writable User Study Database (`data/user_study.db`, with `quran_study.db` attached `?mode=ro` as `corpus_db`)
Opened directly as writable `userDb` with `quran_study.db` attached via `ATTACH DATABASE '...quran_study.db?mode=ro' AS corpus_db`:
- **`bookmarks`**: `(id INTEGER PRIMARY KEY AUTOINCREMENT, surah_id, ayah_number, verse_key, created_at, UNIQUE(surah_id, ayah_number))`
- **`notes`**: `(id INTEGER PRIMARY KEY AUTOINCREMENT, surah_id, ayah_number, verse_key, note_text, tags, updated_at, UNIQUE(surah_id, ayah_number))`
- **`highlights`**: `(id TEXT PRIMARY KEY, surah_id, ayah_number, verse_key, tafsir_slug, text, color, created_at)`

---

## 4. Modular Backend & Complete REST API Reference (`server/`)

HTTP composition lives in [`server/index.mjs`](../server/index.mjs), backed by [`server/config.mjs`](../server/config.mjs), [`server/dbContext.mjs`](../server/dbContext.mjs), [`server/httpUtils.mjs`](../server/httpUtils.mjs), and five modular route handlers under [`server/routes/`](../server/routes/):

- **Integrity & Provenance** ([`server/routes/integrityRoutes.mjs`](../server/routes/integrityRoutes.mjs)):
| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/integrity` | Returns startup & live SHA-256 verification status against `manifests/raw.sha256`, read-only corpus DB status, and canonical row-count invariants (`114` Surahs, `6,236` Ayahs, `77,429` Words). |
| `POST /api/verify-quote` *(also `GET /api/verify-quote?surah=..&ayah=..&text=..`)* | Verifies whether a candidate Arabic quote matches canonical `text_tanzil_uthmani` / `text_uthmani` verbatim (or differs only by diacritics). |
| `GET /api/provenance` | Returns all dataset provenance, version, SHA-256 digest, and license records from `corpus_provenance` / `SOURCES.yaml`. |

- **Quran Content, Mushaf Pages & Tafseer** ([`server/routes/quranContentRoutes.mjs`](../server/routes/quranContentRoutes.mjs)):
| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/surahs` | Returns all 114 Surahs ordered by `id ASC`. |
| `GET /api/surah/:id` | Returns single Surah metadata row (`1..114`). |
| `GET /api/surah/:id/intro` | Returns `{ surah, intro }` with Urdu & English Surah Introduction HTML (`surah_introductions`). |
| `GET /api/ayahs?surah=:id` | Returns all Ayahs for Surah `:id`, hydrated with `words[]`, `translations[]`, `audio_url`, and parsed `audio_segments[]`. |
| `GET /api/ayah/:surah/:ayah` | Returns a single Ayah hydrated with `words[]`, `translations[]`, and audio metadata. |
| `GET /api/page/:number` | Returns `{ page_number, lines, verses, words_count }` grouped by `line_number` (`1..15`) for exact Madani Mushaf rendering (`1..604`). |
| `GET /api/tafasir/:surah/:ayah` | Returns all matching commentary rows where `surah_id = :surah AND ayah_from <= :ayah AND ayah_to >= :ayah` (supports integer `:ayah` or `0-intro`). |
| `GET /api/irab/:surah/:ayah` | Returns `{ surah_id, ayah_number, has_entry, entry }` from Prof. Hafiz Ahmed Yar's `urdu_irab_ahmedyar` table. |

- **Morphology, Roots & Search** ([`server/routes/morphologySearchRoutes.mjs`](../server/routes/morphologySearchRoutes.mjs)):
| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/roots/:root` | Returns root metadata from `roots` enriched with attested Word-by-Word glosses (`attested_meanings_ur`, `attested_meanings_en`, `meanings_source`) from `words`, plus matching verse occurrences (`qcf_v2_text`, `word_code_v2`, `page_madani`, `end_code_v2`). |
| `GET /api/search/lexical?q=...&strict=0\|1&limit=60&offset=0` *(aliased at `GET /api/lexical-search`)* | Precision Arabic lexical search (`server/lexicalSearch.mjs`) supporting `root:`, `lem:`, `pos:`, `NEAR(w1, w2, dist)`, exact phrases, wildcards (`?`, `*`), Boolean `OR`/`NOT`, and 114-Surah dispersion counts. |
| `GET /api/search/autocomplete?q=...` *(aliased at `GET /api/search/suggest`)* | Returns `{ surahs, roots, words }` autocomplete suggestions from `lexical_dictionary` and `roots`. |
| `GET /api/search/quran?q=...` | Diacritic-insensitive FTS5 search over `ayahs_fts` (Arabic scripts + translations) with `LIKE` fallback. |
| `GET /api/search/tafsir?q=...` | Diacritic-insensitive FTS5 search over `tafasir_fts` with highlighted snippets and `LIKE` fallback. |

- **Assets & Isolated User Study Store** ([`server/routes/assetsRoutes.mjs`](../server/routes/assetsRoutes.mjs) & [`server/routes/userRoutes.mjs`](../server/routes/userRoutes.mjs)):
| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/fonts/(qcf_v2\|qcf_v4)/p:page.woff2` | Serves local `QCF V2` / `QCF V4 COLRv1` `.woff2` page fonts (caching V4 locally on first request). |
| `GET /api/audio/:reciter/:file.mp3` | Streams per-ayah audio with HTTP `Range` (`206 Partial Content`) support and local cache-on-first-play (`data/audio/`). |
| `GET /api/audio/status` & `POST /api/audio/cache-surah` | Reports offline cached MP3 counts and triggers background Surah audio pre-caching. |
| `GET / POST /api/bookmarks` & `DELETE /api/bookmarks/:surah/:ayah` | CRUD operations on `user_db.bookmarks` (supports `0-intro`). |
| `GET / POST /api/notes` & `DELETE /api/notes/:surah/:ayah` | Upsert/list/delete personal study notes in `user_db.notes`. |
| `GET / POST /api/highlights` & `DELETE /api/highlights/:id` | Create/list/delete persistent Tafsir text highlights in `user_db.highlights`. |

---

## 5. Extending Al-Wahyain Safely

### 5.1 Adding a New Translation (`L1` -> `L2` -> `L3`)
1. **Register Provenance First (`L1`)**:
   - Place the verbatim upstream file in `raw/translations/` (gitignored if `Tier D`, or tracked if `Tier A` Public Domain / CC), or generate a deterministic JSONL snapshot in `raw/local-snapshots/` via `node scripts/snapshot_local_raw_sources.mjs`.
   - Add an entry to [`SOURCES.yaml`](../SOURCES.yaml) with `edition_id`, `license`, `redistributable` (`true`/`false`), `sha256`, and `pinned_version`, and record its SHA-256 in [`manifests/raw.sha256`](../manifests/raw.sha256).
2. **Insert 6,236 Deduplicated Rows (`L2`)**:
   - Insert into `translations` (`surah_id`, `ayah_number`, `author_id`, `author_name`, `language`, `text`, `resource_id`) respecting `UNIQUE(surah_id, ayah_number, author_id)` and sync `corpus_provenance` (`100%` `raw_path`/`raw_sha256` coverage via [`scripts/snapshot_local_raw_sources.mjs`](../scripts/snapshot_local_raw_sources.mjs)).
3. **Rebuild FTS5 (`L3`) & Run Gates**:
   - Rebuild `ayahs_fts` (`node scripts/setup_fts5.mjs`) and run `npm test` to confirm Gates `G1–G6` pass.

### 5.2 Adding a New Commentary (*Tafsir*)
1. Add provenance metadata to [`SOURCES.yaml`](../SOURCES.yaml) (`redistributable: false` unless explicitly open-licensed).
2. Insert commentary ranges into `tafasir` using `(tafsir_slug, tafsir_name, author_name, surah_id, ayah_from, ayah_to, content_html, source_attribution, source_url)`.
3. Run `node scripts/snapshot_local_raw_sources.mjs` to export a deterministic `chmod 444` JSONL snapshot under `raw/local-snapshots/` and update `corpus_provenance`, `manifests/raw.sha256`, and `SOURCES.yaml`.
4. Rebuild `tafasir_fts` with `tokenize = 'unicode61 remove_diacritics 2'` (`node scripts/setup_fts5.mjs`), register the slug in [`src/types/quran.ts`](../src/types/quran.ts), and run `npm test`.

### 5.3 Exporting a Redistributable Public Database (`Tier A`)
- Run `npm run db:export-public` (invoking [`scripts/export_redistributable_db.mjs`](../scripts/export_redistributable_db.mjs), or `node scripts/export_redistributable_db.mjs [output_path]`) to clone `data/quran_study.db` to `release/quran_study.public.db` (default), strip all `Tier D` (`redistributable = 0`) translations, `tafasir`, `surah_introductions`, and `urdu_irab_ahmedyar` rows, delete `redistributable = 0` entries from `corpus_provenance`, rebuild FTS5 (`rebuildFts5`), run `VACUUM`, and validate `verifySacredTextIntegrity` before publishing.

### 5.4 Desktop Packaging (Electron)
- [`electron/main.mjs`](../electron/main.mjs) launches [`server/index.mjs`](../server/index.mjs) on `127.0.0.1` with an ephemeral port (`0`), pointing `CORPUS_DB_PATH` to the unpacked resource `data/quran_study.db` and `USER_DB_PATH` to `app.getPath('userData') + '/user_study.db'`.
- Build unpacked test bundle or OS installers via `npm run desktop:pack` / `npm run desktop:build`.
