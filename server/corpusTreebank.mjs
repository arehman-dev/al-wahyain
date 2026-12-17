/**
 * Corpus Treebank & Syntactic Dependency Parser Engine
 * Replicates corpus.quran.com syntactic treebank and morpheme decomposition
 * with 10 Classical Arabic Sarf Verb Forms (الأوزان العشرة).
 */

function loadAuthenticMorphemes(db, surahId, ayahNumber) {
  const byPosition = new Map();
  if (
    !db ||
    typeof db.prepare !== 'function' ||
    !Number.isInteger(Number(surahId)) ||
    !Number.isInteger(Number(ayahNumber))
  ) {
    return byPosition;
  }

  try {
    const hasTable = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'word_morphemes'")
      .get();
    if (!hasTable) return byPosition;

    const cols = new Set(
      db.prepare('PRAGMA table_info(word_morphemes)').all().map((c) => c.name)
    );
    const posCol = cols.has('position') ? 'position' : cols.has('word_position') ? 'word_position' : null;
    const idxCol = cols.has('segment_index')
      ? 'segment_index'
      : cols.has('morpheme_index')
        ? 'morpheme_index'
        : 'id';
    const textCol = cols.has('form_arabic') ? 'form_arabic' : cols.has('text') ? 'text' : null;
    const tagCol = cols.has('pos_tag') ? 'pos_tag' : cols.has('tag') ? 'tag' : null;

    if (!posCol || !textCol) return byPosition;

    const rows = db
      .prepare(
        `SELECT * FROM word_morphemes
         WHERE surah_id = ? AND ayah_number = ?
         ORDER BY ${posCol} ASC, ${idxCol} ASC`
      )
      .all(Number(surahId), Number(ayahNumber));

    for (const row of rows) {
      const wordPos = Number(row[posCol]);
      if (!Number.isInteger(wordPos)) continue;
      if (!byPosition.has(wordPos)) byPosition.set(wordPos, []);
      const seg = {
        type: row.segment_type || 'STEM',
        text: row[textCol] || '',
        pos: (tagCol && row[tagCol]) || row.pos_code || '',
        isAuthentic: true
      };
      if (row.pos_code) seg.pos_code = row.pos_code;
      if (row.root) seg.root = row.root;
      if (row.lemma) seg.lemma = row.lemma;
      if (row.features_raw) seg.features_raw = row.features_raw;
      byPosition.get(wordPos).push(seg);
    }
  } catch {
    // Fall back to heuristic sub-word splitting if authentic morpheme query fails
    return new Map();
  }

  return byPosition;
}

function buildHeuristicSubSegments(text, roleArabic, word) {
  const subSegments = [];
  if (
    (text.startsWith('وَ') ||
      text.startsWith('فَ') ||
      text.startsWith('بِ') ||
      text.startsWith('لِ') ||
      text.startsWith('كَ')) &&
    text.length > 2
  ) {
    subSegments.push({
      type: 'PREFIX',
      text: text[0],
      pos: text[0] === 'وَ' || text[0] === 'فَ' ? 'حرف عطف' : 'حرف جر'
    });
    subSegments.push({
      type: 'STEM',
      text: text.slice(1),
      pos: roleArabic,
      root: word.root,
      lemma: word.lemma
    });
  } else if ((text.startsWith('ٱل') || text.startsWith('ال')) && text.length > 2) {
    subSegments.push({
      type: 'PREFIX',
      text: 'الـ',
      pos: 'أداة تعريف'
    });
    subSegments.push({
      type: 'STEM',
      text: text.slice(2),
      pos: roleArabic,
      root: word.root,
      lemma: word.lemma
    });
  } else {
    subSegments.push({
      type: 'STEM',
      text,
      pos: roleArabic,
      root: word.root,
      lemma: word.lemma
    });
  }
  return subSegments;
}

export function buildAyahDependencyTree(words, optionsOrDb = null, surahIdArg = null, ayahNumberArg = null) {
  if (!words || words.length === 0) {
    return { isGenerated: true, nodes: [], edges: [], roots: [] };
  }

  let db = null;
  let surahId = surahIdArg ?? words[0]?.surah_id ?? null;
  let ayahNumber = ayahNumberArg ?? words[0]?.ayah_number ?? null;

  if (optionsOrDb && typeof optionsOrDb.prepare === 'function') {
    db = optionsOrDb;
  } else if (optionsOrDb && typeof optionsOrDb === 'object') {
    db = optionsOrDb.db && typeof optionsOrDb.db.prepare === 'function' ? optionsOrDb.db : null;
    surahId = optionsOrDb.surahId ?? optionsOrDb.surah_id ?? surahId;
    ayahNumber = optionsOrDb.ayahNumber ?? optionsOrDb.ayah_number ?? ayahNumber;
  }

  const authenticMorphemesByPos = loadAuthenticMorphemes(db, surahId, ayahNumber);

  const nodes = [];
  const edges = [];
  const rootsMap = new Map();

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const pos = w.pos_tag || '';
    const grammar = w.grammar_details || '';

    // Determine category and color
    let category = 'noun';
    let roleArabic = 'اسم';
    let roleCode = 'N';

    if (pos.includes('فعل') || grammar.includes('فعل')) {
      category = 'verb';
      roleCode = 'V';
      if (grammar.includes('ماض')) roleArabic = 'فعل ماضٍ';
      else if (grammar.includes('مضارع')) roleArabic = 'فعل مضارع';
      else if (grammar.includes('أمر')) roleArabic = 'فعل أمر';
      else roleArabic = 'فعل';
    } else if (pos.includes('حرف') || grammar.includes('حرف') || pos.includes('أداة')) {
      category = 'particle';
      roleCode = 'P';
      if (pos.includes('جر') || grammar.includes('جر')) roleArabic = 'حرف جر';
      else if (pos.includes('عطف') || grammar.includes('عطف')) roleArabic = 'حرف عطف';
      else if (pos.includes('نفي') || grammar.includes('نفي')) roleArabic = 'حرف نفي';
      else if (pos.includes('توكيد') || grammar.includes('توكيد')) roleArabic = 'حرف توكيد';
      else roleArabic = 'أداة / حرف';
    } else if (pos.includes('ضمير') || grammar.includes('ضمير')) {
      category = 'pronoun';
      roleCode = 'PRON';
      roleArabic = 'ضمير';
    } else if (pos.includes('اسم علم') || grammar.includes('اسم علم')) {
      category = 'proper_noun';
      roleCode = 'PN';
      roleArabic = 'اسم علم';
    } else if (grammar.includes('صفة') || grammar.includes('نعت')) {
      category = 'adjective';
      roleCode = 'ADJ';
      roleArabic = 'صفة / نعت';
    } else if (grammar.includes('موصول') || pos.includes('موصول')) {
      category = 'relative';
      roleCode = 'REL';
      roleArabic = 'اسم موصول';
    } else if (grammar.includes('مجرور')) {
      roleArabic = 'اسم مجرور';
    } else if (grammar.includes('مرفوع')) {
      roleArabic = 'اسم مرفوع';
    } else if (grammar.includes('منصوب')) {
      roleArabic = 'اسم منصوب';
    }

    // Prefer authentic Leeds `word_morphemes` from DB; fall back to heuristic splitting
    const wordPosition = w.position || (i + 1);
    const text = w.text_uthmani || '';
    const authenticSegments = authenticMorphemesByPos.get(wordPosition);
    const subSegments =
      authenticSegments && authenticSegments.length > 0
        ? authenticSegments
        : buildHeuristicSubSegments(text, roleArabic, w);

    // Add node
    nodes.push({
      id: wordPosition,
      position: wordPosition,
      text_uthmani: w.text_uthmani,
      root: w.root,
      lemma: w.lemma,
      pos_tag: w.pos_tag,
      grammar_details: w.grammar_details,
      translation_ur: w.translation_ur,
      translation_en: w.translation_en,
      category,
      role_arabic: roleArabic,
      role_code: roleCode,
      sub_segments: subSegments
    });

    if (w.root && !rootsMap.has(w.root)) {
      rootsMap.set(w.root, {
        root: w.root,
        lemma: w.lemma,
        pos: roleArabic,
        paradigms: generateSarfParadigms(w.root)
      });
    }
  }

  // Syntactic Dependency Edges Generation
  for (let i = 0; i < nodes.length; i++) {
    const cur = nodes[i];
    const prev = i > 0 ? nodes[i - 1] : null;
    const next = i < nodes.length - 1 ? nodes[i + 1] : null;

    // 1. Prepositional Phrase (Jar wa Majrur)
    if (prev && prev.category === 'particle' && prev.role_arabic === 'حرف جر') {
      edges.push({
        source: prev.position,
        target: cur.position,
        label_arabic: 'جار ومجرور',
        label_code: 'GEN'
      });
    }

    // 2. Conjunction (Harf 'Atf)
    if (cur.category === 'particle' && cur.role_arabic === 'حرف عطف' && next) {
      edges.push({
        source: cur.position,
        target: next.position,
        label_arabic: 'معطوف',
        label_code: 'LINK'
      });
    }

    // 3. Adjective / Sifah (Attribution)
    if (cur.category === 'adjective' && prev) {
      edges.push({
        source: prev.position,
        target: cur.position,
        label_arabic: 'صفة / نعت',
        label_code: 'MOD'
      });
    }

    // 4. Verb to Subject / Object
    if (cur.category === 'verb') {
      // Find following noun or pronoun as subject / object
      for (let j = i + 1; j < Math.min(i + 4, nodes.length); j++) {
        const candidate = nodes[j];
        if (candidate.category === 'noun' || candidate.category === 'proper_noun' || candidate.category === 'pronoun') {
          if (candidate.grammar_details?.includes('مرفوع')) {
            edges.push({
              source: cur.position,
              target: candidate.position,
              label_arabic: 'فاعل',
              label_code: 'SUBJ'
            });
            break;
          } else if (candidate.grammar_details?.includes('منصوب')) {
            edges.push({
              source: cur.position,
              target: candidate.position,
              label_arabic: 'مفعول به',
              label_code: 'OBJ'
            });
            break;
          }
        }
      }
    }

    // 5. Genitive Construct (Mudaf wa Mudaf Ilayh)
    if (cur.grammar_details?.includes('مجرور') && prev && prev.category === 'noun' && !edges.some(e => e.target === cur.position)) {
      edges.push({
        source: prev.position,
        target: cur.position,
        label_arabic: 'مضاف إليه',
        label_code: 'POSS'
      });
    }
  }

  return {
    isGenerated: true,
    nodes,
    edges,
    roots: Array.from(rootsMap.values())
  };
}

/**
 * 10 Classical Arabic Sarf Verb Forms (الأوزان العشرة) generator
 */
export function generateSarfParadigms(root) {
  const cleanRoot = typeof root === 'string' ? root.replace(/[\sـ]+/g, '') : '';
  if (cleanRoot.length < 3) return [];
  const r1 = cleanRoot[0];
  const r2 = cleanRoot[1];
  const r3 = cleanRoot[2];

  return [
    {
      form: 'I',
      wazan: 'فَعَلَ',
      madi: `${r1}َ${r2}َ${r3}َ`,
      mudari: `يَ${r1}ْ${r2}ُ${r3}ُ`,
      masdar: 'فَعْل / فِعَالَة',
      ism_fail: `${r1}َا${r2}ِ${r3}`,
      ism_maful: `مَ${r1}ْ${r2}ُو${r3}`,
      meaning: 'Basic triliteral base verb',
      isGenerated: true
    },
    {
      form: 'II',
      wazan: 'فَعَّلَ',
      madi: `${r1}َ${r2}َّ${r3}َ`,
      mudari: `يُ${r1}َ${r2}ِّ${r3}ُ`,
      masdar: 'تَفْعِيل',
      ism_fail: `مُ${r1}َ${r2}ِّ${r3}`,
      ism_maful: `مُ${r1}َ${r2}َّ${r3}`,
      meaning: 'Intensive or Causative action (تعدية وتكثير)',
      isGenerated: true
    },
    {
      form: 'III',
      wazan: 'فَاعَلَ',
      madi: `${r1}َا${r2}َ${r3}َ`,
      mudari: `يُ${r1}َا${r2}ِ${r3}ُ`,
      masdar: 'مُفَاعَلَة',
      ism_fail: `مُ${r1}َا${r2}ِ${r3}`,
      ism_maful: `مُ${r1}َا${r2}َ${r3}`,
      meaning: 'Reciprocity or Attempt (مشاركة ومحاولة)',
      isGenerated: true
    },
    {
      form: 'IV',
      wazan: 'أَفْعَلَ',
      madi: `أَ${r1}ْ${r2}َ${r3}َ`,
      mudari: `يُ${r1}ْ${r2}ِ${r3}ُ`,
      masdar: 'إِفْعَال',
      ism_fail: `مُ${r1}ْ${r2}ِ${r3}`,
      ism_maful: `مُ${r1}ْ${r2}َ${r3}`,
      meaning: 'Transitive / Causative (تعدية)',
      isGenerated: true
    },
    {
      form: 'V',
      wazan: 'تَفَعَّلَ',
      madi: `تَ${r1}َ${r2}َّ${r3}َ`,
      mudari: `يَتَ${r1}َ${r2}َّ${r3}ُ`,
      masdar: 'تَفَعُّل',
      ism_fail: `مُتَ${r1}َ${r2}ِّ${r3}`,
      ism_maful: `مُتَ${r1}َ${r2}َّ${r3}`,
      meaning: 'Reflexive of Form II / Gradual achievement (مطاوعة وتكلف)',
      isGenerated: true
    },
    {
      form: 'VI',
      wazan: 'تَفَاعَلَ',
      madi: `تَ${r1}َا${r2}َ${r3}َ`,
      mudari: `يَتَ${r1}َا${r2}َ${r3}ُ`,
      masdar: 'تَفَاعُل',
      ism_fail: `مُتَ${r1}َا${r2}ِ${r3}`,
      ism_maful: `مُتَ${r1}َا${r2}َ${r3}`,
      meaning: 'Mutual interaction or Simulation (تفاعل وتظاهر)',
      isGenerated: true
    },
    {
      form: 'VII',
      wazan: 'انْفَعَلَ',
      madi: `انْ${r1}َ${r2}َ${r3}َ`,
      mudari: `يَنْ${r1}َ${r2}ِ${r3}ُ`,
      masdar: 'انْفِعَال',
      ism_fail: `مُنْ${r1}َ${r2}ِ${r3}`,
      ism_maful: '—',
      meaning: 'Passive / Involuntary result (مطاوعة مجرد)',
      isGenerated: true
    },
    {
      form: 'VIII',
      wazan: 'افْتَعَلَ',
      madi: `ا${r1}ْتَ${r2}َ${r3}َ`,
      mudari: `يَ${r1}ْتَ${r2}ِ${r3}ُ`,
      masdar: `ا${r1}ْتِ${r2}َا${r3}`,
      ism_fail: `مُ${r1}ْتَ${r2}ِ${r3}`,
      ism_maful: `مُ${r1}ْتَ${r2}َ${r3}`,
      meaning: 'Effort or Acquisition (اكتساب واجتهاد)',
      isGenerated: true
    },
    {
      form: 'IX',
      wazan: 'افْعَلَّ',
      madi: `ا${r1}ْ${r2}َ${r3}َّ`,
      mudari: `يَ${r1}ْ${r2}َ${r3}ُّ`,
      masdar: `ا${r1}ْ${r2}ِ${r3}َا${r3}`,
      ism_fail: `مُ${r1}ْ${r2}َ${r3}ّ`,
      ism_maful: '—',
      meaning: 'Colors, physical traits, or intensity (الألوان والعيوب)',
      isGenerated: true
    },
    {
      form: 'X',
      wazan: 'اسْتَفْعَلَ',
      madi: `اسْتَ${r1}ْ${r2}َ${r3}َ`,
      mudari: `يَسْتَ${r1}ْ${r2}ِ${r3}ُ`,
      masdar: 'اسْتِفْعَال',
      ism_fail: `مُسْتَ${r1}ْ${r2}ِ${r3}`,
      ism_maful: `مُسْتَ${r1}ْ${r2}َ${r3}`,
      meaning: 'Seeking or Requesting (طلب وتحول)',
      isGenerated: true
    }
  ];
}
