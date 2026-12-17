# Upstream Corpus Errata Policy (`errata/`)

Al-Wahyain enforces a strict three-layer separation for sacred and scholarly texts:

1. **Layer 1 (`raw/`) — Immutable Verbatim Upstream Downloads (`chmod 444`)**:
   - Files under `raw/` are byte-for-byte copies of upstream scholarly releases (Tanzil Uthmani, Quran.Foundation KFGQPC Medina Uthmani, Leeds Quranic Arabic Corpus v0.4, and pinned translation payloads), cryptographically locked in `manifests/raw.sha256`.
   - **Rule**: Never edit, reformat, strip tags, normalize Unicode, or patch any file in `raw/`.

2. **Layer 2 (`data/quran_study.db` Canonical Text Columns) — Verbatim Edition Storage**:
   - Sacred Quranic Arabic text columns (`ayahs.text_uthmani`, `ayahs.text_tanzil_uthmani`, `ayahs.text_indopak`) preserve their respective upstream orthographies without silent character mutation or ad-hoc typo edits.
   - Orthographic differences between editions (for example, KFGQPC Medina Mushaf tatweel+superscript-alif sequences `ـٰ` vs. Tanzil Uthmani v1.1 direct superscript-alif `ٰ`) are preserved side-by-side in separate columns rather than overwritten.

3. **Layer 3 (`errata/`) — Auditable Non-Mutating Upstream Errata Records**:
   - If an upstream translation, tafsir, or morphological annotation contains a verified typographical error, encoding defect, or footnote artifact:
     1. Do **not** hand-edit files in `raw/` or silently alter sacred Arabic text in `data/quran_study.db`.
     2. Record a structured entry in `errata/` documenting:
        - `edition_id` (matching `SOURCES.yaml` and `corpus_provenance`)
        - `location` (`surah:ayah` or `surah:ayah:word:segment`)
        - `upstream_verbatim` (exact bytes/string in `raw/`)
        - `issue_description` and printed reference edition consulted
        - `disposition` (`logged_only`, `upstream_reported`, or `pinned_upstream_upgrade` when a newer upstream release fixes it).
