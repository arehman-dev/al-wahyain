import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { rebuildFts5 } from './setup_fts5.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');
const DB_PATH = path.join(ROOT_DIR, 'data', 'quran_study.db');
const MANIFEST_PATH = path.join(ROOT_DIR, 'manifests', 'raw.sha256');

// Complete Extended Buckwalter -> Arabic maps (Leeds Quranic Arabic Corpus v0.4)
const BW_COMMON = {
  "'": 'ء', '>': 'أ', '&': 'ؤ', '}': 'ئ', '<': 'إ',
  'A': 'ا', 'b': 'ب', 'p': 'ة', 't': 'ت', 'v': 'ث',
  'j': 'ج', 'H': 'ح', 'x': 'خ', 'd': 'د', '*': 'ذ',
  'r': 'ر', 'z': 'ز', 's': 'س', '$': 'ش', 'S': 'ص',
  'D': 'ض', 'T': 'ط', 'Z': 'ظ', 'E': 'ع', 'g': 'غ',
  '_': 'ـ', 'f': 'ف', 'q': 'ق', 'k': 'ك', 'l': 'ل',
  'm': 'م', 'n': 'ن', 'h': 'ه', 'w': 'و', 'Y': 'ى',
  'y': 'ي', 'F': 'ً', 'N': 'ٌ', 'K': 'ٍ', 'a': 'َ',
  'u': 'ُ', 'i': 'ِ', '~': 'ّ', 'o': 'ْ', '`': 'ٰ',
  '^': 'ٓ', '#': 'ٔ', ':': 'ۜ', '@': '۟', '"': '۠',
  '[': 'ۢ', ';': 'ۣ', ',': 'ۥ', '.': 'ۦ', '!': 'ۨ',
  '-': '۪', '+': '۫', '%': '۬', ']': 'ۭ'
};

export function bwToArabicForm(bw) {
  if (!bw) return '';
  let out = '';
  for (const ch of bw) {
    if (ch === '{') out += 'ٱ';
    else out += BW_COMMON[ch] ?? ch;
  }
  return out;
}

export function bwToArabicLexical(bw) {
  if (!bw) return null;
  const cleaned = bw.replace(/\d+$/, '');
  let out = '';
  for (const ch of cleaned) {
    if (ch === '{') out += 'ا';
    else out += BW_COMMON[ch] ?? ch;
  }
  return out;
}

// Complete 45-tag Quranic Arabic Corpus v0.4 POS mapping
export const POS_MAP = {
  N: 'اسم',
  PN: 'اسم علم',
  V: 'فعل',
  ADJ: 'صفة / نعت',
  IMPN: 'اسم فعل أمر',
  PRON: 'ضمير',
  DEM: 'اسم إشارة',
  REL: 'اسم موصول',
  T: 'ظرف زمان',
  LOC: 'ظرف مكان',
  P: 'حرف جر',
  DET: 'أداة تعريف',
  CONJ: 'حرف عطف',
  SUB: 'حرف مصدري',
  ACC: 'حرف مشبه بالفعل',
  AMD: 'حرف استدراك',
  ANS: 'حرف جواب',
  AVR: 'حرف ردع',
  CAUS: 'حرف تعليل',
  CERT: 'حرف تحقيق',
  CIRC: 'واو الحال',
  COM: 'واو المعية',
  COND: 'حرف شرط',
  EQ: 'همزة التسوية',
  EXH: 'حرف تحضيض',
  EXL: 'حرف تفصيل',
  EXP: 'أداة استثناء',
  FUT: 'حرف استقبال',
  INC: 'حرف ابتداء',
  INT: 'حرف تفسير',
  INTG: 'اسم استفهام',
  NEG: 'حرف نفي',
  PREV: 'كافة',
  PRO: 'حرف نهي',
  REM: 'حرف استئناف',
  RES: 'أداة حصر',
  RET: 'حرف إضراب',
  RSLT: 'حرف واقع في جواب الشرط',
  SUP: 'حرف زائد',
  SUR: 'حرف فجاءة',
  VOC: 'حرف نداء',
  INL: 'حروف مقطعة',
  EMPH: 'لام التوكيد',
  IMPV: 'لام الأمر',
  PRP: 'لام التعليل'
};

export const GRAMMAR_MAP = {
  NOM: 'مرفوع',
  ACC: 'منصوب',
  GEN: 'مجرور',
  JUS: 'مجزوم',
  'MOOD:JUS': 'مجزوم',
  'MOOD:SUBJ': 'منصوب',
  IND: 'مرفوع',
  INDEF: 'نكرة',
  PERF: 'ماضٍ',
  IMPF: 'مضارع',
  IMPV: 'أمر',
  PASS: 'مبني للمجهول',
  ACT: 'مبني للمعلوم',
  VN: 'مصدر',
  PCPL: 'مشتق',
  M: 'مذكر',
  MS: 'مفرد مذكر',
  F: 'مؤنث',
  FS: 'مفرد مؤنث',
  MD: 'مثنى مذكر',
  FD: 'مثنى مؤنث',
  MP: 'جمع مذكر',
  FP: 'جمع مؤنث',
  '1S': 'متكلم مفرد',
  '1P': 'متكلم جمع',
  '2MS': 'مخاطب مفرد مذكر',
  '2FS': 'مخاطب مفرد مؤنث',
  '2D': 'مخاطب مثنى',
  '2MD': 'مخاطب مثنى مذكر',
  '2FD': 'مخاطب مثنى مؤنث',
  '2MP': 'مخاطب جمع مذكر',
  '2FP': 'مخاطب جمع مؤنث',
  '3MS': 'غائب مفرد مذكر',
  '3FS': 'غائب مفرد مؤنث',
  '3D': 'غائب مثنى',
  '3MD': 'غائب مثنى مذكر',
  '3FD': 'غائب مثنى مؤنث',
  '3MP': 'غائب جمع مذكر',
  '3FP': 'غائب جمع مؤنث'
};

export function resolveArabicPos(posCode, hasRoot = false) {
  if (posCode === 'COND' && hasRoot) return 'اسم شرط';
  const mapped = POS_MAP[posCode];
  if (!mapped) {
    throw new Error(`Unmapped Leeds Corpus POS code: ${posCode}`);
  }
  return mapped;
}

export function parseMorphologyCorpus(morphFilePath) {
  const raw = fs.readFileSync(morphFilePath, 'utf-8');
  const lines = raw.split(/\r?\n/);
  const segments = [];
  const wordsByLoc = new Map();

  for (const line of lines) {
    if (!line || line.startsWith('#') || line.startsWith('LOCATION')) continue;
    const parts = line.split('\t');
    if (parts.length < 4) continue;
    const [locStr, formBw, posCode, featuresRaw] = parts;
    const m = locStr.match(/^\((\d+):(\d+):(\d+):(\d+)\)$/);
    if (!m) continue;

    const surahId = Number(m[1]);
    const ayahNumber = Number(m[2]);
    const position = Number(m[3]);
    const segmentIndex = Number(m[4]);
    const location = `${surahId}:${ayahNumber}:${position}`;

    let segmentType = 'STEM';
    let root = null;
    let lemma = null;
    const featTokens = featuresRaw.split('|');
    const grammarLabels = [];

    for (const tok of featTokens) {
      if (tok === 'PREFIX' || tok === 'STEM' || tok === 'SUFFIX') {
        segmentType = tok;
      } else if (tok.startsWith('ROOT:')) {
        root = bwToArabicLexical(tok.slice(5));
      } else if (tok.startsWith('LEM:')) {
        lemma = bwToArabicLexical(tok.slice(4));
      } else if (GRAMMAR_MAP[tok]) {
        grammarLabels.push(GRAMMAR_MAP[tok]);
      }
    }

    const posTag = resolveArabicPos(posCode, Boolean(root));
    const seg = {
      surah_id: surahId,
      ayah_number: ayahNumber,
      position,
      location,
      segment_index: segmentIndex,
      segment_type: segmentType,
      form_buckwalter: formBw,
      form_arabic: bwToArabicForm(formBw),
      pos_code: posCode,
      pos_tag: posTag,
      features_raw: featuresRaw,
      root,
      lemma,
      grammarLabels
    };

    segments.push(seg);
    if (!wordsByLoc.has(location)) wordsByLoc.set(location, []);
    wordsByLoc.get(location).push(seg);
  }

  const wordSummaries = new Map();
  for (const [loc, segList] of wordsByLoc.entries()) {
    const stemSeg =
      segList.find(s => s.segment_type === 'STEM') ||
      [...segList].reverse().find(s => s.segment_type !== 'PREFIX') ||
      segList[segList.length - 1];

    const root = stemSeg.root || segList.find(s => s.root)?.root || null;
    const lemma = stemSeg.lemma || segList.find(s => s.lemma)?.lemma || null;
    const posTag = resolveArabicPos(stemSeg.pos_code, Boolean(root));

    const details = [posTag];
    for (const lbl of stemSeg.grammarLabels) {
      if (!details.includes(lbl)) details.push(lbl);
    }

    wordSummaries.set(loc, {
      root,
      lemma,
      pos_tag: posTag,
      grammar_details: details.join(' • ')
    });
  }

  return { segments, wordSummaries };
}

function sha256File(absPath) {
  const buf = fs.readFileSync(absPath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function verifyRawManifest() {
  console.log('1. Verifying L1 raw/ SHA-256 manifest and chmod 444...');
  const content = fs.readFileSync(MANIFEST_PATH, 'utf-8').trim();
  const entries = content.split(/\r?\n/).filter(Boolean);
  const hashMap = new Map();

  for (const line of entries) {
    const m = line.match(/^([0-9a-f]{64})\s{2}(raw\/.+)$/);
    if (!m) throw new Error(`Malformed manifest line: ${line}`);
    const [, expectedHash, relPath] = m;
    const absPath = path.join(ROOT_DIR, relPath);
    if (!fs.existsSync(absPath)) throw new Error(`Missing raw file: ${relPath}`);
    const st = fs.statSync(absPath);
    if ((st.mode & 0o222) !== 0) {
      throw new Error(`Raw file is writable (expected chmod 444): ${relPath}`);
    }
    const actualHash = sha256File(absPath);
    if (actualHash !== expectedHash) {
      throw new Error(`SHA-256 mismatch for ${relPath}: got ${actualHash}`);
    }
    hashMap.set(relPath, actualHash);
  }
  console.log(`   ✓ Verified ${hashMap.size} immutable L1 raw files.`);
  return hashMap;
}

function populateTanzilUthmani(db) {
  console.log('2. Populating ayahs.text_tanzil_uthmani verbatim from Tanzil v1.1...');
  const cols = db.prepare('PRAGMA table_info(ayahs)').all().map(c => c.name);
  if (!cols.includes('text_tanzil_uthmani')) {
    db.exec('ALTER TABLE ayahs ADD COLUMN text_tanzil_uthmani TEXT;');
  }

  const rawPath = path.join(ROOT_DIR, 'raw/tanzil/2026-12-16/quran-uthmani.txt');
  const rawText = fs.readFileSync(rawPath, 'utf-8');

  if (rawText.includes('\ufeff')) {
    throw new Error('BOM (U+FEFF) detected in Tanzil raw file');
  }
  if (/[\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C]/.test(rawText)) {
    throw new Error('Bidi control characters detected in Tanzil raw file');
  }

  const lines = rawText.split('\n').map(l => l.replace(/\r$/, ''));
  const parsed = [];
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    const firstPipe = line.indexOf('|');
    const secondPipe = line.indexOf('|', firstPipe + 1);
    if (firstPipe === -1 || secondPipe === -1) continue;
    const surahId = Number(line.slice(0, firstPipe));
    const ayahNum = Number(line.slice(firstPipe + 1, secondPipe));
    const text = line.slice(secondPipe + 1);
    if (!surahId || !ayahNum || !text) {
      throw new Error(`Invalid Tanzil verse line: ${line}`);
    }
    parsed.push({ surahId, ayahNum, text });
  }

  if (parsed.length !== 6236) {
    throw new Error(`Expected 6236 Tanzil verses, got ${parsed.length}`);
  }

  const updateStmt = db.prepare(
    'UPDATE ayahs SET text_tanzil_uthmani = ? WHERE surah_id = ? AND ayah_number = ?'
  );

  db.exec('BEGIN TRANSACTION');
  for (const v of parsed) {
    const info = updateStmt.run(v.text, v.surahId, v.ayahNum);
    if (info.changes !== 1) {
      throw new Error(`Ayah ${v.surahId}:${v.ayahNum} missing in ayahs table`);
    }
  }
  db.exec('COMMIT');

  const populated = db.prepare(
    'SELECT count(*) AS c FROM ayahs WHERE text_tanzil_uthmani IS NOT NULL AND length(text_tanzil_uthmani) > 0'
  ).get().c;
  if (populated !== 6236) {
    throw new Error(`Tanzil verification failed: ${populated}/6236 populated`);
  }
  console.log('   ✓ Populated 6,236 verbatim Tanzil Uthmani verses (0 BOM, 0 bidi).');
}

function stripBidiMarksFromUthmani(db) {
  console.log('2b. Stripping stray BOM/bidi marks from ayahs.text_uthmani & words.text_uthmani...');
  const bidiRe = /[\uFEFF\u200E\u200F\u202A-\u202E]/g;
  const updateAyah = db.prepare('UPDATE ayahs SET text_uthmani = ? WHERE id = ?');
  const updateWord = db.prepare('UPDATE words SET text_uthmani = ? WHERE id = ?');
  let cleanedAyahs = 0;
  let cleanedWords = 0;

  db.exec('BEGIN TRANSACTION');
  for (const row of db.prepare('SELECT id, text_uthmani FROM ayahs').all()) {
    if (row.text_uthmani && bidiRe.test(row.text_uthmani)) {
      bidiRe.lastIndex = 0;
      updateAyah.run(row.text_uthmani.replace(bidiRe, '').trim(), row.id);
      cleanedAyahs++;
    }
    bidiRe.lastIndex = 0;
  }
  for (const row of db.prepare('SELECT id, text_uthmani FROM words').all()) {
    if (row.text_uthmani && bidiRe.test(row.text_uthmani)) {
      bidiRe.lastIndex = 0;
      updateWord.run(row.text_uthmani.replace(bidiRe, '').trim(), row.id);
      cleanedWords++;
    }
    bidiRe.lastIndex = 0;
  }
  db.exec('COMMIT');
  console.log(`   ✓ Stripped BOM/bidi marks from ${cleanedAyahs} ayahs and ${cleanedWords} words.`);
}

function repairTranslations(db) {
  console.log('3. Repairing translations (DATA-01, DATA-02, DATA-06)...');
  const cols = db.prepare('PRAGMA table_info(translations)').all().map(c => c.name);
  if (!cols.includes('resource_id')) {
    db.exec('ALTER TABLE translations ADD COLUMN resource_id TEXT;');
  }

  const ayahs = db.prepare(
    'SELECT surah_id, ayah_number FROM ayahs ORDER BY surah_id ASC, ayah_number ASC'
  ).all();
  if (ayahs.length !== 6236) {
    throw new Error(`Expected 6236 canonical ayahs, found ${ayahs.length}`);
  }

  const jalPath = path.join(ROOT_DIR, 'raw/translations/quran-com-v4-234-jalandhari.json');
  const jalJson = JSON.parse(fs.readFileSync(jalPath, 'utf-8'));
  const jalList = jalJson.translations || [];
  if (jalList.length !== 6236) {
    throw new Error(`Expected 6236 Jalandhari rows, found ${jalList.length}`);
  }

  const taqiPath = path.join(
    ROOT_DIR,
    'raw/translations/quran-api-93e6f64-urd-muhammadtaqiusm.json'
  );
  const taqiJson = JSON.parse(fs.readFileSync(taqiPath, 'utf-8'));
  const taqiList = taqiJson.quran || [];
  if (taqiList.length !== 6236) {
    throw new Error(`Expected 6236 Taqi Usmani rows, found ${taqiList.length}`);
  }

  db.exec('BEGIN TRANSACTION');

  // Deduplicate keeping MIN(id) per (surah_id, ayah_number, author_id)
  db.exec(`
    DELETE FROM translations
    WHERE id NOT IN (
      SELECT MIN(id)
      FROM translations
      GROUP BY surah_id, ayah_number, author_id
    );
  `);

  // Delete corrupted jalandhari (Hebrew 233) & misattributed taqi_usmani (234)
  db.exec("DELETE FROM translations WHERE author_id IN ('jalandhari', 'taqi_usmani');");

  const insertStmt = db.prepare(`
    INSERT INTO translations (surah_id, ayah_number, author_id, author_name, language, text, resource_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < 6236; i++) {
    const a = ayahs[i];
    const cleanedText = (jalList[i].text || '')
      .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, '')
      .trim();
    if (!cleanedText) {
      throw new Error(`Empty Jalandhari text at ${a.surah_id}:${a.ayah_number}`);
    }
    insertStmt.run(
      a.surah_id,
      a.ayah_number,
      'jalandhari',
      'فتح محمد جالندھری',
      'ur',
      cleanedText,
      'quran.com:234'
    );
  }

  for (const item of taqiList) {
    const text = (item.text || '').trim();
    if (!item.chapter || !item.verse || !text) {
      throw new Error(`Invalid Taqi Usmani verse object: ${JSON.stringify(item)}`);
    }
    insertStmt.run(
      item.chapter,
      item.verse,
      'taqi_usmani',
      'مفتی محمد تقی عثمانی',
      'ur',
      text,
      'fawazahmed0/quran-api@93e6f64:urd-muhammadtaqiusm'
    );
  }

  // Backfill resource_id (and unify maududi author_name)
  const resourceBackfill = [
    ['maududi', 'quran.com:97'],
    ['junagarhi', 'quran.com:54'],
    ['mahmud_hasan', 'quran.com:151'],
    ['israr_ahmad', 'quran.com:158'],
    ['sahih_intl', 'quran.com:20'],
    ['taqi_usmani_en', 'quran.com:84'],
    ['abdel_haleem', 'quran.com:85']
  ];
  const updateRes = db.prepare(
    'UPDATE translations SET resource_id = ? WHERE author_id = ?'
  );
  for (const [authorId, resId] of resourceBackfill) {
    updateRes.run(resId, authorId);
  }
  db.prepare(
    "UPDATE translations SET author_name = 'سید ابوالاعلیٰ مودودی' WHERE author_id = 'maududi'"
  ).run();

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_translations_unique
    ON translations(surah_id, ayah_number, author_id);
  `);

  db.exec('COMMIT');

  // Verification assertions
  const totalTrans = db.prepare('SELECT count(*) AS c FROM translations').get().c;
  if (totalTrans !== 56124) {
    throw new Error(`Expected 56,124 translations, found ${totalTrans}`);
  }
  const nullMeta = db.prepare(
    'SELECT count(*) AS c FROM translations WHERE resource_id IS NULL OR author_name IS NULL'
  ).get().c;
  if (nullMeta !== 0) {
    throw new Error(`Found ${nullMeta} translations with NULL resource_id/author_name`);
  }
  const allTexts = db.prepare('SELECT id, author_id, text FROM translations').all();
  for (const row of allTexts) {
    if (/[\u0590-\u05FF]/.test(row.text)) {
      throw new Error(`Hebrew characters still present in translation id=${row.id}`);
    }
  }
  console.log('   ✓ Verified 56,124 translations (9 x 6,236), 0 Hebrew, 0 NULL metadata.');
}

function repairMorphology(db) {
  console.log('4. Rebuilding word_morphemes and STEM pos_tag on words (DATA-03)...');
  const morphPath = path.join(ROOT_DIR, 'raw/leeds-corpus/v0.4/morphology.txt');
  const { segments, wordSummaries } = parseMorphologyCorpus(morphPath);

  db.exec('DROP TABLE IF EXISTS word_morphemes;');
  db.exec([
    'CREATE TABLE word_morphemes (',
    '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
    '  surah_id INTEGER NOT NULL,',
    '  ayah_number INTEGER NOT NULL,',
    '  position INTEGER NOT NULL,',
    '  location TEXT NOT NULL,',
    '  segment_index INTEGER NOT NULL,',
    '  segment_type TEXT NOT NULL,',
    '  form_buckwalter TEXT NOT NULL,',
    '  form_arabic TEXT NOT NULL,',
    '  pos_code TEXT NOT NULL,',
    '  pos_tag TEXT NOT NULL,',
    '  features_raw TEXT NOT NULL,',
    '  root TEXT,',
    '  lemma TEXT,',
    '  UNIQUE(location, segment_index),',
    '  FOREIGN KEY(surah_id) REFERENCES surahs(id)',
    ');'
  ].join('\n'));
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_word_morphemes_ayah_pos ON word_morphemes(surah_id, ayah_number, position);'
  );

  const insertSeg = db.prepare(`
    INSERT INTO word_morphemes (
      surah_id, ayah_number, position, location, segment_index, segment_type,
      form_buckwalter, form_arabic, pos_code, pos_tag, features_raw, root, lemma
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const updateWord = db.prepare(`
    UPDATE words
    SET root = ?, lemma = ?, pos_tag = ?, grammar_details = ?
    WHERE location = ?
  `);

  db.exec('BEGIN TRANSACTION');
  for (const s of segments) {
    insertSeg.run(
      s.surah_id,
      s.ayah_number,
      s.position,
      s.location,
      s.segment_index,
      s.segment_type,
      s.form_buckwalter,
      s.form_arabic,
      s.pos_code,
      s.pos_tag,
      s.features_raw,
      s.root,
      s.lemma
    );
  }

  let updatedWords = 0;
  for (const [loc, summary] of wordSummaries.entries()) {
    const info = updateWord.run(
      summary.root,
      summary.lemma,
      summary.pos_tag,
      summary.grammar_details,
      loc
    );
    updatedWords += info.changes;
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_words_lemma ON words(lemma);
    CREATE INDEX IF NOT EXISTS idx_words_root ON words(root);
  `);

  // Refresh lexical_dictionary so lemma/root have clean Arabic (no stale Buckwalter ASCII)
  const hasLexDict = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='lexical_dictionary'"
  ).get();
  if (hasLexDict) {
    db.exec('DELETE FROM lexical_dictionary;');
    const allWords = db.prepare(
      'SELECT text_uthmani, text_clean, root, lemma FROM words'
    ).all();
    const tokenMap = new Map();
    for (const w of allWords) {
      if (!w.text_clean) continue;
      if (!tokenMap.has(w.text_clean)) {
        tokenMap.set(w.text_clean, {
          token_clean: w.text_clean,
          token_uthmani: w.text_uthmani,
          root: w.root,
          lemma: w.lemma,
          occurrences_count: 0
        });
      }
      tokenMap.get(w.text_clean).occurrences_count++;
    }
    const insertLex = db.prepare(`
      INSERT INTO lexical_dictionary (token_clean, token_uthmani, root, lemma, occurrences_count)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const item of tokenMap.values()) {
      insertLex.run(
        item.token_clean,
        item.token_uthmani,
        item.root,
        item.lemma,
        item.occurrences_count
      );
    }
  }

  db.exec('COMMIT');

  // Strict verification checks
  const badPrefixOnRoot = db.prepare(`
    SELECT count(*) AS c
    FROM words
    WHERE root IS NOT NULL
      AND (
        pos_tag LIKE 'أداة%'
        OR pos_tag LIKE 'حرف%'
        OR pos_tag LIKE 'لام%'
        OR pos_tag LIKE 'واو%'
        OR pos_tag LIKE 'همزة%'
      )
  `).get().c;
  if (badPrefixOnRoot !== 0) {
    throw new Error(`Found ${badPrefixOnRoot} rooted words with prefix/particle pos_tag`);
  }

  const rawLatinPos = db.prepare(
    "SELECT count(*) AS c FROM words WHERE pos_tag GLOB '*[A-Za-z]*'"
  ).get().c;
  if (rawLatinPos !== 0) {
    throw new Error(`Found ${rawLatinPos} raw English POS codes in words.pos_tag`);
  }

  const rawLatinLemma = db.prepare(
    "SELECT count(*) AS c FROM words WHERE lemma GLOB '*[A-Za-z0-9~#^`]*'"
  ).get().c;
  if (rawLatinLemma !== 0) {
    throw new Error(`Found ${rawLatinLemma} unmapped Buckwalter chars in words.lemma`);
  }

  console.log(
    `   ✓ Inserted ${segments.length} word_morphemes and updated ${updatedWords} words (0 prefix-on-root, 0 raw English POS).`
  );
}

function purgeSyntheticWbwAndUserTables(db) {
  console.log('5. Clearing synthetic secondary WBW glosses (DATA-04)...');
  const info = db.prepare(
    'UPDATE words SET translation_ur_2 = NULL, translation_en_2 = NULL'
  ).run();
  console.log(`   ✓ Cleared translation_ur_2 & translation_en_2 across ${info.changes} words.`);

  console.log('6. Dropping leaked personal user tables from quran_study.db (DATA-05)...');
  db.exec(`
    DROP TABLE IF EXISTS bookmarks;
    DROP TABLE IF EXISTS notes;
    DROP TABLE IF EXISTS highlights;
  `);
  console.log('   ✓ Dropped bookmarks, notes, and highlights from quran_study.db.');
}

function populateCorpusProvenance(db, rawHashes) {
  console.log('7. Populating corpus_provenance table...');
  db.exec('DROP TABLE IF EXISTS corpus_provenance;');
  db.exec([
    'CREATE TABLE corpus_provenance (',
    '  edition_id TEXT PRIMARY KEY,',
    '  corpus_type TEXT NOT NULL,',
    '  title TEXT NOT NULL,',
    '  author TEXT NOT NULL,',
    '  source_url TEXT NOT NULL,',
    '  pinned_version TEXT NOT NULL,',
    '  licence TEXT NOT NULL,',
    '  redistributable INTEGER NOT NULL,',
    '  raw_path TEXT,',
    '  raw_sha256 TEXT,',
    '  record_count INTEGER NOT NULL,',
    '  verified_at TEXT NOT NULL',
    ');'
  ].join('\n'));

  const tanzilPath = 'raw/tanzil/2026-12-16/quran-uthmani.txt';
  const qfPath = 'raw/quran-foundation/2026-12-16/quran-uthmani.json';
  const leedsPath = 'raw/leeds-corpus/v0.4/morphology.txt';
  const jalPath = 'raw/translations/quran-com-v4-234-jalandhari.json';
  const taqiPath = 'raw/translations/quran-api-93e6f64-urd-muhammadtaqiusm.json';
  const verifiedAt = '2026-12-16';

  const tafsirCount = slug =>
    db.prepare('SELECT count(*) AS c FROM tafasir WHERE tafsir_slug = ?').get(slug).c;
  const irabCount = db.prepare('SELECT count(*) AS c FROM urdu_irab_ahmedyar').get().c;

  const rows = [
    [
      'quran-tanzil-uthmani-v1.1',
      'quran_text',
      'Tanzil Quran Text (Uthmani, Version 1.1)',
      'Tanzil Project',
      'https://tanzil.net/pub/download/index.php?quranType=uthmani&outType=txt-2',
      '1.1',
      'CC BY 3.0 (Verbatim Only)',
      1,
      tanzilPath,
      rawHashes.get(tanzilPath),
      6236,
      verifiedAt
    ],
    [
      'quran-kfgqpc-medina-uthmani-v4',
      'quran_text',
      'KFGQPC Medina Mushaf Uthmani (Quran.Foundation API v4)',
      'King Fahd Glorious Quran Printing Complex / Quran.Foundation',
      'https://api.quran.com/api/v4/quran/verses/uthmani',
      'quran.com-api-v4@2026-12-16',
      'Quran.Foundation ToS / KFGQPC Sacred Text Terms',
      1,
      qfPath,
      rawHashes.get(qfPath),
      6236,
      verifiedAt
    ],
    [
      'leeds-quranic-arabic-corpus-v0.4',
      'morphology',
      'Quranic Arabic Corpus Morphology (v0.4)',
      'Kais Dukes (University of Leeds)',
      'https://corpus.quran.com/download/',
      '0.4',
      'GPL-3.0 (Tanzil Uthmani v1.0.2 CC BY-ND 3.0)',
      1,
      leedsPath,
      rawHashes.get(leedsPath),
      128219,
      verifiedAt
    ],
    [
      'trans-ur-jalandhari',
      'translation',
      'Fateh Muhammad Jalandhari Urdu Translation',
      'فتح محمد جالندھری',
      'https://api.quran.com/api/v4/quran/translations/234',
      'quran.com:234',
      'Public Domain (Author d. 1948)',
      1,
      jalPath,
      rawHashes.get(jalPath),
      6236,
      verifiedAt
    ],
    [
      'trans-ur-taqi-usmani',
      'translation',
      'Aasan Tarjuma-e-Quran (Urdu)',
      'مفتی محمد تقی عثمانی',
      'https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@93e6f64925ae76273520d636fcaaf061129f2316/editions/urd-muhammadtaqiusm.json',
      'fawazahmed0/quran-api@93e6f64:urd-muhammadtaqiusm',
      'All Rights Reserved (Maktaba Maariful Quran; personal study)',
      0,
      taqiPath,
      rawHashes.get(taqiPath),
      6236,
      verifiedAt
    ],
    [
      'trans-ur-maududi',
      'translation',
      'Tafheem-ul-Quran Urdu Translation',
      'سید ابوالاعلیٰ مودودی',
      'https://api.quran.com/api/v4/quran/translations/97',
      'quran.com:97',
      'Copyright Idara Tarjuman-ul-Quran (non-commercial study)',
      0,
      null,
      null,
      6236,
      verifiedAt
    ],
    [
      'trans-ur-junagarhi',
      'translation',
      'Maulana Muhammad Junagarhi Urdu Translation',
      'مولانا محمد جوناگڑھی',
      'https://api.quran.com/api/v4/quran/translations/54',
      'quran.com:54',
      'Public Domain (Author d. 1941) / KFGQPC Edition',
      1,
      null,
      null,
      6236,
      verifiedAt
    ],
    [
      'trans-ur-mahmud-hasan',
      'translation',
      'Shaykh al-Hind Maulana Mahmud al-Hasan Urdu Translation',
      'شیخ الہند مولانا محمود الحسن',
      'https://api.quran.com/api/v4/quran/translations/151',
      'quran.com:151',
      'Public Domain (Author d. 1920)',
      1,
      null,
      null,
      6236,
      verifiedAt
    ],
    [
      'trans-ur-israr-ahmad',
      'translation',
      'Bayan-ul-Quran Urdu Translation',
      'ڈاکٹر اسرار احمد',
      'https://api.quran.com/api/v4/quran/translations/158',
      'quran.com:158',
      'Anjuman Khuddam-ul-Quran Lahore (non-commercial study)',
      0,
      null,
      null,
      6236,
      verifiedAt
    ],
    [
      'trans-en-sahih-intl',
      'translation',
      'Saheeh International English Translation',
      'Saheeh International',
      'https://api.quran.com/api/v4/quran/translations/20',
      'quran.com:20',
      'Abul-Qasim Publishing House (non-commercial verbatim)',
      0,
      null,
      null,
      6236,
      verifiedAt
    ],
    [
      'trans-en-taqi-usmani',
      'translation',
      'The Meanings of the Noble Quran (English)',
      'Mufti Muhammad Taqi Usmani',
      'https://api.quran.com/api/v4/quran/translations/84',
      'quran.com:84',
      'All Rights Reserved (Maktaba Maariful Quran)',
      0,
      null,
      null,
      6236,
      verifiedAt
    ],
    [
      'trans-en-abdel-haleem',
      'translation',
      'The Quran: A New Translation (Oxford)',
      'M.A.S. Abdel Haleem',
      'https://api.quran.com/api/v4/quran/translations/85',
      'quran.com:85',
      'Copyright Oxford University Press (2004)',
      0,
      null,
      null,
      6236,
      verifiedAt
    ],
    [
      'tafsir-ur-tafheem',
      'tafsir',
      'تفہیم القرآن (Tafheem-ul-Quran)',
      'مولانا سید ابوالاعلیٰ مودودی',
      'https://www.readmaududi.com',
      'readmaududi-equranlibrary-2026',
      'Copyright Idara Tarjuman-ul-Quran (personal study)',
      0,
      null,
      null,
      tafsirCount('tafheem'),
      verifiedAt
    ],
    [
      'tafsir-ur-maarif',
      'tafsir',
      'معارف القرآن (Maariful Quran)',
      'مفتی محمد شفیع عثمانی',
      'https://www.equranlibrary.com',
      'equranlibrary-maarifulquran-2026',
      'Copyright Maktaba Maariful Quran Karachi (personal study)',
      0,
      null,
      null,
      tafsirCount('maarif'),
      verifiedAt
    ],
    [
      'tafsir-ur-ibn-kathir',
      'tafsir',
      'تفسیر ابنِ کثیر (اردو)',
      'حافظ عماد الدین ابنِ کثیر',
      'https://quran.com',
      'quran.com-ur-ibn-kathir-2026',
      'Classical Public Domain; Urdu Darussalam Copyright',
      0,
      null,
      null,
      tafsirCount('ibn_kathir'),
      verifiedAt
    ],
    [
      'tafsir-ur-bayan-ul-quran',
      'tafsir',
      'بیان القرآن (Bayan-ul-Quran)',
      'ڈاکٹر اسرار احمد',
      'https://tanzeemdigitallibrary.com/Book/bayan-ul-quran/11/60135/60572/83356',
      'tanzeemdigitallibrary-2026',
      'Markazi Anjuman Khuddam-ul-Quran Lahore (personal study)',
      0,
      null,
      null,
      tafsirCount('bayan_ul_quran'),
      verifiedAt
    ],
    [
      'tafsir-ur-tayseer',
      'tafsir',
      'تیسیر القرآن (Tayseer-ul-Quran)',
      'مولانا عبدالرحمٰن کیلانی',
      'https://www.equranlibrary.com',
      'equranlibrary-taiseerulquran-2026',
      'Maktaba al-Salam Lahore (personal study)',
      0,
      null,
      null,
      tafsirCount('tayseer'),
      verifiedAt
    ],
    [
      'tafsir-ur-saadi',
      'tafsir',
      'تفسیر السعدی (Tafsir as-Sadi Urdu)',
      'شیخ عبدالرحمٰن بن ناصر السعدی',
      'https://www.equranlibrary.com',
      'equranlibrary-saadi-2026',
      'Darussalam Urdu Edition (personal study)',
      0,
      null,
      null,
      tafsirCount('saadi'),
      verifiedAt
    ],
    [
      'irab-ur-ahmed-yar',
      'irab',
      'لغات القرآن و اعراب القرآن (Urdu Irab)',
      'پروفیسر حافظ احمد یار',
      'https://www.hafizahmedyar.com/lughat-ul-quran-text/',
      'tanzeemdigitallibrary-ahmedyar-2026',
      'Markazi Anjuman Khuddam-ul-Quran / Tanzeem Digital Library',
      0,
      null,
      null,
      irabCount,
      verifiedAt
    ]
  ];

  const insertStmt = db.prepare(`
    INSERT INTO corpus_provenance (
      edition_id, corpus_type, title, author, source_url, pinned_version,
      licence, redistributable, raw_path, raw_sha256, record_count, verified_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION');
  for (const r of rows) {
    insertStmt.run(...r);
  }
  db.exec('COMMIT');
  console.log(`   ✓ Populated ${rows.length} corpus_provenance rows.`);
}

export function runSacredIntegrityRebuild() {
  const t0 = Date.now();
  const rawHashes = verifyRawManifest();
  const db = new DatabaseSync(DB_PATH);

  try {
    populateTanzilUthmani(db);
    stripBidiMarksFromUthmani(db);
    repairTranslations(db);
    repairMorphology(db);
    purgeSyntheticWbwAndUserTables(db);
    populateCorpusProvenance(db, rawHashes);

    console.log('8. Rebuilding FTS5 indexes (BUG-06), setting user_version = 2, and VACUUM...');
    rebuildFts5(db);
    db.exec('PRAGMA user_version = 2;');
    db.exec('VACUUM;');

    const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
    console.log(`\n✅ Sacred Integrity Rebuild completed cleanly in ${elapsed}s!`);
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSacredIntegrityRebuild();
}
