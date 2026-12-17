-- Al-Wahyain Corpus Database Schema (PRAGMA user_version = 2)
-- Generated from sqlite_master of data/quran_study.db
PRAGMA foreign_keys = ON;
PRAGMA user_version = 2;

-- 1. Surahs
CREATE TABLE IF NOT EXISTS surahs (
    id INTEGER PRIMARY KEY,
    name_arabic TEXT NOT NULL,
    name_simple TEXT NOT NULL,
    name_urdu TEXT NOT NULL,
    revelation_place TEXT NOT NULL,
    verses_count INTEGER NOT NULL,
    page_start INTEGER NOT NULL,
    page_end INTEGER NOT NULL
);

-- 2. Ayahs
CREATE TABLE IF NOT EXISTS ayahs (
    id INTEGER PRIMARY KEY,
    surah_id INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    verse_key TEXT NOT NULL UNIQUE,
    text_uthmani TEXT NOT NULL,
    text_indopak TEXT NOT NULL,
    text_tajweed TEXT NOT NULL,
    page_madani INTEGER NOT NULL,
    page_indopak INTEGER NOT NULL,
    audio_url TEXT,
    audio_segments TEXT, -- JSON array: [[word_idx, start_ms, end_ms], ...]
    end_code_v2 TEXT,
    text_clean TEXT,
    text_tanzil_uthmani TEXT,
    FOREIGN KEY(surah_id) REFERENCES surahs(id)
);
CREATE INDEX IF NOT EXISTS idx_ayahs_surah_ayah ON ayahs(surah_id, ayah_number);
CREATE INDEX IF NOT EXISTS idx_ayahs_page_madani ON ayahs(page_madani);
CREATE INDEX IF NOT EXISTS idx_ayahs_page_indopak ON ayahs(page_indopak);
CREATE INDEX IF NOT EXISTS idx_ayahs_text_clean ON ayahs(text_clean);

-- 3. Words & Morphology
CREATE TABLE IF NOT EXISTS words (
    id INTEGER PRIMARY KEY,
    surah_id INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    position INTEGER NOT NULL,
    location TEXT NOT NULL UNIQUE, -- e.g. "1:1:1"
    text_uthmani TEXT NOT NULL,
    text_indopak TEXT NOT NULL,
    translation_ur TEXT,
    translation_en TEXT,
    audio_url TEXT,
    root TEXT,
    lemma TEXT,
    pos_tag TEXT,
    grammar_details TEXT,
    translation_ur_2 TEXT,
    translation_en_2 TEXT,
    page_number INTEGER,
    line_number INTEGER,
    code_v2 TEXT,
    end_code_v2 TEXT,
    text_clean TEXT,
    FOREIGN KEY(surah_id) REFERENCES surahs(id)
);
CREATE INDEX IF NOT EXISTS idx_words_surah_ayah ON words(surah_id, ayah_number);
CREATE INDEX IF NOT EXISTS idx_words_root ON words(root);
CREATE INDEX IF NOT EXISTS idx_words_lemma ON words(lemma);
CREATE INDEX IF NOT EXISTS idx_words_text_clean ON words(text_clean);

CREATE TABLE IF NOT EXISTS word_morphemes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    surah_id INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    position INTEGER NOT NULL,
    location TEXT NOT NULL,
    segment_index INTEGER NOT NULL,
    segment_type TEXT NOT NULL,
    form_buckwalter TEXT NOT NULL,
    form_arabic TEXT NOT NULL,
    pos_code TEXT NOT NULL,
    pos_tag TEXT NOT NULL,
    features_raw TEXT NOT NULL,
    root TEXT,
    lemma TEXT,
    UNIQUE(location, segment_index),
    FOREIGN KEY(surah_id) REFERENCES surahs(id)
);
CREATE INDEX IF NOT EXISTS idx_word_morphemes_ayah_pos ON word_morphemes(surah_id, ayah_number, position);

-- 4. Translations
CREATE TABLE IF NOT EXISTS translations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    surah_id INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    language TEXT NOT NULL, -- "ur" or "en"
    text TEXT NOT NULL,
    resource_id TEXT,
    FOREIGN KEY(surah_id) REFERENCES surahs(id)
);
CREATE INDEX IF NOT EXISTS idx_translations_surah_ayah ON translations(surah_id, ayah_number);
CREATE INDEX IF NOT EXISTS idx_translations_author ON translations(author_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_translations_unique ON translations(surah_id, ayah_number, author_id);

-- 5. Tafasir
CREATE TABLE IF NOT EXISTS tafasir (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tafsir_slug TEXT NOT NULL, -- "tafheem", "maarif", "ibn_kathir", "tayseer", "bayan_ul_quran", "saadi"
    tafsir_name TEXT NOT NULL,
    author_name TEXT NOT NULL,
    surah_id INTEGER NOT NULL,
    ayah_from INTEGER NOT NULL,
    ayah_to INTEGER NOT NULL,
    title TEXT,
    content_html TEXT NOT NULL,
    footnotes_json TEXT, -- JSON array of footnotes
    source_attribution TEXT,
    source_url TEXT,
    FOREIGN KEY(surah_id) REFERENCES surahs(id)
);
CREATE INDEX IF NOT EXISTS idx_tafasir_range ON tafasir(tafsir_slug, surah_id, ayah_from, ayah_to);

-- 6. Roots & Lexical Dictionary
CREATE TABLE IF NOT EXISTS roots (
    root TEXT PRIMARY KEY,
    root_arabic TEXT NOT NULL,
    meanings_ur TEXT,
    meanings_en TEXT,
    occurrences_count INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lexical_dictionary (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_clean TEXT NOT NULL,
    token_uthmani TEXT NOT NULL,
    root TEXT,
    lemma TEXT,
    occurrences_count INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lexical_token_clean ON lexical_dictionary(token_clean);
CREATE INDEX IF NOT EXISTS idx_lexical_root ON lexical_dictionary(root);
CREATE INDEX IF NOT EXISTS idx_lexical_lemma ON lexical_dictionary(lemma);

-- 7. Surah Introductions & Urdu I'rab
CREATE TABLE IF NOT EXISTS surah_introductions (
    id INTEGER PRIMARY KEY,
    surah_id INTEGER NOT NULL UNIQUE,
    title_ur TEXT,
    title_en TEXT,
    source_ur TEXT DEFAULT 'سید ابو اعلیٰ مودودیؒ - تفہیم القرآن',
    source_en TEXT DEFAULT 'Sayyid Abul Ala Maududi - Tafhim al-Qur''an',
    short_text_ur TEXT,
    short_text_en TEXT,
    text_html_ur TEXT NOT NULL,
    text_html_en TEXT NOT NULL,
    FOREIGN KEY(surah_id) REFERENCES surahs(id)
);
CREATE INDEX IF NOT EXISTS idx_surah_intro_surah_id ON surah_introductions(surah_id);

CREATE TABLE IF NOT EXISTS urdu_irab_ahmedyar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    surah_id INTEGER NOT NULL,
    ayah_start INTEGER NOT NULL,
    ayah_end INTEGER NOT NULL,
    title_ur TEXT NOT NULL,
    url TEXT NOT NULL,
    content_html TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_irab_surah ON urdu_irab_ahmedyar(surah_id);
CREATE INDEX IF NOT EXISTS idx_irab_surah_ayah ON urdu_irab_ahmedyar(surah_id, ayah_start, ayah_end);

-- 8. Corpus Provenance
CREATE TABLE IF NOT EXISTS corpus_provenance (
    edition_id TEXT PRIMARY KEY,
    corpus_type TEXT NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    source_url TEXT NOT NULL,
    pinned_version TEXT NOT NULL,
    licence TEXT NOT NULL,
    redistributable INTEGER NOT NULL,
    raw_path TEXT,
    raw_sha256 TEXT,
    record_count INTEGER NOT NULL,
    verified_at TEXT NOT NULL
);

-- 9. FTS5 Virtual Tables
CREATE VIRTUAL TABLE IF NOT EXISTS ayahs_fts USING fts5(
    surah_id UNINDEXED,
    ayah_number UNINDEXED,
    verse_key,
    text_uthmani,
    text_tanzil_uthmani,
    text_clean,
    text_indopak,
    translations_text,
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE VIRTUAL TABLE IF NOT EXISTS tafasir_fts USING fts5(
    surah_id UNINDEXED,
    ayah_from UNINDEXED,
    ayah_to UNINDEXED,
    tafsir_slug UNINDEXED,
    tafsir_name,
    author_name,
    content_text,
    tokenize = 'unicode61 remove_diacritics 2'
);
