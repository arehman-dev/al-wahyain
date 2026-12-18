# Third-Party Datasets, Fonts & Licensing Manifest (`NOTICE.md`)

**Al-Wahyain (`GPL-3.0-or-later`)** is an offline-first Quranic study, morphology, and comparative commentary workstation. While the application source code is licensed under the **GNU General Public License v3.0 or later** (see [`LICENSE`](./LICENSE)), each scholarly text, morphological dataset, font family, translation, and commentary governed or consumed by Al-Wahyain retains its own upstream provenance, copyright, and redistribution terms.

Per **Rule Zero (*"Preserve, don't improve"*)**, sacred and upstream scholarly texts are stored with explicit provenance metadata (`SOURCES.yaml`, `manifests/raw.sha256` covering `100%` of `corpus_provenance` via upstream L1 files and deterministic snapshots from `scripts/snapshot_local_raw_sources.mjs`, and the `corpus_provenance` SQLite table) and separated cleanly by license tier so public open-source distributions never bundle unredistributable works.

---

## 1. Tanzil Quran Text (`Uthmani, v1.1`) — Tier A (Redistributable Verbatim)

The canonical Unicode Uthmani Quran text (`raw/tanzil/2026-12-16/quran-uthmani.txt`, stored verbatim in `ayahs.text_tanzil_uthmani` and verified via SHA-256 at startup) is provided by the **Tanzil Project** (`https://tanzil.net`) under the Creative Commons Attribution 3.0 (`CC BY 3.0`) license with strict verbatim no-modification conditions:

```text
Copyright (C) 2007-2026 Tanzil Project
License: Creative Commons Attribution 3.0

This copy of the Quran text is carefully produced, highly
verified and continuously monitored by a group of specialists
at Tanzil Project.

TERMS OF USE:

- Permission is granted to copy and distribute verbatim copies
  of this text, but CHANGING IT IS NOT ALLOWED.

- This Quran text can be used in any website or application,
  provided that its source (Tanzil Project) is clearly indicated,
  and a link is made to tanzil.net to enable users to keep
  track of changes.

- This copyright notice shall be included in all copies of the
  text, and shall be reproduced appropriately in all files
  derived from or containing substantial portion of this text.

Please check updates at: https://tanzil.net/updates/
```

---

## 2. King Fahd Glorious Quran Printing Complex (KFGQPC) QCF V2 & Quran Foundation QCF V4 COLRv1 Fonts — Tier B (Scholarly Non-Commercial Display)

- **KFGQPC Uthmanic Script HAFS & QCF V2 Page Fonts (`public/fonts/qcf_v2/p1.woff2` – `p604.woff2`)**:
  - **Origin**: King Fahd Glorious Quran Printing Complex (*Mujamma' al-Malik Fahd li-Tiba'at al-Mushaf al-Sharif*), Madinah, Saudi Arabia (`https://qurancomplex.gov.sa` / `https://fonts.qurancomplex.gov.sa`).
  - **Terms**: Used unmodified for non-commercial scholarly display of the 604-page, 15-line Madani Mushaf layout. Glyph sequences (`code_v2`, `end_code_v2`) are never altered or reshaped.
- **Quran Foundation QCF V4 COLRv1 Multi-Layer Tajweed Fonts (`/api/fonts/qcf_v4/p1.woff2` – `p604.woff2`, cached locally in `public/fonts/qcf_v4/`)**:
  - **Origin**: Quran.com / Quran Foundation (`https://quran.foundation` / `https://verses.quran.com`).
  - **Terms**: Fetched on demand or served unmodified from local cache for non-commercial color-coded Tajweed rendering via CSS `font-palette` (`--Light`, `--Dark`, `--Sepia`).

---

## 3. Quranic Arabic Corpus Morphology (`v0.4`) — Tier A (`GPL-3.0`)

- **Dataset**: *The Quranic Arabic Corpus — Morphological Data (`morphology.txt`, Version 0.4)*
- **Author & Institution**: Kais Dukes, Language Research Group, University of Leeds (`https://corpus.quran.com`).
- **License**: **GNU General Public License v3.0 (`GPL-3.0`)**.
- **Architectural Separation & Integrity**:
  - Al-Wahyain is licensed under `GPL-3.0-or-later` specifically to maintain full license compatibility with the University of Leeds Quranic Arabic Corpus.
  - Verbatim sub-word morpheme rows (`PREFIX`, `STEM`, `SUFFIX`, Buckwalter features, roots, lemmas, and `STEM`-level POS tags across all `77,429` Quranic words / `128,219` `word_morphemes`) are stored in dedicated morphology structures (`word_morphemes` and morphology columns on `words`) without mutating the canonical Quranic Arabic script, powering hover word breakdown, lexical `root:`/`lem:`/`pos:` search, and the Root Concordance Explorer *(while dedicated Sarf paradigm tables are deferred to a future release)*.

---

## 4. UI & Typography Fonts (`OFL-1.1`) — Tier A (Open Font License)

- **IBM Plex Sans Arabic** (`public/fonts/IBMPlexSansArabic-*.ttf`, `ibm-plex-sans-arabic-*.woff2`):
  - Copyright © IBM Corp. Licensed under the **SIL Open Font License, Version 1.1 (`OFL-1.1`)**.
- **Montserrat**:
  - Copyright © Julieta Ulanovsky and contributors. Licensed under the **SIL Open Font License, Version 1.1 (`OFL-1.1`)**.

---

## 5. Public Domain Classical Urdu Translations — Tier A (Public Domain)

The following classical Urdu translations of the Qur'an were authored by scholars who passed away more than 75 years ago and are in the public domain under applicable copyright duration rules:

1. **Shaykh al-Hind Maulana Mahmud al-Hasan** (d. 1920 CE / 1339 AH) — `author_id = 'mahmud_hasan'`
2. **Maulana Muhammad Junagarhi** (d. 1941 CE / 1360 AH) — `author_id = 'junagarhi'`
3. **Maulana Fateh Muhammad Jalandhari** (d. 1947/1948 CE / 1367 AH) — `author_id = 'jalandhari'` (`resource_id = 'quran.com:234'`)

Word-by-Word Interlinear Glosses (`154,858` authentic word glosses across `77,429` words):
- **Urdu Word-by-Word Gloss (`translation_ur`)**: Hafiz Nazar Ahmad (`77,429` words).
- **English Word-by-Word Gloss (`translation_en`)**: Quran.com v4 / Corpus English WBW (`77,429` words).
- *(Synthetic duplicate WBW columns `ur2` / `en2` have been deprecated and cleared from public claims.)*

---

## 6. Local-Only / Not Redistributed in Public Releases (`Tier D`)

The following contemporary translations, commentaries (*Tafasir*), grammatical treatises, and audio recitations may exist inside a developer's or researcher's **private local workspace** (`data/quran_study.db`, `raw/translations/`, `raw/local-snapshots/`, `data/audio/`) for personal offline study. Because they remain under modern copyright or estate/publisher stewardship, **they are classified as `Tier D` (Local Personal / Research Copies) and are NOT redistributed in public Git repositories (`raw/translations/`, `raw/local-snapshots/`, and `data/*.db*` are `.gitignore`d) or in public binary releases without explicit written rights-holder permission or official runtime API fetching**:

### 6.1 Contemporary Translations (`Tier D` — Local-Only unless fetched from official API by end user)
- **Mufti Muhammad Taqi Usmani (Urdu — *Aasan Tarjuma-e-Quran*)** (`taqi_usmani`) — © Author / Maktaba Ma'ariful Quran, Karachi.
- **Mufti Muhammad Taqi Usmani (English)** (`taqi_usmani_en`) — © Author / Maktaba Ma'ariful Quran.
- **Sayyid Abul A'la Maududi (Urdu Translation & 114 Surah Introductions from *Tafheem-ul-Quran*)** (`maududi`) — © Islamic Publications / Idara Tarjuman-ul-Quran, Lahore.
- **Dr. Israr Ahmad (Urdu — *Bayan-ul-Quran*)** (`israr_ahmad`) — © Markazi Anjuman Khuddam-ul-Quran, Lahore.
- **Saheeh International (English)** (`sahih_intl`) — © Al-Muntada Al-Islami / Saheeh International.
- **Prof. M.A.S. Abdel Haleem (*The Qur'an: A New Translation*, English)** (`abdel_haleem`) — © M.A.S. Abdel Haleem / Oxford University Press (2004). **Strictly excluded from any public bundle or redistribution.**

### 6.2 Urdu Commentaries (*Tafasir*) & Grammatical Treatises (`Tier D` — Local-Only)
- ***Bayan-ul-Quran*** (`bayan_ul_quran`) — Dr. Israr Ahmad (Markazi Anjuman Khuddam-ul-Quran, Lahore).
- ***Tafheem-ul-Quran*** (`tafheem`) — Sayyid Abul A'la Maududi (Idara Tarjuman-ul-Quran / Islamic Publications).
- ***Ma'ariful Quran*** (`maarif`) — Mufti Muhammad Shafi Usmani (Maktaba Ma'ariful Quran, Karachi).
- ***Tafsir Ibn Kathir* (Urdu Translation)** (`ibn_kathir`) — Classical Arabic original by Hafiz Ibn Kathir (d. 774 AH, Public Domain); Urdu translation edition by Maulana Muhammad Junagarhi / Darussalam verified locally.
- ***Tafsir As-Sa'di* (*Taysir al-Karim al-Rahman*, Urdu Edition)** (`saadi`) — Shaykh Abdur-Rahman ibn Nasir al-Sa'di (d. 1956 CE); Urdu translation © Darussalam / publisher.
- ***Taysir-ul-Quran*** (`tayseer`) — Maulana Abdur-Rahman Kilani (Maktaba al-Salam, Lahore).
- **Urdu *I'rab al-Qur'an* & *Lughat* Treatise (340 Passages)** (`urdu_irab_ahmedyar`) — Prof. Hafiz Ahmed Yar.

### 6.3 On-Demand Audio Recitation (`Tier D` — Local Cache Only)
- **Shaykh Mishary Rashid Alafasy (`128 kbps` per-ayah MP3s)**:
  - Streamed and cached locally on demand into `data/audio/alafasy/` (`gitignored`) from official community CDNs (`EveryAyah.com` / `verses.quran.com`) and never committed to source control.

---

## Rights-Holder Inquiries & Takedown Contact

If you represent an upstream scholarly institution, publisher, or estate and wish to update an attribution, grant explicit redistribution terms for an offline community bundle, or request changes to any metadata entry, please open an issue at [https://github.com/arehman-dev/al-wahyain](https://github.com/arehman-dev/al-wahyain).
