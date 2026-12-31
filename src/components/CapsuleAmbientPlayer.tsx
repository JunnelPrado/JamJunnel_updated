import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Music,
  Pause,
  Play,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CapsuleMusicMood } from '../types';
import { CAPSULE_MUSIC_MOODS, getMoodMeta, getMoodViralSearchQuery } from '../utils/capsuleAudio';

export interface ViralTrack {
  title: string;
  artist: string;
  region?: string;
  previewUrl?: string;
  artworkUrl?: string;
  trackViewUrl?: string;
}

interface CapsuleAmbientPlayerProps {
  activeMood: CapsuleMusicMood;
  activeTrack: ViralTrack | null;
  isPlaying: boolean;
  volume: number;
  onSelectMood: (mood: CapsuleMusicMood) => void;
  onSelectTrack: (track: ViralTrack) => void;
  onTogglePlay: () => void;
  onVolumeChange: (vol: number) => void;
}

const REGIONS = [
  { id: 'All Asia', label: 'All Asia' },
  { id: 'Philippines', label: 'Philippines' },
  { id: 'Korea', label: 'Korea' },
  { id: 'Japan', label: 'Japan' },
] as const;

export function CapsuleAmbientPlayer({
  activeMood,
  activeTrack,
  isPlaying,
  volume,
  onSelectMood,
  onSelectTrack,
  onTogglePlay,
  onVolumeChange,
}: CapsuleAmbientPlayerProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sourceMode, setSourceMode] = useState<'charts' | 'mood'>('charts');
  const [region, setRegion] = useState<string>('Philippines');
  const [tracks, setTracks] = useState<ViralTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadTracks = async (mode: 'charts' | 'mood', targetRegion: string, targetMood: CapsuleMusicMood) => {
    setLoading(true);
    setLoadError(null);
    try {
      const url =
        mode === 'charts'
          ? `/api/music/charts?region=${encodeURIComponent(targetRegion)}`
          : `/api/music/search?q=${encodeURIComponent(getMoodViralSearchQuery(targetMood))}&country=PH`;
      const resp = await fetch(url);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Could not load music right now.');
      const list = Array.isArray(data?.tracks)
        ? (data.tracks as ViralTrack[]).filter((t) => Boolean(t.previewUrl && t.title))
        : [];
      setTracks(list.slice(0, 6));
      if (list.length === 0) {
        setLoadError('No playable track previews returned right now. Try another mood or region.');
      }
    } catch (err: any) {
      setTracks([]);
      setLoadError(err?.message || 'Unable to reach live viral music charts right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!drawerOpen) return;
    const queryMood = sourceMode === 'mood' ? activeMood : 'none';
    void loadTracks(sourceMode, region, queryMood);
  }, [drawerOpen, sourceMode, region, sourceMode === 'mood' ? activeMood : 'none']);

  const activeMoodMeta = getMoodMeta(activeMood);
  const hasSelection = Boolean(activeTrack) || activeMood !== 'none';
  const statusLabel = activeTrack
    ? `${activeTrack.title} · ${activeTrack.artist}`
    : activeMood !== 'none'
      ? `${activeMoodMeta.label} · ${activeMoodMeta.description}`
      : 'Choose an ambient mood or latest viral track while reading';

  return (
    <section
      aria-label="Capsule background ambient music selector"
      className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-[#111827]"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              isPlaying
                ? 'border-[#1E40AF]/30 bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA]/30 dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
            }`}
          >
            {activeTrack?.artworkUrl ? (
              <img
                src={activeTrack.artworkUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full rounded-lg object-cover"
              />
            ) : (
              <Music className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
              Ambient Music
              {isPlaying && (
                <span className="ml-2 text-[11px] font-normal text-[#1E40AF] dark:text-[#60A5FA]">
                  Playing
                </span>
              )}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{statusLabel}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasSelection && (
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause background music' : 'Play background music'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => onVolumeChange(volume > 0 ? 0 : 0.55)}
              aria-label={volume > 0 ? 'Mute music' : 'Unmute music'}
              className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {volume === 0 ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Ambient music volume"
              className="h-1 w-16 cursor-pointer accent-[#1E40AF] sm:w-20"
            />
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Radio className="h-3.5 w-3.5 text-[#1E40AF] dark:text-[#60A5FA]" />
            <span>Viral Latest</span>
            {drawerOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Mood Preset Selector Chips */}
      <div
        role="radiogroup"
        aria-label="Select ambient music mood"
        className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800/80"
      >
        {CAPSULE_MUSIC_MOODS.map((mood) => {
          const selected = !activeTrack && activeMood === mood.id;
          return (
            <button
              key={mood.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onSelectMood(mood.id)}
              title={mood.description}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selected
                  ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                  : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {mood.label}
            </button>
          );
        })}
      </div>

      {/* Expandable Viral Latest Music Drawer */}
      {drawerOpen && (
        <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800/90">
              <button
                type="button"
                onClick={() => setSourceMode('charts')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  sourceMode === 'charts'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#111827] dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                Live Top Charts
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('mood')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  sourceMode === 'mood'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#111827] dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                Match “{activeMood === 'none' ? 'Acoustic' : activeMoodMeta.label}”
              </button>
            </div>

            {sourceMode === 'charts' && (
              <select
                aria-label="Viral chart region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 py-1 text-[11px] font-medium text-slate-700 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {loading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Loading latest viral previews…</span>
            </div>
          ) : loadError ? (
            <p className="py-2 text-xs text-slate-500 dark:text-slate-400">{loadError}</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {tracks.map((track) => {
                const isSelectedTrack =
                  activeTrack?.previewUrl === track.previewUrl && activeTrack?.title === track.title;
                return (
                  <div
                    key={`${track.title}-${track.artist}`}
                    className={`flex items-center justify-between gap-2 rounded-lg border p-2 transition-colors ${
                      isSelectedTrack
                        ? 'border-[#1E40AF]/40 bg-[#1E40AF]/[0.06] dark:border-[#60A5FA]/40 dark:bg-[#60A5FA]/10'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 dark:border-slate-700/80 dark:bg-slate-900/50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTrack(track)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md bg-slate-200 dark:bg-slate-800">
                        {track.artworkUrl ? (
                          <img
                            src={track.artworkUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Music className="m-2.5 h-4 w-4 text-slate-400" />
                        )}
                        {isSelectedTrack && isPlaying && (
                          <span className="absolute inset-0 flex items-center justify-center bg-slate-950/45 text-white">
                            <Pause className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                          {track.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {track.artist}
                        </p>
                      </div>
                    </button>

                    {track.trackViewUrl && (
                      <a
                        href={track.trackViewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${track.title} on Apple Music`}
                        className="shrink-0 rounded-md p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
