import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, '..', 'data', 'quran_study.db');
const db = new DatabaseSync(dbPath);

console.log('Seeding multiple English and Urdu translations for all 114 Surahs...');

const TRANSLATIONS_CONFIG = [
  {
    id: 20,
    resource_id: 'quran.com:20',
    author_id: 'sahih_intl',
    author_name: 'Saheeh International',
    language: 'en'
  },
  {
    id: 84,
    resource_id: 'quran.com:84',
    author_id: 'taqi_usmani_en',
    author_name: 'Mufti Taqi Usmani (English)',
    language: 'en'
  },
  {
    id: 85,
    resource_id: 'quran.com:85',
    author_id: 'abdel_haleem',
    author_name: 'M.A.S. Abdel Haleem (Oxford)',
    language: 'en'
  },
  {
    id: 54,
    resource_id: 'quran.com:54',
    author_id: 'junagarhi',
    author_name: 'مولانا محمد جوناگڑھی',
    language: 'ur'
  },
  {
    id: 151,
    resource_id: 'quran.com:151',
    author_id: 'mahmud_hasan',
    author_name: 'شیخ الہند مولانا محمود الحسن',
    language: 'ur'
  },
  {
    id: 158,
    resource_id: 'quran.com:158',
    author_id: 'israr_ahmad',
    author_name: 'ڈاکٹر اسرار احمد (ترجمہ بیان القرآن)',
    language: 'ur'
  }
];

function cleanFootnotes(html) {
  if (!html) return '';
  return html.replace(/<sup[^>]*>.*?<\/sup>/gi, '').trim();
}

async function fetchTranslation(cfg) {
  try {
    const res = await fetch(`https://api.quran.com/api/v4/quran/translations/${cfg.id}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.translations || null;
  } catch (e) {
    console.error(`Error fetching translation ${cfg.author_name}:`, e.message);
    return null;
  }
}

// Order of all 6,236 verses
const ayahs = db.prepare('SELECT surah_id, ayah_number FROM ayahs ORDER BY surah_id, ayah_number').all();
console.log(`Loaded ${ayahs.length} ayahs in database.`);

const insertTranslationStmt = db.prepare([
  'INSERT OR REPLACE INTO translations (',
  '  surah_id, ayah_number, author_id, author_name, language, text, resource_id',
  ') VALUES (?, ?, ?, ?, ?, ?, ?)'
].join('\n'));

async function seedFullTranslations() {
  for (const cfg of TRANSLATIONS_CONFIG) {
    const existing = db
      .prepare('SELECT count(*) as c FROM translations WHERE author_id = ? AND resource_id IS NOT NULL')
      .get(cfg.author_id);
    if (existing.c >= 6236) {
      console.log(`✓ ${cfg.author_name} already fully seeded (${existing.c} verses).`);
      continue;
    }

    process.stdout.write(`Fetching ${cfg.author_name} (${cfg.language.toUpperCase()})... `);
    const data = await fetchTranslation(cfg);
    if (!data || data.length < 6236) {
      console.log(`FAILED or incomplete (${data?.length} verses).`);
      continue;
    }

    db.exec('BEGIN TRANSACTION');
    let inserted = 0;
    for (let i = 0; i < ayahs.length; i++) {
      const a = ayahs[i];
      const item = data[i];
      const text = cleanFootnotes(item?.text);
      if (text) {
        insertTranslationStmt.run(
          a.surah_id,
          a.ayah_number,
          cfg.author_id,
          cfg.author_name,
          cfg.language,
          text,
          cfg.resource_id
        );
        inserted++;
      }
    }
    db.exec('COMMIT');
    console.log(`✓ Saved ${inserted} verses.`);
    await new Promise(r => setTimeout(r, 200));
  }
}

async function main() {
  await seedFullTranslations();

  const stats = db.prepare(
    'SELECT author_id, author_name, language, resource_id, count(*) as count FROM translations GROUP BY author_id'
  ).all();
  console.log('\n📊 Updated Translation Authors in Database:');
  console.table(stats);
  db.close();
}

main().catch(console.error);
