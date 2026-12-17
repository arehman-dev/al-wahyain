import React from 'react';
import { Code2, Cpu, Terminal, FolderGit2 } from 'lucide-react';

/**
 * Technical documentation tab describing dual-database storage, optional CDN asset caching, pipelines, and extension steps.
 */
export const SidebarDocsTab: React.FC = () => {
  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800 pr-10">
        <span className="px-2.5 py-0.5 rounded-full border border-[#2ca4ab]/40 bg-[#2ca4ab]/10 text-[#0e7490] dark:text-[#2ca4ab] text-[11px] font-bold font-mono">
          System Architecture • Local-First SQLite • Data Pipelines
        </span>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-2 flex items-center gap-2">
          <Code2 className="w-5 h-5 text-[#2ca4ab]" />
          <span>Technical Architecture &amp; Expansion Guide</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Internal architecture overview, dual-database model, optional on-demand asset caching, and extension procedures:
        </p>
      </div>

      {/* 1. Dual-Database Model */}
      <div className="p-4 rounded-xl bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/80 dark:border-slate-800 space-y-2.5 text-xs">
        <h2 className="font-bold text-sm text-[#0e7490] dark:text-[#2ca4ab] flex items-center gap-2">
          <Cpu className="w-4 h-4" />
          <span>1. Dual-Database Architecture &amp; On-Demand CDN Caching</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white font-mono">data/quran_study.db (437 MB — Read-Only Corpus)</div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
              Contains 114 Surahs, 6,236 Ayahs, 77,429 word tokens, 9 translations, and 6 full commentaries (37,623 records including 207 Surah introductions) with SQLite FTS5 index. Memory-mapped (<code className="font-mono text-[10px]">mmap_size = 256MB</code>) for sub-millisecond query execution.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white font-mono">data/user_study.db (Writable User State)</div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
              Stores bookmarks, personal study notes, and commentary highlights in an isolated SQLite database attached at server launch via <code className="font-mono text-[10px]">ATTACH DATABASE</code>. User data remains untouched across app upgrades.
            </p>
          </div>
        </div>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px] pt-1">
          <strong>Optional On-Demand CDN Caching:</strong> While all text, morphology, translation, and tafsir data is served locally from SQLite, the local Express server supports optional on-demand fetching and disk caching when online for QCF V2/V4 page fonts (<code className="font-mono text-[10px]">verses.quran.com</code> into <code className="font-mono text-[10px]">public/fonts/</code>) and Alafasy MP3 recitations (<code className="font-mono text-[10px]">everyayah.com</code> into <code className="font-mono text-[10px]">data/audio/alafasy</code>).
        </p>
      </div>

      {/* 2. Pipeline Scripts Reference */}
      <div className="p-4 rounded-xl bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
        <h2 className="font-bold text-sm text-[#0e7490] dark:text-[#2ca4ab] flex items-center gap-2">
          <Terminal className="w-4 h-4" />
          <span>2. Data Ingestion &amp; Maintenance Pipelines (scripts/)</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]" dir="ltr">
          <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
            <strong className="text-[#2ca4ab] font-mono">scripts/seed_all_114_surahs.mjs</strong>
            <div className="text-slate-500 dark:text-slate-400">114 Surahs, 6,236 Ayahs, 77,429 words, lines &amp; QCF codes.</div>
          </div>
          <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
            <strong className="text-[#2ca4ab] font-mono">scripts/setup_fts5.mjs</strong>
            <div className="text-slate-500 dark:text-slate-400">Builds FTS5 virtual tables with unicode61 diacritic-insensitive search.</div>
          </div>
          <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
            <strong className="text-[#2ca4ab] font-mono">scripts/sanitize_tafasir_watermarks.mjs</strong>
            <div className="text-slate-500 dark:text-slate-400">Purges 3rd-party scraped artifacts and breadcrumbs across all tafasir.</div>
          </div>
          <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
            <strong className="text-[#2ca4ab] font-mono">scripts/seed_lexical_search.mjs</strong>
            <div className="text-slate-500 dark:text-slate-400">Generates 14,771-token lexical dictionary &amp; search syntax.</div>
          </div>
        </div>
      </div>

      {/* 3. System Expansion */}
      <div className="p-4 rounded-xl bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
        <h2 className="font-bold text-sm text-[#0e7490] dark:text-[#2ca4ab] flex items-center gap-2">
          <FolderGit2 className="w-4 h-4" />
          <span>3. System Expansion Procedures</span>
        </h2>
        <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-5 font-sans">
          <li>
            <strong>Adding a 7th+ Commentary:</strong> Insert records into the <code className="font-mono text-[10px]">tafasir</code> table with matching <code className="font-mono text-[10px]">surah_id</code> and <code className="font-mono text-[10px]">ayah_from/to</code> ranges, execute <code className="font-mono text-[10px]">node scripts/setup_fts5.mjs</code>, and register the slug in <code className="font-mono text-[10px]">DEFAULT_TAFSIR_ORDER</code> in <code className="font-mono text-[10px]">src/types/quran.ts</code>.
          </li>
          <li>
            <strong>Adding a New Translation:</strong> Insert 6,236 rows into <code className="font-mono text-[10px]">translations</code> with a unique <code className="font-mono text-[10px]">author_id</code>, rebuild FTS index via <code className="font-mono text-[10px]">setup_fts5.mjs</code>, and expose the author in <code className="font-mono text-[10px]">SubHeaderToolbar.tsx</code> and <code className="font-mono text-[10px]">src/components/sidebar/SidebarSettingsTab.tsx</code>.
          </li>
        </ul>
      </div>
    </div>
  );
};
