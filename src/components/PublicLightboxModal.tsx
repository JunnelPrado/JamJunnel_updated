import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  Heart,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Sparkles,
  Trash2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Album, Memory } from '../types';
import { formatShortDate, resolveAssetKey } from '../utils/archive';
import { HD_VIDEO_FILTER_CLASS, isHdMemory, sanitizeCropFilename } from '../utils/studio';
import { loadMediaBlob, loadThumbnail } from '../lib/mediaVault';
import {
  loadPublicThumbnail,
  loadPublicVideoUrl,
  loadUserPrivateThumbnail,
  loadUserPrivateVideoUrl,
} from '../lib/firebase';
import { MemoryMedia } from './MemoryMedia';
import { SoundtrackPlayer } from './SoundtrackPlayer';
import {
  REACTION_OPTIONS,
  type MemoryReactionEntry,
  type ReactionKind,
} from '../lib/reactions';

interface PublicLightboxModalProps {
  memory: Memory | null;
  albums: Album[];
  privateVaultUid?: string | null;
  isPrivateOwned?: boolean;
  hideLocation?: boolean;
  isSlideshowPlaying?: boolean;
  slideshowIntervalSec?: number;
  slideshowLabel?: string | null;
  onToggleSlideshow?: () => void;
  onChangeSlideshowInterval?: (sec: number) => void;
  onAssignAlbum?: (memoryId: string, albumId: string | null) => void;
  onToggleFavorite?: (memory: Memory) => void;
  reactionEntry?: MemoryReactionEntry;
  onToggleHeart?: (memoryId: string) => void;
  onToggleReaction?: (memoryId: string, kind: ReactionKind) => void;
  onDeleteMemory?: (memoryId: string) => void;
  onEditInStudio?: (memory: Memory) => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  orderedMemories?: Memory[];
  onSelectMemory?: (memoryId: string) => void;
}

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function getNativeFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement || doc.webkitFullscreenElement || null;
}

function exitNativeFullscreen() {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  if (!getNativeFullscreenElement()) return;
  try {
    const result = doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {});
    }
  } catch {
    // Ignore fullscreen exit errors in restricted iframes/browsers
  }
}

export function PublicLightboxModal({
  memory,
  albums,
  privateVaultUid = null,
  isPrivateOwned = false,
  hideLocation = false,
  isSlideshowPlaying = false,
  slideshowIntervalSec = 5,
  slideshowLabel = null,
  onToggleSlideshow,
  onChangeSlideshowInterval,
  onAssignAlbum,
  onToggleFavorite,
  reactionEntry,
  onToggleHeart,
  onToggleReaction,
  onDeleteMemory,
  onEditInStudio,
  onClose,
  onPrev,
  onNext,
  orderedMemories = [],
  onSelectMemory,
}: PublicLightboxModalProps) {
  const [showFaces, setShowFaces] = useState(true);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [hdImageUrl, setHdImageUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [kenBurns, setKenBurns] = useState(true);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const enteredNativeRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const currentIdx = memory ? orderedMemories.findIndex((m) => m.id === memory.id) : -1;

  useEffect(() => {
    setZoomed(false);
    setCopiedCaption(false);
  }, [memory?.id]);

  const openFullscreen = useCallback(() => {
    setIsFullscreen(true);
    if (typeof document === 'undefined') return;
    const root = document.documentElement as FullscreenElement;
    if (getNativeFullscreenElement()) {
      enteredNativeRef.current = true;
      return;
    }
    try {
      const request = root.requestFullscreen?.() ?? root.webkitRequestFullscreen?.();
      if (request && typeof request.then === 'function') {
        request
          .then(() => {
            enteredNativeRef.current = true;
          })
          .catch(() => {
            enteredNativeRef.current = false;
          });
      }
    } catch {
      enteredNativeRef.current = false;
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    if (enteredNativeRef.current || getNativeFullscreenElement()) {
      enteredNativeRef.current = false;
      exitNativeFullscreen();
    }
  }, []);

  const handleClose = useCallback(() => {
    exitFullscreen();
    onClose();
  }, [exitFullscreen, onClose]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const activeEl = getNativeFullscreenElement();
      if (activeEl) {
        enteredNativeRef.current = true;
      } else if (enteredNativeRef.current) {
        enteredNativeRef.current = false;
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (!memory) {
      setIsFullscreen(false);
      if (enteredNativeRef.current || getNativeFullscreenElement()) {
        enteredNativeRef.current = false;
        exitNativeFullscreen();
      }
    }
  }, [memory]);

  useEffect(() => {
    return () => {
      if (enteredNativeRef.current || getNativeFullscreenElement()) {
        enteredNativeRef.current = false;
        exitNativeFullscreen();
      }
    };
  }, []);

  useEffect(() => {
    const onKeyCapture = (e: KeyboardEvent) => {
      if (!memory) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (isFullscreen) {
          exitFullscreen();
        } else {
          handleClose();
        }
      } else if (e.key === 'ArrowLeft' && onPrev) {
        e.preventDefault();
        e.stopPropagation();
        onPrev();
      } else if (e.key === 'ArrowRight' && onNext) {
        e.preventDefault();
        e.stopPropagation();
        onNext();
      } else if (e.key === ' ' && onToggleSlideshow && memory.mediaType !== 'video') {
        e.preventDefault();
        e.stopPropagation();
        onToggleSlideshow();
      } else if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        if (isFullscreen) exitFullscreen();
        else openFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyCapture, true);
    return () => window.removeEventListener('keydown', onKeyCapture, true);
  }, [memory, isFullscreen, exitFullscreen, openFullscreen, handleClose, onPrev, onNext, onToggleSlideshow]);

  // Auto-advance slideshow for photos (videos advance via onEnded)
  useEffect(() => {
    if (!memory || !isSlideshowPlaying || !onNext || memory.mediaType === 'video') {
      return;
    }
    const ms = Math.max(2, Math.min(30, slideshowIntervalSec)) * 1000;
    const timer = window.setTimeout(() => {
      onNext();
    }, ms);
    return () => window.clearTimeout(timer);
  }, [memory, isSlideshowPlaying, slideshowIntervalSec, onNext]);

  useEffect(() => {
    let active = true;
    let revokeUrl: string | null = null;
    setVideoUrl(null);
    setHdImageUrl(null);
    setVideoLoading(false);

    if (!memory || memory.isMotionReel) {
      return;
    }

    const resolveMedia = async () => {
      if (memory.mediaType === 'video') {
        setVideoLoading(true);
        try {
          const localBlob = await loadMediaBlob(memory.id);
          if (!active) return;
          if (localBlob && localBlob.type.startsWith('video/')) {
            const url = URL.createObjectURL(localBlob);
            revokeUrl = url;
            setVideoUrl(url);
            return;
          }
          if (memory.hasCloudVideoChunks && (memory.cloudVideoChunkCount || 0) > 0) {
            const cloudUrl =
              isPrivateOwned && privateVaultUid
                ? await loadUserPrivateVideoUrl(
                    privateVaultUid,
                    memory.id,
                    memory.cloudVideoChunkCount || 0,
                    memory.mimeType
                  )
                : await loadPublicVideoUrl(
                    memory.id,
                    memory.cloudVideoChunkCount || 0,
                    memory.mimeType
                  );
            if (active && cloudUrl) {
              setVideoUrl(cloudUrl);
            }
          }
        } finally {
          if (active) setVideoLoading(false);
        }
        return;
      }

      // Photo: seamlessly upgrade to full-resolution HD blob when saved locally or in cloud chunks
      const localPhotoBlob = await loadMediaBlob(memory.id);
      if (!active) return;
      if (localPhotoBlob && localPhotoBlob.type.startsWith('image/')) {
        const url = URL.createObjectURL(localPhotoBlob);
        revokeUrl = url;
        setHdImageUrl(url);
        return;
      }
      if (memory.hasCloudVideoChunks && (memory.cloudVideoChunkCount || 0) > 0) {
        const cloudUrl =
          isPrivateOwned && privateVaultUid
            ? await loadUserPrivateVideoUrl(
                privateVaultUid,
                memory.id,
                memory.cloudVideoChunkCount || 0,
                memory.mimeType || 'image/jpeg'
              )
            : await loadPublicVideoUrl(
                memory.id,
                memory.cloudVideoChunkCount || 0,
                memory.mimeType || 'image/jpeg'
              );
        if (active && cloudUrl) {
          setHdImageUrl(cloudUrl);
        }
      }
    };

    void resolveMedia();

    return () => {
      active = false;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [memory, isPrivateOwned, privateVaultUid]);

  const handleDownload = useCallback(async () => {
    if (!memory || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    const triggerAnchor = (href: string, filename: string) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };
    try {
      const baseName = sanitizeCropFilename(memory.title);
      if (memory.mediaType === 'video') {
        let targetUrl = videoUrl;
        let revokeAfter = false;
        if (!targetUrl) {
          const localBlob = await loadMediaBlob(memory.id);
          if (localBlob && localBlob.type.startsWith('video/')) {
            targetUrl = URL.createObjectURL(localBlob);
            revokeAfter = true;
          } else if (memory.hasCloudVideoChunks && (memory.cloudVideoChunkCount || 0) > 0) {
            targetUrl =
              isPrivateOwned && privateVaultUid
                ? await loadUserPrivateVideoUrl(
                    privateVaultUid,
                    memory.id,
                    memory.cloudVideoChunkCount || 0,
                    memory.mimeType
                  )
                : await loadPublicVideoUrl(
                    memory.id,
                    memory.cloudVideoChunkCount || 0,
                    memory.mimeType
                  );
          }
        }
        if (!targetUrl) {
          setDownloadError('Full video file is unavailable to download.');
          return;
        }
        const ext = (memory.mimeType || '').includes('webm') ? 'webm' : 'mp4';
        triggerAnchor(targetUrl, `${baseName}.${ext}`);
        if (revokeAfter) {
          window.setTimeout(() => URL.revokeObjectURL(targetUrl as string), 4000);
        }
        return;
      }

      // Photo: prefer full-res HD URL -> direct asset -> local thumb -> cloud thumb
      let imgSrc = hdImageUrl || resolveAssetKey(memory.assetKey, memory.id) || '';
      if (!imgSrc) {
        imgSrc = (await loadThumbnail(memory.id)) || '';
      }
      if (!imgSrc) {
        imgSrc =
          (isPrivateOwned && privateVaultUid
            ? await loadUserPrivateThumbnail(privateVaultUid, memory.id)
            : await loadPublicThumbnail(memory.id)) || '';
      }
      if (!imgSrc) {
        setDownloadError('Photo file is unavailable to download.');
        return;
      }
      const ext =
        imgSrc.includes('image/png') || (memory.mimeType || '').includes('png')
          ? 'png'
          : imgSrc.includes('image/webp') || (memory.mimeType || '').includes('webp')
          ? 'webp'
          : 'jpg';
      if (imgSrc.startsWith('blob:') || imgSrc.startsWith('data:')) {
        triggerAnchor(imgSrc, `${baseName}.${ext}`);
        return;
      }
      try {
        const resp = await fetch(imgSrc);
        if (resp.ok) {
          const blob = await resp.blob();
          const objUrl = URL.createObjectURL(blob);
          triggerAnchor(objUrl, `${baseName}.${ext}`);
          window.setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
          return;
        }
      } catch {
        // Fallback to direct anchor link if cross-origin fetch is blocked
      }
      triggerAnchor(imgSrc, `${baseName}.${ext}`);
    } catch {
      setDownloadError('Could not download this memory.');
    } finally {
      setDownloading(false);
    }
  }, [memory, downloading, videoUrl, hdImageUrl, isPrivateOwned, privateVaultUid]);

  useEffect(() => {
    setDownloadError(null);
    setSwipeOffset(0);
  }, [memory?.id]);

  useEffect(() => {
    if (!memory) return;
    const onShortcut = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        void handleDownload();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [memory, handleDownload]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: Date.now(),
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - swipeStartRef.current.x;
    const dy = e.touches[0].clientY - swipeStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) * 1.2) {
      setSwipeOffset(Math.max(-90, Math.min(90, dx * 0.45)));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current) return;
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    setSwipeOffset(0);
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0 && onNext) onNext();
      else if (dx > 0 && onPrev) onPrev();
      return;
    }
    if (dy > 95 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      handleClose();
    }
  };

  if (!memory) return null;

  const album = memory.albumId ? albums.find((a) => a.id === memory.albumId) : null;
  const isVideo = memory.mediaType === 'video';
  const showSlideshowControls = Boolean(onToggleSlideshow && (onNext || onPrev));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <button
        type="button"
        aria-label="Close memory viewer"
        onClick={handleClose}
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm animate-fade-in"
      />
      <div
        role="dialog"
        aria-label={memory.title}
        className={`relative z-10 grid w-full max-w-5xl max-h-[94vh] sm:max-h-[90vh] grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] ${
          isFullscreen ? '' : 'overflow-hidden animate-modal-in'
        }`}
      >
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={
            isFullscreen
              ? 'fixed inset-0 z-[70] flex flex-col bg-black touch-pan-y'
              : 'relative lg:col-span-8 bg-slate-950 flex flex-col items-center justify-between min-h-[260px] max-h-[58vh] lg:max-h-[90vh] overflow-hidden touch-pan-y'
          }
        >
          {isSlideshowPlaying && !isVideo && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-1 bg-white/15 overflow-hidden">
              <div
                key={`${memory.id}-${slideshowIntervalSec}`}
                className="h-full w-full bg-rose-400 animate-slideshow-progress"
                style={{ ['--slide-duration' as string]: `${slideshowIntervalSec}s` }}
              />
            </div>
          )}

          {isFullscreen && (
            <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/90 px-4 py-3 text-white">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">{memory.title}</span>
                  {orderedMemories.length > 1 && currentIdx >= 0 && (
                    <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10.5px] text-rose-200 tabular-nums">
                      {currentIdx + 1} / {orderedMemories.length}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  {formatShortDate(memory.capturedAt)}
                  {album ? ` · ${album.title}` : ''}
                  {slideshowLabel ? ` · ${slideshowLabel}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!isVideo && (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoomed((z) => !z)}
                      aria-label={zoomed ? 'Reset zoom' : 'Zoom in'}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                    >
                      {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                      <span className="hidden md:inline">{zoomed ? '1×' : 'Zoom'}</span>
                    </button>
                    {isSlideshowPlaying && (
                      <button
                        type="button"
                        onClick={() => setKenBurns((k) => !k)}
                        aria-label={kenBurns ? 'Disable gentle drift' : 'Enable gentle drift'}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          kenBurns
                            ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                            : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">Motion</span>
                      </button>
                    )}
                  </>
                )}
                {showSlideshowControls && onToggleSlideshow && (
                  <>
                    <button
                      type="button"
                      onClick={onToggleSlideshow}
                      aria-label={isSlideshowPlaying ? 'Pause slideshow' : 'Play slideshow'}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                    >
                      {isSlideshowPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                      <span className="hidden sm:inline">{isSlideshowPlaying ? 'Pause' : 'Slideshow'}</span>
                    </button>
                    {onChangeSlideshowInterval && (
                      <select
                        aria-label="Slideshow interval"
                        value={slideshowIntervalSec}
                        onChange={(e) => onChangeSlideshowInterval(Number(e.target.value))}
                        className="rounded-lg border border-white/20 bg-slate-900 px-2 py-1.5 text-xs font-medium text-white"
                      >
                        <option value={3}>3s</option>
                        <option value={5}>5s</option>
                        <option value={8}>8s</option>
                      </select>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  disabled={downloading}
                  aria-label="Download full HD media"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 disabled:opacity-60 transition-colors"
                >
                  {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">Download</span>
                </button>
                <button
                  type="button"
                  onClick={exitFullscreen}
                  aria-label="Exit full screen"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span>Exit full screen</span>
                </button>
              </div>
            </div>
          )}

          <div
            className={
              isFullscreen
                ? 'relative flex flex-1 min-h-0 w-full items-center justify-center p-2 sm:p-4 overflow-hidden'
                : 'relative flex flex-1 min-h-0 w-full items-center justify-center p-3 sm:p-5 overflow-hidden'
            }
          >
          <div
            className={
              isFullscreen
                ? 'relative flex h-full w-full items-center justify-center overflow-hidden'
                : 'relative max-h-full max-w-full w-full overflow-hidden rounded-lg bg-black'
            }
            style={
              isFullscreen
                ? { transform: swipeOffset ? `translateX(${swipeOffset}px)` : undefined }
                : {
                    aspectRatio:
                      memory.width && memory.height
                        ? `${memory.width} / ${memory.height}`
                        : '16 / 9',
                    transform: swipeOffset ? `translateX(${swipeOffset}px)` : undefined,
                  }
            }
          >
            {isVideo && videoUrl ? (
              <video
                src={videoUrl}
                controls
                autoPlay={isSlideshowPlaying}
                playsInline
                onEnded={() => {
                  if (isSlideshowPlaying && onNext) onNext();
                }}
                className={`h-full w-full object-contain bg-black ${
                  isHdMemory(memory) ? HD_VIDEO_FILTER_CLASS : ''
                }`}
              />
            ) : (
              <>
                {!isVideo && hdImageUrl ? (
                  <img
                    key={isSlideshowPlaying && kenBurns ? `kb-${memory.id}` : memory.id}
                    src={hdImageUrl}
                    alt={memory.title}
                    onClick={isFullscreen ? () => setZoomed((z) => !z) : undefined}
                    style={{
                      transform: zoomed ? 'scale(1.7)' : undefined,
                      ['--slide-duration' as string]: `${Math.max(3, slideshowIntervalSec + 1)}s`,
                    }}
                    className={`h-full w-full bg-black transition-transform duration-300 ${
                      isFullscreen ? 'object-contain cursor-zoom-in' : 'object-cover'
                    } ${zoomed ? 'cursor-zoom-out' : ''} ${
                      isFullscreen && isSlideshowPlaying && kenBurns && !zoomed ? 'animate-ken-burns' : ''
                    }`}
                  />
                ) : (
                  <div
                    key={isSlideshowPlaying && kenBurns ? `kb-${memory.id}` : memory.id}
                    onClick={isFullscreen && !isVideo ? () => setZoomed((z) => !z) : undefined}
                    style={{
                      transform: zoomed ? 'scale(1.7)' : undefined,
                      ['--slide-duration' as string]: `${Math.max(3, slideshowIntervalSec + 1)}s`,
                    }}
                    className={`h-full w-full transition-transform duration-300 ${
                      isFullscreen && isSlideshowPlaying && kenBurns && !zoomed && !isVideo
                        ? 'animate-ken-burns'
                        : ''
                    }`}
                  >
                    <MemoryMedia
                      memory={memory}
                      privateVaultUid={isPrivateOwned ? privateVaultUid : null}
                      className={isFullscreen ? 'w-full h-full bg-black' : 'w-full h-full'}
                      showBadge={false}
                      autoCycleReel
                      fit={isFullscreen ? 'contain' : 'cover'}
                    />
                  </div>
                )}
                {!isVideo && !isFullscreen && (
                  <button
                    type="button"
                    onClick={openFullscreen}
                    aria-label="View image in full screen"
                    className="absolute inset-0 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
                  />
                )}
                {isVideo && videoLoading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-950/45 text-white text-xs gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading video…</span>
                  </div>
                )}
              </>
            )}

            {!isFullscreen &&
              !isVideo &&
              showFaces &&
              memory.faces.map((face) => {
                const [ymin, xmin, ymax, xmax] = face.box;
                return (
                  <div
                    key={face.id}
                    style={{
                      top: `${ymin / 10}%`,
                      left: `${xmin / 10}%`,
                      height: `${(ymax - ymin) / 10}%`,
                      width: `${(xmax - xmin) / 10}%`,
                    }}
                    className="pointer-events-none absolute border-2 border-[#60A5FA] rounded-sm"
                  >
                    <span className="absolute -top-6 left-0 rounded bg-[#1E40AF] px-1.5 py-0.5 text-[10px] font-medium text-white whitespace-nowrap">
                      {face.label}
                    </span>
                  </div>
                );
              })}
          </div>

          </div>

          {!isFullscreen && (
            <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
              {showSlideshowControls && onToggleSlideshow && (
                <div className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/75 p-0.5 text-white backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={onToggleSlideshow}
                    aria-label={isSlideshowPlaying ? 'Pause slideshow' : 'Play slideshow'}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium hover:bg-white/15 transition-colors"
                  >
                    {isSlideshowPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                    <span className="hidden sm:inline">{isSlideshowPlaying ? 'Pause' : 'Slideshow'}</span>
                  </button>
                  {onChangeSlideshowInterval && (
                    <select
                      aria-label="Slideshow speed"
                      value={slideshowIntervalSec}
                      onChange={(e) => onChangeSlideshowInterval(Number(e.target.value))}
                      className="rounded bg-transparent px-1 py-0.5 text-[11px] font-medium text-slate-200 focus:outline-none"
                    >
                      <option value={3} className="bg-slate-900">3s</option>
                      <option value={5} className="bg-slate-900">5s</option>
                      <option value={8} className="bg-slate-900">8s</option>
                    </select>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={openFullscreen}
                aria-label="Full screen"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900 transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Full screen</span>
              </button>
            </div>
          )}

          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous memory"
              className={`absolute left-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full text-white backdrop-blur-sm transition-colors ${
                isFullscreen
                  ? 'bg-black/65 border border-white/15 hover:bg-black/85'
                  : 'bg-slate-950/70 hover:bg-slate-900'
              }`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Next memory"
              className={`absolute right-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full text-white backdrop-blur-sm transition-colors ${
                isFullscreen
                  ? 'bg-black/65 border border-white/15 hover:bg-black/85'
                  : 'bg-slate-950/70 hover:bg-slate-900'
              }`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}

          {!isFullscreen && !isVideo && memory.faces.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFaces((v) => !v)}
              className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900"
            >
              {showFaces ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showFaces ? 'Hide faces' : `Show faces (${memory.faces.length})`}
            </button>
          )}

          {isFullscreen && memory.soundtrack && (
            <div className="relative z-20 shrink-0 border-t border-white/10 bg-black/90 px-4 py-2.5">
              <div className="mx-auto max-w-md">
                <SoundtrackPlayer soundtrack={memory.soundtrack} compact darkSurface />
              </div>
            </div>
          )}

          {orderedMemories.length > 1 && onSelectMemory && (
            <div
              aria-label="Memory filmstrip"
              className={`relative z-20 shrink-0 w-full overflow-x-auto no-scrollbar border-t border-white/10 px-3 py-2 ${
                isFullscreen ? 'bg-black/92' : 'bg-slate-950/95'
              }`}
            >
              <div className="mx-auto flex items-center justify-center gap-1.5 min-w-max">
                {orderedMemories.map((item, idx) => {
                  const active = item.id === memory.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectMemory(item.id)}
                      aria-label={`Jump to ${item.title} (${idx + 1} of ${orderedMemories.length})`}
                      className={`relative h-11 w-14 shrink-0 overflow-hidden rounded-md border-2 transition-all ${
                        active
                          ? 'border-rose-400 scale-105 opacity-100 ring-2 ring-rose-400/35'
                          : 'border-transparent opacity-55 hover:opacity-95'
                      }`}
                    >
                      <MemoryMedia
                        memory={item}
                        privateVaultUid={isPrivateOwned ? privateVaultUid : null}
                        className="h-full w-full"
                        showBadge={false}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 flex flex-col max-h-[36vh] lg:max-h-[90vh] overflow-y-auto p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isPrivateOwned ? (
                <span className="inline-flex items-center gap-1 text-[#1E40AF] dark:text-[#60A5FA]">
                  <Lock className="h-3 w-3" />
                  <span>Only in your Gallery · {formatShortDate(memory.capturedAt)}</span>
                </span>
              ) : (
                <>
                  {formatShortDate(memory.capturedAt)}
                  {album ? ` · ${album.title}` : ''}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close modal"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-100 leading-tight">
              {memory.title}
            </h2>
            {!hideLocation && memory.location && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                {memory.location}
              </p>
            )}
          </div>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {memory.caption || 'No story recorded for this memory yet.'}
          </p>

          {!isFullscreen && memory.soundtrack && (
            <div className="pt-1">
              <SoundtrackPlayer soundtrack={memory.soundtrack} compact />
            </div>
          )}

          {memory.tags.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400 mb-2">
                Tags
              </div>
              <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {memory.tags.map((t) => `#${t}`).join(' · ')}
              </div>
            </div>
          )}

          {(memory.cameraLabel || memory.exifSummary || memory.mood) && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs text-slate-500 dark:text-slate-400">
              {memory.mood && <div>Mood · {memory.mood}</div>}
              {memory.cameraLabel && (
                <div className="font-mono text-[11px]">
                  {memory.cameraLabel}
                  {memory.exifSummary ? ` · ${memory.exifSummary}` : ''}
                </div>
              )}
            </div>
          )}

          {isPrivateOwned && onAssignAlbum && albums.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <label
                htmlFor="private-album-select"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400"
              >
                Private Album
              </label>
              <select
                id="private-album-select"
                value={memory.albumId || ''}
                onChange={(e) => onAssignAlbum(memory.id, e.target.value || null)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="">No album</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {downloadError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{downloadError}</p>
          )}

          {!isPrivateOwned && (onToggleReaction || onToggleHeart) && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400">
                Your Reaction
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {REACTION_OPTIONS.map((opt) => {
                  const active =
                    opt.kind === 'heart'
                      ? Boolean(reactionEntry?.hearted || reactionEntry?.reactions.includes('heart'))
                      : Boolean(reactionEntry?.reactions.includes(opt.kind));
                  return (
                    <button
                      key={opt.kind}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (opt.kind === 'heart' && onToggleHeart) {
                          onToggleHeart(memory.id);
                        } else if (onToggleReaction) {
                          onToggleReaction(memory.id, opt.kind);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span aria-hidden="true">{opt.emoji}</span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400">
                Saved privately in this browser.
              </p>
            </div>
          )}

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={downloading}
                aria-label={isVideo ? 'Download full HD video' : 'Download full HD photo'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                <span>{isVideo ? 'Download Video' : 'Download HD'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const shareText = [memory.title, memory.caption].filter(Boolean).join(' — ');
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(shareText).then(() => {
                      setCopiedCaption(true);
                      window.setTimeout(() => setCopiedCaption(false), 1800);
                    }).catch(() => {});
                  }
                }}
                aria-label="Copy title and caption"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {copiedCaption ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCaption ? 'Copied' : 'Copy Story'}</span>
              </button>
              {isPrivateOwned && onToggleFavorite && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(memory)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Heart className={`h-3.5 w-3.5 ${memory.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                  <span>{memory.isFavorite ? 'Favorited' : 'Favorite'}</span>
                </button>
              )}
              {isPrivateOwned && onEditInStudio && !isVideo && (
                <button
                  type="button"
                  onClick={() => {
                    onEditInStudio(memory);
                    handleClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E40AF]/30 bg-[#1E40AF]/10 px-3 py-1.5 text-xs font-medium text-[#1E40AF] hover:bg-[#1E40AF]/15 dark:border-[#60A5FA]/30 dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Edit in Studio</span>
                </button>
              )}
            </div>
            {isPrivateOwned && onDeleteMemory && (
              <button
                type="button"
                onClick={() => {
                  onDeleteMemory(memory.id);
                  handleClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
          <p className="hidden lg:block text-[10.5px] text-slate-400 dark:text-slate-500 pt-1">
            ← → Navigate · Space Play/Pause · F Fullscreen · D Download · Esc Close
          </p>
        </div>
      </div>
    </div>
  );
}
