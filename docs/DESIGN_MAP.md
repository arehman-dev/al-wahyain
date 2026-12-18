# Al-Wahyain — 1-Page Architectural Design Map (`DESIGN_MAP.md`)

## 1. Purpose
**Al-Wahyain** is an offline-first scholarly workstation for studying the Noble Qur'an across **3 Integrated Study Modes (`1`–`3` Hotkeys)**: **Mushaf Mode** (604 Madani Mushaf pages, `QCF V2` & `QCF V4 COLRv1 Tajweed`, 556 Rukus / 240 Hizb quarters / 15 Sajdahs, word hover morphology & Root Explorer), **Translation & Interlinear WBW Mode** (9 translations, 2 authentic WBW glosses, inline Prof. Hafiz Ahmed Yar Urdu *I'rab & Lughat*), and **Comparative Tafseer & Urdu *I'rab* Mode** (6 Urdu *Tafaseer* + integrated Urdu *I'rab* panel)—backed by sub-word Arabic morphology (`University of Leeds v0.4`, `77,429` words / `128,219` `word_morphemes`) and precision lexical search (`root:`/`lem:`/`pos:`), running locally in a web browser or Electron desktop shell with zero cloud telemetry *(dedicated Sarf paradigm tables deferred to a future release)*.

---

## 2. Core Promise & Four-Layer Data Architecture
Every byte of sacred and scholarly text in Al-Wahyain obeys **Rule Zero: *"Preserve, don't improve."*** Upstream canonical texts are never silently normalized, stripped, or overwritten. Instead, data flows strictly downward across four explicit layers:

| Layer | Role | Immutability & Rule | Concrete Artifacts |
| :--- | :--- | :--- | :--- |
| **L1 — Raw Canonical** | Verbatim upstream files & deterministic local snapshots pinned by cryptographic digest | **Immutable (`chmod 444`).** Never edited by hand or mutated in place. | `raw/tanzil/*/quran-uthmani.txt`, `raw/tanzil/*/quran-data.xml`, `raw/leeds-corpus/v0.4/morphology.txt`, `raw/local-snapshots/*.jsonl` (`scripts/snapshot_local_raw_sources.mjs`), `SOURCES.yaml`, `manifests/raw.sha256` |
| **L2 — Canonical DB Columns** | Exact byte-preserving import of L1 + `100%` pinned provenance rows | **Read-only at runtime.** Verified against `manifests/raw.sha256` on startup. | `ayahs.text_tanzil_uthmani`, `word_morphemes`, `translations.resource_id`, `corpus_provenance` |
| **L3 — Derived Search & Display Projections** | Stripped/normalized indices computed deterministically from L1/L2 | **Disposable & reproducible.** Never treated as canonical quotation text. | `ayahs.text_clean`, `words.text_clean`, `lexical_dictionary`, `ayahs_fts` / `tafasir_fts` (`unicode61 remove_diacritics 2`) |
| **L4 — Writable User Study Store** | Personal study annotations isolated from corpus upgrades | **User-owned writable SQLite DB** (`user_study.db`), with `quran_study.db` attached `?mode=ro` as `corpus_db`. | `user_study.db` (`bookmarks`, `notes`, `highlights`) |

---

## 3. System Boundaries

```mermaid
flowchart LR
  subgraph L1["L1: Immutable Raw & Manifests"]
    RAW["raw/tanzil + raw/leeds-corpus + raw/quran-foundation + raw/local-snapshots"]
    MAN["SOURCES.yaml + manifests/raw.sha256"]
  end

  subgraph L2L3["L2 + L3: data/quran_study.db (Read-Only)"]
    CAN["L2 Canonical: ayahs.text_tanzil_uthmani, word_morphemes, corpus_provenance"]
    DER["L3 Derived: text_clean, FTS5, lexical_dictionary, QCF code_v2"]
  end

  subgraph L4["L4: data/user_study.db (Writable, corpus_db ?mode=ro)"]
    USR["bookmarks, notes, highlights"]
  end

  subgraph RT["Node.js 22+/24 Server (server/index.mjs)"]
    GATE["Startup SHA-256 Gate & Read-Only Corpus Handle"]
    API["Loopback HTTP JSON API (/api/*)"]
  end

  UI["React 19 + TypeScript UI (Web / Electron)"]

  RAW --> CAN
  MAN --> GATE
  CAN --> DER
  CAN --> GATE
  DER --> API
  GATE --> API
  USR <--> API
  API <--> UI
```

- **Corpus Isolation**: `server/index.mjs` opens `data/quran_study.db` with `{ readOnly: true }` for read queries, opens `data/user_study.db` as the writable study DB, and attaches `quran_study.db` (`?mode=ro`) as `corpus_db` for cross-database joins.
- **Startup Integrity Gate & Runtime Verification**: On boot, the backend verifies `manifests/raw.sha256` and exposes cryptographic & provenance status at `GET /api/integrity`, `POST /api/verify-quote`, and `GET /api/provenance`.
- **License & Redistribution Boundary**: Public Git history tracks `SOURCES.yaml`, `manifests/raw.sha256`, and redistributable `Tier A` verbatim assets (`raw/tanzil/`) while `.gitignore` excludes `data/*.db*`, `raw/translations/`, `raw/local-snapshots/`, and `data/audio/` so `Tier D` copyrighted editions are never leaked to public repositories.

---

## 4. Explicit Non-Goals
1. **No Silent Text "Fixes"**: Never modify Quranic orthography, diacritics, pause marks, or verse numbering in canonical columns to make search or UI rendering easier—derive separate `text_clean` / FTS5 columns instead.
2. **No Synthetic Scholarly Claims**: Never duplicate a gloss or translation under a second scholar's name to pad counts, and never invent unattested morphological annotations (dedicated Sarf paradigm tables are deferred to a future release).
3. **No Cloud Lock-In or Heavy ORM Stack**: No external database servers, no Express/Prisma runtime bloat, and no telemetry; the backend uses Node's built-in `node:http`, `node:crypto`, and `node:sqlite` (`DatabaseSync`).
4. **No Redistribution of Unlicensed Modern Works**: Modern copyrighted translations (`Tier D`, e.g., Abdel Haleem, Taqi Usmani, Saheeh International) and modern Urdu *Tafaseer* are never shipped in public open-source releases without rights-holder permission.

---

## 5. Verification Gates (`G1` – `G6` & API Security)
Automated verification (`npm test`) enforces six non-negotiable data gates plus runtime API security checks before code or data changes are accepted:

- **`G1` — No Generated Content, Governance & Provenance Gate**: `SOURCES.yaml`, `LICENSE`, `NOTICE.md`, `docs/DESIGN_MAP.md`, and `manifests/raw.sha256` exist and are non-empty; no `>300`-char string literals exist in `scripts/`; `corpus_provenance` is populated (`>= 15` rows, `0` NULL `raw_path`/`raw_sha256` rows for `100%` coverage); and synthetic `ur2`/`en2` WBW columns are cleared.
- **`G2` — Raw SHA-256 Fixity Gate**: All `>= 20` entries (`21` pinned L1 raw & `raw/local-snapshots/*.jsonl` files) match their cryptographic SHA-256 digests in `manifests/raw.sha256` (skipping gitignored `raw/translations/` & `raw/local-snapshots/` only when absent in clean public CI clones).
- **`G3` & `G5` — Lossless Tanzil Round-Trip, Canonical Spot Checks & Fail-Closed Mutation Proof**: Verifies lossless Tanzil Uthmani v1.1 round-trip (`114` Surahs, `6,236` Ayahs), canonical spot checks (`1:1`, `2:255`, `112:1–4`), byte-for-byte DB match, and fail-closed proof that `verifySacredTextIntegrity` & `verifyQuote` reject 1-char mutations.
- **`G4` — Structural Completeness & Translation Integrity Gate**: `114` Surahs, `6,236` Ayahs, `77,429` words, `128,219` `word_morphemes`, `56,124` translations (`9 × 6,236`), `UNIQUE` index (`idx_translations_unique`), `0` Hebrew codepoints, and `0` NULL `resource_id`/`author_name` values.
- **`G6` — Script Hygiene, `STEM` Morphology, User-DB Isolation & Stripped Sarf Guard**: `0` BOM/bidi marks in `ayahs`, `0` prefix POS tags on rooted words, no user tables (`bookmarks`, `notes`, `highlights`) in `quran_study.db`, and confirms stripped Sarf/treebank files do not exist pre-v1.3.
- **API Security & Runtime Gate (`tests/api_security.test.mjs`)**: Loopback CORS (`403`), CSRF `Content-Type` (`415`), malformed JSON (`400`), `reciter` & static path-traversal blocking (`400`/`403`), `/api/integrity`, `/api/verify-quote`, and HTML CSP headers.
