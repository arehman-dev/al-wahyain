import React from 'react';
import { Volume2, Download, RefreshCw } from 'lucide-react';

interface AudioCacheStatus {
  cachedCount: number;
  cachedBytes: number;
}

/**
 * Offline recitation cache status and Surah pre-caching controls for Alafasy audio.
 */
export const SidebarAudioOfflineTab: React.FC = () => {
  const [audioCacheStatus, setAudioCacheStatus] = React.useState<AudioCacheStatus | null>(null);
  const [cachingSurahLoading, setCachingSurahLoading] = React.useState(false);

  const refreshAudioCache = React.useCallback(async () => {
    try {
      const res = await fetch('/api/audio/status');
      if (res.ok) {
        const data = await res.json();
        setAudioCacheStatus(data);
      }
    } catch {
      // Ignore transient local server status errors
    }
  }, []);

  React.useEffect(() => {
    refreshAudioCache();
  }, [refreshAudioCache]);

  const handlePrecacheSurah = async (surahId: number) => {
    setCachingSurahLoading(true);
    try {
      await fetch('/api/audio/cache-surah', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ surah_id: surahId })
      });
      setTimeout(refreshAudioCache, 2000);
    } catch (e) {
      console.error(e);
    } finally {
      setCachingSurahLoading(false);
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/50 dark:bg-slate-800/20 border border-slate-200/80 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-[#2ca4ab]" />
          <span>3. Offline Recitation Storage (Alafasy Audio)</span>
        </h2>
        <span className="text-[11px] font-bold text-[#0e7490] dark:text-[#2ca4ab] font-mono">
          {audioCacheStatus?.cachedCount ?? '...'} / 6,236 Verses Cached
        </span>
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        Recitation MP3s are fetched on-demand from <code className="font-mono text-[11px]">everyayah.com</code> when online and automatically cached to local disk (<code className="font-mono text-[11px]">data/audio/alafasy</code>) for subsequent offline playback without network requests.
      </p>

      <div className="flex items-center justify-between gap-3 pt-1 text-xs">
        <div className="text-slate-500 dark:text-slate-400 text-[11px] font-mono">
          Disk Usage: {audioCacheStatus ? (audioCacheStatus.cachedBytes / (1024 * 1024)).toFixed(2) : '0'} MB
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handlePrecacheSurah(1)}
            disabled={cachingSurahLoading}
            className="px-3 py-1.5 rounded-lg border border-[#2ca4ab] text-[#0e7490] dark:text-[#2ca4ab] bg-[#2ca4ab]/10 hover:bg-[#2ca4ab]/20 font-bold transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{cachingSurahLoading ? 'Caching...' : 'Pre-cache Surah Al-Fatihah'}</span>
          </button>
          <button
            onClick={refreshAudioCache}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#2ca4ab] transition-colors cursor-pointer"
            title="Refresh Cache Status"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
