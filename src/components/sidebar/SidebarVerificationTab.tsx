import React from 'react';
import { ShieldCheck, CheckCircle2, Check } from 'lucide-react';

/**
 * Text Verification & Authenticity tab presenting corpus provenance, typography, sanitization, and local-first audit details.
 */
export const SidebarVerificationTab: React.FC = () => {
  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800 space-y-1.5 pr-10">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full border border-[#2ca4ab]/40 bg-[#2ca4ab]/10 text-[#0e7490] dark:text-[#2ca4ab] text-[11px] font-bold font-mono flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Provenance, Orthography &amp; Corpus Audit</span>
          </span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-[#2ca4ab]" />
          <span>Text Verification, Orthography &amp; Commentary Provenance</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-sans">
          Formal technical audit and scholarly provenance declaration for Quranic script, diacritics, typography glyphs, and commentary integrity:
        </p>
      </div>

      {/* Verification Metric Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center">
          <div className="text-xl sm:text-2xl font-bold text-[#0e7490] dark:text-[#2ca4ab] font-mono">114</div>
          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Surahs</div>
          <div className="text-[10px] text-slate-400">Standard Madani Sequence</div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center">
          <div className="text-xl sm:text-2xl font-bold text-[#0e7490] dark:text-[#2ca4ab] font-mono">6,236</div>
          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Ayahs</div>
          <div className="text-[10px] text-slate-400">Tanzil &amp; KFGQPC Verified</div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center">
          <div className="text-xl sm:text-2xl font-bold text-[#0e7490] dark:text-[#2ca4ab] font-mono">77,429</div>
          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Word Tokens</div>
          <div className="text-[10px] text-slate-400">Morphology &amp; Lexical Concordance</div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center">
          <div className="text-xl sm:text-2xl font-bold text-[#0e7490] dark:text-[#2ca4ab] font-mono">37,623</div>
          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Tafsir Records</div>
          <div className="text-[10px] text-slate-400">Verse Sharh + 207 Surah Intros</div>
        </div>
      </div>

      {/* Verification Sections */}
      <div className="space-y-4 pt-1">
        {/* 1. Uthmani Script & Medina Mushaf */}
        <div className="p-4 rounded-xl bg-slate-50/60 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Check className="w-4 h-4 text-[#2ca4ab] shrink-0" />
            <span>1. Uthmanic Script, 604-Page Pagination &amp; Subdivision Coverage</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
            The Quranic text across all 114 Surahs and 6,236 verses follows the Uthmanic Madani Mushaf standard of the <strong>King Fahd Glorious Quran Printing Complex (KFGQPC)</strong> and <strong>Quran.Foundation / Tanzil</strong> verse boundaries, including 604 Madani Mushaf pages, 30 Juz page boundaries, 7 Manzils, and all 15 Sajdah Tilawat locations. Marginal Ruku (<code className="font-mono text-[11px]">ع</code>) and Hizb/Quarter (<code className="font-mono text-[11px]">۞</code>) ornament badges in the reading UI currently cover a curated subset of Surahs.
          </p>
        </div>

        {/* 2. Fonts & Glyphs Integrity */}
        <div className="p-4 rounded-xl bg-slate-50/60 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Check className="w-4 h-4 text-[#2ca4ab] shrink-0" />
            <span>2. Calligraphic Glyphs &amp; COLRv1 Tajweed Vector Layering</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
            Instead of fallback system Unicode Arabic, each word renders via authentic King Fahd Complex page-specific glyph codes (<code className="font-mono text-[11px]">code_v2</code>) mapped across standard 15-line Madani Mushaf pages (1..604). In tajweed mode, the engine loads Quran Foundation <strong>COLRv1</strong> vector fonts containing multi-layer color palettes for Ghunnah, Ikhfa, Idgham, Qalqalah, Iqlab, and Madd rules.
          </p>
        </div>

        {/* 3. Tafasir Sanitization & Watermark Purge */}
        <div className="p-4 rounded-xl bg-slate-50/60 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Check className="w-4 h-4 text-[#2ca4ab] shrink-0" />
            <span>3. Commentary Integrity &amp; Scraped Artifact Eradication</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
            All six integrated commentaries (Bayan-ul-Quran, Tafhim-ul-Quran, Ma&apos;arif-ul-Quran, Tafsir Ibn Kathir, Taiseer-ul-Quran, and Tafsir as-Sa&apos;di) underwent automated and manual sanitization. All third-party scraper watermarks (e.g., <code className="font-mono text-[11px]">eQuran Library</code>) and concatenated navigational breadcrumbs have been purged from both the database tables and the <strong>SQLite FTS5</strong> search index (0 residual tokens), ensuring pristine scholarly integrity.
          </p>
        </div>

        {/* 4. Morphology & Treebank Sanad */}
        <div className="p-4 rounded-xl bg-slate-50/60 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Check className="w-4 h-4 text-[#2ca4ab] shrink-0" />
            <span>4. Verbatim Leeds Word Morphology vs. Heuristic Treebank &amp; Generated Sarf</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
            Token-level morphological tags, roots, and lemmas across all 77,429 words derive from the <strong>Quranic Arabic Corpus (University of Leeds, Dr. Kais Dukes — GPL-3.0)</strong> alongside 340 chapters of Prof. Hafiz Ahmed Yar&apos;s Urdu grammatical treatise (<em>Lughat, Irab wa Rasm-ul-Quran</em>). For scholarly transparency, syntactic dependency arcs in the visual treebank are labeled as <strong>Automated Heuristic Analysis</strong>, and the 10-form verbal conjugation tables are labeled as <strong>Generated Tri-literal Templates (قیاسی گردان)</strong>.
          </p>
        </div>

        {/* 5. Offline Integrity & Privacy */}
        <div className="p-4 rounded-xl bg-slate-50/60 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Check className="w-4 h-4 text-[#2ca4ab] shrink-0" />
            <span>5. Local-First Corpus &amp; Optional On-Demand Asset Caching</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
            All corpus data resides locally in a pre-indexed 437 MB SQLite database (<code className="font-mono text-[11px]">data/quran_study.db</code>) utilizing FTS5 full-text search (<code className="font-mono text-[11px]">unicode61 remove_diacritics 2</code>) with zero cloud telemetry or query tracking. When online, uncached QCF V2/V4 page fonts and Alafasy MP3 audio files can be fetched on-demand from CDN and stored locally for subsequent offline study.
          </p>
        </div>
      </div>
    </div>
  );
};
