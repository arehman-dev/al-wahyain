import React from 'react';
import {
  BookOpen,
  Sparkles,
  Globe,
  Library,
  Volume2,
  ShieldCheck,
  ExternalLink
} from 'lucide-react';
import { SidebarTab } from '../Header';

interface ReferenceItem {
  title: string;
  org: string;
  desc: string;
  url: string;
  badge: string;
}

interface ReferenceCategory {
  category: string;
  icon: React.ReactNode;
  items: ReferenceItem[];
}

const REFERENCE_CATEGORIES: ReferenceCategory[] = [
  {
    category: '1. Quranic Script, Fonts & Core APIs',
    icon: <BookOpen className="w-4 h-4 text-[#2ca4ab]" />,
    items: [
      {
        title: 'King Fahd Glorious Quran Printing Complex (KFGQPC)',
        org: 'King Fahd Complex, Madinah Munawwarah',
        desc: 'Authoritative primary standard for official Medina Mushaf typography (QCF V2), Uthmanic script orthography, and the 604-page Madani pagination schema.',
        url: 'https://qurancomplex.gov.sa',
        badge: 'Official Medina Standard'
      },
      {
        title: 'Quran Foundation & Quran.com API (v4)',
        org: 'Quran.Foundation Open Islamic Infrastructure',
        desc: 'Token-level glyph coordinates (code_v2), page-line layout index, and COLRv1 Tajweed V4 vector color font assets (cached locally on-demand).',
        url: 'https://api-docs.quran.foundation',
        badge: 'Open Islamic API'
      },
      {
        title: 'Tanzil Quran Navigator Project',
        org: 'Tanzil.net (Global Quran Verification Initiative)',
        desc: 'Global benchmark for precise ayah boundaries, ruku divisions, sajdah indicators, and character/diacritic concordance.',
        url: 'https://tanzil.net',
        badge: 'Verified Text Standard'
      }
    ]
  },
  {
    category: '2. Morphology, Grammar & Lexical Concordance',
    icon: <Sparkles className="w-4 h-4 text-[#2ca4ab]" />,
    items: [
      {
        title: 'The Quranic Arabic Corpus — University of Leeds',
        org: 'Dr. Kais Dukes, Language Research Group, University of Leeds',
        desc: 'Grammatical part-of-speech annotation, root-lemma mappings, and morphological stem features across 77,429 word tokens (licensed under GPL-3.0).',
        url: 'https://corpus.quran.com',
        badge: 'Academic Corpus (GPL-3.0)'
      },
      {
        title: 'Lughat, Irab wa Rasm-ul-Quran — Prof. Hafiz Ahmed Yar',
        org: 'Tanzeem Digital Library / Quran Academy Lahore',
        desc: 'Exhaustive 340-chapter Urdu grammatical treatise on Quranic syntax, syntactic declension, and orthographic analysis.',
        url: 'https://hafizahmedyar.tanzeemdigitallibrary.com',
        badge: 'Grammar Treatise'
      },
      {
        title: 'Quranic Universal Library (QUL by Tarteel)',
        org: 'Tarteel AI & Open Quranic Data Initiative',
        desc: 'Modern open repository for Quranic vocabulary, morphological datasets, and computational linguistic resources.',
        url: 'https://qul.tarteel.ai',
        badge: 'Open Data Resource'
      }
    ]
  },
  {
    category: '3. Local Scholarly Editions (Personal Study) & Interlinear Glosses',
    icon: <Globe className="w-4 h-4 text-[#2ca4ab]" />,
    items: [
      {
        title: 'Asan Tarjuma-e-Quran (UR & EN) — Mufti Muhammad Taqi Usmani',
        org: "Darul Uloom Karachi / Maktaba Ma'arif-ul-Quran (taqi_usmani, taqi_usmani_en)",
        desc: 'Contemporary, precise idiomatic Urdu and English translations by Justice (Retd.) Mufti Muhammad Taqi Usmani.',
        url: 'https://quran.com',
        badge: 'Local Scholarly Editions (Personal Study)'
      },
      {
        title: "Tafhim-ul-Quran Translation — Sayyid Abul A'la Maududi",
        org: 'Idara Tarjuman-ul-Quran Lahore / ReadMaududi (maududi)',
        desc: 'Fluid contemporary Urdu translation capturing structural discourse, idiomatic eloquence, and core Quranic themes.',
        url: 'https://www.readmaududi.com',
        badge: 'Local Scholarly Editions (Personal Study)'
      },
      {
        title: 'Bayan-ul-Quran Translation — Dr. Israr Ahmad',
        org: 'Markazi Anjuman Khuddam-ul-Quran Lahore (israr_ahmad)',
        desc: 'Thematic Urdu translation structured upon linguistic coherence (Nazm-ul-Quran) and contextual harmony.',
        url: 'https://quranacademy.com',
        badge: 'Local Scholarly Editions (Personal Study)'
      },
      {
        title: 'Classical Subcontinent Urdu Translations — Junagarhi, Shaikh-ul-Hind & Jalandhari',
        org: 'Maulana Muhammad Junagarhi (junagarhi), Shaikh-ul-Hind Mahmud Hasan (mahmud_hasan), Fateh Muhammad Jalandhari (jalandhari)',
        desc: 'Three foundational Urdu translations across South Asia sourced via KFGQPC and Tanzil Quran Navigator.',
        url: 'https://tanzil.net',
        badge: '3 Classical Urdu Editions'
      },
      {
        title: 'Saheeh International & Prof. M.A.S. Abdel Haleem (Oxford)',
        org: 'Abul-Qasim Publishing House (sahih_intl) & Oxford University Press (abdel_haleem)',
        desc: 'Two internationally recognized English translations maintaining rigorous semantic and academic clarity.',
        url: 'https://quran.com',
        badge: 'Local Scholarly Editions (Personal Study)'
      },
      {
        title: 'Interlinear Word-by-Word Glosses — Hafiz Nazar Ahmad (UR) & Quran.Foundation (EN)',
        org: 'Hafiz Nazar Ahmad Lafzi Tarjuma (ur) & Quran.com / QUL English WBW Gloss (en)',
        desc: 'Token-aligned Urdu and English word-by-word lexical glosses across all 77,429 Quranic words.',
        url: 'https://qul.tarteel.ai',
        badge: 'WBW Lexical Glosses'
      }
    ]
  },
  {
    category: '4. Classical & Contemporary Commentaries (Tafasir)',
    icon: <Library className="w-4 h-4 text-[#2ca4ab]" />,
    items: [
      {
        title: 'Bayan-ul-Quran — Dr. Israr Ahmad',
        org: 'Markazi Anjuman Khuddam-ul-Quran Lahore / Quran Academy',
        desc: 'Insightful Urdu commentary rooted in structural cohesion (Nazm-ul-Quran), bridging classical scholarship with modern intellectual thought.',
        url: 'https://quranacademy.com',
        badge: '37,623 Ingested Records'
      },
      {
        title: "Tafhim-ul-Quran — Sayyid Abul A'la Maududi",
        org: 'Idara Tarjuman-ul-Quran / ReadMaududi',
        desc: 'Monumental 6-volume contemporary commentary covering socio-theological, historical, and legislative discourse. 100% sanitized text.',
        url: 'https://www.readmaududi.com',
        badge: 'Sanitized Clean Text'
      },
      {
        title: "Ma'arif-ul-Quran — Mufti Muhammad Shafi Usmani",
        org: "Idarat-ul-Ma'arif Karachi",
        desc: 'Exhaustive classical commentary distilling Hanafi jurisprudence, spiritual insights, and authentic traditions. 100% sanitized text.',
        url: 'https://www.equranlibrary.com',
        badge: 'Sanitized Clean Text'
      },
      {
        title: 'Tafsir Ibn Kathir (Urdu) — Hafiz Imad-ud-Din Ibn Kathir',
        org: 'Tafsir al-Quran al-Azim (Tr. Maulana Muhammad Junagarhi)',
        desc: "The preeminent classical Tafsir bil-Ma'thur grounded in Quranic cross-references, authentic Hadith, and early companion traditions.",
        url: 'https://www.equranlibrary.com',
        badge: 'Classical Heritage'
      },
      {
        title: "Tafsir as-Sa'di (Tayseer al-Karim al-Rahman) — Shaikh Abdur Rahman as-Sa'di",
        org: 'Darussalam Riyadh & QUL Tarteel',
        desc: 'Accessible, concise commentary highlighting core spiritual objectives, theology, and ethical guidance.',
        url: 'https://qul.tarteel.ai/resources/tafsir/309',
        badge: 'Theological Precision'
      },
      {
        title: 'Taiseer-ul-Quran — Maulana Abdul Rahman Kilani',
        org: 'Maktaba-as-Salam Lahore / Mohaddis Library',
        desc: 'Rigorous modern Urdu commentary balancing linguistic morphology with authentic Sunnah evidence. 100% sanitized text.',
        url: 'https://www.equranlibrary.com',
        badge: 'Sanitized Clean Text'
      }
    ]
  },
  {
    category: '5. Audio CDN & Scholarly Research Platforms',
    icon: <Volume2 className="w-4 h-4 text-[#2ca4ab]" />,
    items: [
      {
        title: 'EveryAyah & Quran.com Audio CDN',
        org: 'EveryAyah.com & Quran Foundation',
        desc: 'Verse-by-verse audio recitations (fetched on-demand and cached locally) and millisecond-level word timing segments for Shaikh Mishary Rashid Alafasy.',
        url: 'https://everyayah.com',
        badge: 'On-Demand Cached MP3'
      },
      {
        title: 'Ayat — Electronic Mosshaf Project (KSU)',
        org: 'King Saud University Electronic Mosshaf Project',
        desc: 'Academic repository for recitation, classical Arabic commentaries, and cross-comparative studies.',
        url: 'https://quran.ksu.edu.sa',
        badge: 'Academic Research'
      },
      {
        title: 'Al-Maktabah Al-Shamilah & Tafsir Center',
        org: 'Al-Maktabah Al-Shamilah & Tafsir Center for Quranic Studies',
        desc: 'Global digital repository for classical Islamic literature, tafsir methodologies, and Quranic sciences.',
        url: 'https://shamela.ws',
        badge: 'Scholarly Database'
      }
    ]
  }
];

const ABOUT_PILLARS: { icon: React.ReactNode; title: string; body: React.ReactNode }[] = [
  {
    icon: <BookOpen className="w-4 h-4" />,
    title: '1. Authentic Madani Typography (QCF V2 & V4 COLRv1)',
    body: (
      <>
        Pixel-accurate rendering of the 604-page Medina Mushaf using King Fahd Complex font glyphs (<code className="font-mono text-[11px]">code_v2</code>) and Quran Foundation&apos;s COLRv1 vector color layers for tajweed visualization (loaded locally or cached on-demand from CDN).
      </>
    )
  },
  {
    icon: <Globe className="w-4 h-4" />,
    title: '2. Interlinear Word-by-Word & Comparative Translations',
    body: 'Sub-word lexical glosses in Urdu and English beneath every token, coupled with synchronized dual-pane comparative viewing across nine local scholarly editions for personal study.'
  },
  {
    icon: <Sparkles className="w-4 h-4" />,
    title: "3. Lexical Concordance & Urdu I'rab Indexing",
    body: "Comprehensive lemma, root, and grammatical indexing across 77,429 tokens with instant cross-corpus root concordance and Prof. Hafiz Ahmed Yar's Urdu I'rab analysis."
  },
  {
    icon: <Library className="w-4 h-4" />,
    title: '4. Comparative Scholarly Tafasir Engine',
    body: 'Parallel multi-pane and focused study across 37,623 commentary records (6 Mufassireen × 6,236 Ayahs + 207 Surah Introductions) with clean, sanitized textual provenance.'
  }
];

export interface SidebarAboutSourcesTabProps {
  mode: 'about' | 'references';
  onSelectTab: (tab: SidebarTab) => void;
}

/**
 * Combined About & Data Sources / Scholarly Citations tab renderer.
 */
export const SidebarAboutSourcesTab: React.FC<SidebarAboutSourcesTabProps> = ({
  mode,
  onSelectTab
}) => {
  if (mode === 'about') {
    return (
      <div className="space-y-6 animate-fadeIn">
        {/* Header Banner */}
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800 space-y-2 pr-10">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full border border-[#2ca4ab]/40 bg-[#2ca4ab]/10 text-[#0e7490] dark:text-[#2ca4ab] text-[11px] font-bold font-mono">
              v1.2.5 • Academic &amp; Computational Quran Station
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Al-Wahyain — High-Performance Quranic Study, Lexical Concordance &amp; Comparative Tafsir Station
          </h1>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
            Al-Wahyain is a local-first, high-performance research workstation engineered for rigorous Quranic scholarship. It unifies official Medina Mushaf typography, word-by-word lexical concordance, Prof. Hafiz Ahmed Yar&apos;s Urdu I&apos;rab analysis, and comparative study across six classical and contemporary commentaries—backed by local SQLite storage with zero external telemetry, plus optional on-demand CDN caching for QCF V2/V4 fonts and Alafasy MP3 recitations when online.
          </p>
        </div>

        {/* 4 Core Pillars */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
            Core Engineering &amp; Scholarly Pillars
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {ABOUT_PILLARS.map((pillar) => (
              <div key={pillar.title} className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/60 dark:border-slate-800/60 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#2ca4ab]/10 text-[#0e7490] dark:text-[#2ca4ab] flex items-center justify-center shrink-0 mt-0.5">
                  {pillar.icon}
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">{pillar.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{pillar.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Fast Action Row */}
        <div className="p-4 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#2ca4ab]" />
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Inspect the complete verification audit, font glyph mappings, and scholarly sanad.
            </span>
          </div>
          <button
            onClick={() => onSelectTab('verification')}
            className="px-3 py-1.5 rounded-lg border border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10 hover:bg-[#2ca4ab]/20 font-bold transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>Inspect Text Verification</span>
            <ShieldCheck className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Minimal Keyboard Hint */}
        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-800/60 font-mono">
          <span>Quick Omnibar: <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">Ctrl+K</kbd> • Lexical Concordance &amp; Heatmap: <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">Ctrl+Shift+F</kbd> • Shortcuts: <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">?</kbd></span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800 pr-10">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Library className="w-5 h-5 text-[#2ca4ab]" />
          <span>Data Sources &amp; Scholarly Citations</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Direct references, licensing, and authoritative provenance for all Quranic text, fonts, translations, and commentaries:
        </p>
      </div>

      {/* Compact Academic Directory */}
      <div className="space-y-5">
        {REFERENCE_CATEGORIES.map((group, gIdx) => (
          <div key={gIdx} className="space-y-2.5">
            <h2 className="text-xs font-bold text-[#0e7490] dark:text-[#2ca4ab] flex items-center gap-2 pb-1 border-b border-slate-200/80 dark:border-slate-800">
              {group.icon}
              <span>{group.category}</span>
            </h2>

            <div className="space-y-2">
              {group.items.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/60 dark:border-slate-800/60 hover:border-[#2ca4ab]/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white">{item.title}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-sans">
                        {item.org}
                      </span>
                      {item.badge && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-100/70 dark:bg-cyan-950/70 text-[#0e7490] dark:text-[#2ca4ab] font-mono">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                  </div>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg border border-[#2ca4ab]/40 bg-[#2ca4ab]/10 text-[#0e7490] dark:text-[#2ca4ab] hover:bg-[#2ca4ab]/20 text-[11px] font-bold transition-colors shrink-0 font-mono"
                  >
                    <span>Source Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
