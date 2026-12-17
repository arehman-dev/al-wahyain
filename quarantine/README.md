# Corpus Quarantine Log (`quarantine/`)

This directory records corrupted, misattributed, synthetic, or privacy-leaking records that were quarantined and purged from `data/quran_study.db` during the Sacred Text Integrity Repair (`2026-12-16`, `scripts/rebuild_sacred_integrity.mjs`).

## Quarantined & Purged Artifacts (`2026-12-16`)

1. **`DATA-01` — Hebrew Text Mislabelled as Fateh Muhammad Jalandhari Urdu (`translations.author_id = 'jalandhari'`)**
   - **Root Cause**: `scripts/seed_all_114_surahs.mjs` mapped Quran.com API v4 `resource_id = 233` (Dar Al-Salam Center Hebrew translation) to `author_id = 'jalandhari'` (`فتح محمد جالندھری`), inserting 5,364 Hebrew verses under Jalandhari's name alongside 914 earlier rows (6,278 total rows with 42 duplicates).
   - **Remediation**: Purged all old `jalandhari` rows and re-ingested all 6,236 authentic Urdu verses verbatim (with `<sup>` footnote tags stripped at the derived DB layer only) from `raw/translations/quran-com-v4-234-jalandhari.json` (`quran.com:234`). Verified `0` rows matching Hebrew Unicode range `[\u0590-\u05FF]`.

2. **`DATA-02` — Fateh Muhammad Jalandhari Text Misattributed to Mufti Muhammad Taqi Usmani (`translations.author_id = 'taqi_usmani'`)**
   - **Root Cause**: `scripts/seed_all_114_surahs.mjs` mapped Quran.com API v4 `resource_id = 234` (which is actually Fateh Muhammad Jalandhari's Urdu translation) to `author_id = 'taqi_usmani'` (`مفتی محمد تقی عثمانی`), resulting in 6,278 misattributed/duplicate rows.
   - **Remediation**: Purged all old `taqi_usmani` rows and ingested all 6,236 authentic *Aasan Tarjuma-e-Quran* Urdu verses by Mufti Muhammad Taqi Usmani from `raw/translations/quran-api-93e6f64-urd-muhammadtaqiusm.json` (`fawazahmed0/quran-api@93e6f64:urd-muhammadtaqiusm`).

3. **`DATA-06` — Duplicate Translation Rows (`translations.author_id = 'maududi'`)**
   - **Root Cause**: Missing unique constraint on `(surah_id, ayah_number, author_id)` allowed 42 duplicate rows for `maududi` (6,278 rows instead of 6,236).
   - **Remediation**: Deduplicated `translations` keeping `MIN(id)` per `(surah_id, ayah_number, author_id)` and enforced `UNIQUE INDEX idx_translations_unique ON translations(surah_id, ayah_number, author_id)`.

4. **`DATA-03` — Prefix POS Overwriting Stem POS & Incomplete Buckwalter Lemma Mapping (`words.pos_tag`, `words.lemma`)**
   - **Root Cause**: `scripts/seed_all_114_surahs.mjs` stored only the first morpheme segment's POS tag for each word (`!morphCache.has(key)`), causing words prefixed with `الـ` (`DET`), `وَ`/`فَ` (`CONJ`), or `بِ`/`لِ` (`P`) to display a particle/determiner POS tag despite carrying a triliteral lexical `root` (e.g., `ٱلرَّحْمَـٰنِ` tagged as `أداة تعريف` instead of `صفة / نعت`). Additionally, 25 Leeds Corpus POS codes (`REM`, `EMPH`, `PRP`, `FUT`, `INL`, etc.) lacked Arabic translations, and vowel/extended Buckwalter symbols in `LEM:` were left as raw ASCII (`اسoم`, `ر~aحoمaٰن`).
   - **Remediation**: Created full segment-level `word_morphemes` table (128,219 segments) from `raw/leeds-corpus/v0.4/morphology.txt`, mapped all 45 POS codes to classical Arabic grammatical terms, converted Extended Buckwalter cleanly to Arabic, and updated `words.pos_tag` strictly from the `STEM` segment across all 77,429 words.

5. **`DATA-04` — Synthetic Concatenated Secondary Word-by-Word Glosses (`words.translation_ur_2`, `words.translation_en_2`)**
   - **Root Cause**: `seedSecondaryWbw()` in `scripts/seed_multi_translations.mjs` fabricated secondary glosses by string-concatenating primary glosses with bracketed root/POS tags (e.g., `"All praises and thanks [حمد]"`, `"سب تعریف (أداة تعریف)"`) and presenting them as an independent scholarly word-by-word source.
   - **Remediation**: Cleared `translation_ur_2 = NULL` and `translation_en_2 = NULL` across all 77,429 rows in `words` and removed `seedSecondaryWbw()` from `scripts/seed_multi_translations.mjs`.

6. **`DATA-05` — Leaked Developer Personal Tables in Shipped Read-Only Corpus DB (`highlights`, `bookmarks`, `notes`)**
   - **Root Cause**: Prior to separating user state into `data/user_study.db`, 63 personal developer highlights (`2026-10-29` to `2026-11-02`) alongside empty `bookmarks` and `notes` tables remained inside `data/quran_study.db`.
   - **Remediation**: Dropped `bookmarks`, `notes`, and `highlights` from `data/quran_study.db` (`data/user_study.db` untouched) and ran `VACUUM` so freed SQLite pages contain zero residual personal data.
