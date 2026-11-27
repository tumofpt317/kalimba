import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from 'react';
import {
  Keyboard,
  Volume2,
  VolumeX,
  FilePlus2,
} from 'lucide-react';
import {
  BUILTIN_SONGS,
  KEYCODE_TO_TINE_INDEX,
  NotationFormat,
  SongPreset,
} from './constants/kalimbaData';
import { audioEngine } from './audio/AudioEngine';
import { parseKalimbaTab } from './utils/TabParser';
import { KalimbaBoard, TineMetric } from './components/KalimbaBoard';
import { FallingNotesCanvas, HitBurst } from './components/FallingNotesCanvas';
import { PracticeControls, PracticeMode } from './components/PracticeControls';
import { ImportModal } from './components/ImportModal';

const STORAGE_KEY = 'kalimba_studio_custom_songs_v1';

function loadCustomSongs(): SongPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.rawTab === 'string'
    );
  } catch {
    return [];
  }
}

export const App: React.FC = () => {
  // Instrument display & audio preferences
  const [notationFormat, setNotationFormat] = useState<NotationFormat>('number');
  const [showShortcuts, setShowShortcuts] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Song library & active song
  const [customSongs, setCustomSongs] = useState<SongPreset[]>(() => loadCustomSongs());
  const allSongs = useMemo(() => [...BUILTIN_SONGS, ...customSongs], [customSongs]);

  const [activeSongId, setActiveSongId] = useState<string | null>(BUILTIN_SONGS[0].id);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [dismissedWarningSongId, setDismissedWarningSongId] = useState<string | null>(null);

  const activeSong = useMemo(
    () => allSongs.find((s) => s.id === activeSongId) || null,
    [allSongs, activeSongId]
  );

  const parsedSong = useMemo(
    () => (activeSong ? parseKalimbaTab(activeSong.rawTab) : null),
    [activeSong]
  );

  // Practice playback states
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('wait');
  const [speed, setSpeed] = useState<number>(1);
  const [autoPlayGuide, setAutoPlayGuide] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const [currentBeat, setCurrentBeat] = useState<number>(-0.6);
  const [waitingEventIndex, setWaitingEventIndex] = useState<number | null>(0);
  const [isWaitingForInput, setIsWaitingForInput] = useState<boolean>(false);
  const [satisfiedTines, setSatisfiedTines] = useState<Set<number>>(new Set());

  // Board visuals & geometry
  const [tineMetrics, setTineMetrics] = useState<TineMetric[]>([]);
  const [pluckCounters, setPluckCounters] = useState<Record<number, number>>({});
  const [hitBursts, setHitBursts] = useState<HitBurst[]>([]);

  // Mutable refs for ultra-low-latency loop & input handling
  const currentBeatRef = useRef<number>(-0.6);
  const nextEventIdxRef = useRef<number>(0);
  const isWaitingRef = useRef<boolean>(false);
  const satisfiedSetRef = useRef<Set<number>>(new Set());
  const lastAutoPlayedIdxRef = useRef<number>(-1);
  const countdownTimerIdsRef = useRef<number[]>([]);
  const burstSeqRef = useRef<number>(1);

  // Persist custom songs to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customSongs));
    } catch {
      // Ignore storage quota errors
    }
  }, [customSongs]);

  const clearCountdownTimers = useCallback(() => {
    countdownTimerIdsRef.current.forEach((id) => window.clearTimeout(id));
    countdownTimerIdsRef.current = [];
    setCountdownValue(null);
  }, []);

  const resetTimelineToBeat = useCallback(
    (targetBeat: number) => {
      currentBeatRef.current = targetBeat;
      setCurrentBeat(targetBeat);
      isWaitingRef.current = false;
      setIsWaitingForInput(false);
      satisfiedSetRef.current = new Set();
      setSatisfiedTines(new Set());

      if (!parsedSong || parsedSong.events.length === 0) {
        nextEventIdxRef.current = 0;
        lastAutoPlayedIdxRef.current = -1;
        setWaitingEventIndex(null);
        return;
      }

      const nextIdx = parsedSong.events.findIndex((e) => e.beat >= targetBeat - 0.01);
      const resolvedIdx = nextIdx === -1 ? parsedSong.events.length : nextIdx;
      nextEventIdxRef.current = resolvedIdx;
      lastAutoPlayedIdxRef.current = resolvedIdx - 1;
      setWaitingEventIndex(practiceMode === 'wait' ? resolvedIdx : null);
    },
    [parsedSong, practiceMode]
  );

  // Reset timeline whenever active song changes
  useEffect(() => {
    clearCountdownTimers();
    setIsPlaying(false);
    resetTimelineToBeat(-0.6);
  }, [activeSongId, clearCountdownTimers, resetTimelineToBeat]);

  // Keep waitingEventIndex synced when toggling between Wait and Rhythm mode
  useEffect(() => {
    if (!parsedSong) return;
    if (practiceMode === 'wait') {
      const idx = parsedSong.events.findIndex(
        (e) => e.beat >= currentBeatRef.current - 0.02
      );
      const resolved = idx === -1 ? parsedSong.events.length : idx;
      nextEventIdxRef.current = resolved;
      satisfiedSetRef.current = new Set();
      setSatisfiedTines(new Set());
      setWaitingEventIndex(resolved);
    } else {
      isWaitingRef.current = false;
      setIsWaitingForInput(false);
      satisfiedSetRef.current = new Set();
      setSatisfiedTines(new Set());
      setWaitingEventIndex(null);
      const prevIdx = parsedSong.events.findIndex(
        (e) => e.beat >= currentBeatRef.current - 0.02
      );
      lastAutoPlayedIdxRef.current =
        prevIdx === -1 ? parsedSong.events.length - 1 : prevIdx - 1;
    }
  }, [practiceMode, parsedSong]);

  const spawnHitBursts = useCallback((indices: number[]) => {
    const now = performance.now();
    setHitBursts((prev) => {
      const fresh = prev.filter((b) => now - b.createdAt < 400);
      const added = indices.map((tineIndex) => ({
        id: burstSeqRef.current++,
        tineIndex,
        createdAt: now,
      }));
      return [...fresh, ...added];
    });
  }, []);

  const triggerVisualTinePluck = useCallback((indices: number[]) => {
    setPluckCounters((prev) => {
      const next = { ...prev };
      for (const idx of indices) {
        next[idx] = (next[idx] || 0) + 1;
      }
      return next;
    });
  }, []);

  /**
   * Core handler when the user plucks a tine via touch, mouse, or keyboard
   */
  const handleUserPluckTine = useCallback(
    (tineIndex: number) => {
      audioEngine.pluckTine(tineIndex, 0.92);
      triggerVisualTinePluck([tineIndex]);

      if (!parsedSong || !activeSong || countdownValue !== null) return;

      // 1. Wait Mode progression check
      if (practiceMode === 'wait' && isPlaying) {
        const targetIdx = nextEventIdxRef.current;
        const targetEvt = parsedSong.events[targetIdx];
        if (!targetEvt) return;

        // Accept input when waiting at the hit line OR slightly anticipating (within 0.30 beats)
        const beatDiff = targetEvt.beat - currentBeatRef.current;
        if (isWaitingRef.current || beatDiff <= 0.3) {
          if (targetEvt.tineIndices.includes(tineIndex)) {
            const updatedSet = new Set(satisfiedSetRef.current);
            updatedSet.add(tineIndex);
            satisfiedSetRef.current = updatedSet;
            setSatisfiedTines(updatedSet);
            spawnHitBursts([tineIndex]);

            // Check if all notes of this event/chord have been plucked
            const allDone = targetEvt.tineIndices.every((reqIdx) =>
              updatedSet.has(reqIdx)
            );
            if (allDone) {
              // Snap beat cleanly if slightly early and advance to next event
              if (currentBeatRef.current < targetEvt.beat) {
                currentBeatRef.current = targetEvt.beat;
                setCurrentBeat(targetEvt.beat);
              }
              const nextIdx = targetIdx + 1;
              nextEventIdxRef.current = nextIdx;
              satisfiedSetRef.current = new Set();
              setSatisfiedTines(new Set());
              isWaitingRef.current = false;
              setIsWaitingForInput(false);
              setWaitingEventIndex(nextIdx);
            }
          }
        }
        return;
      }

      // 2. Rhythm Mode hit-window feedback spark
      if (practiceMode === 'rhythm' && isPlaying) {
        const nearMatch = parsedSong.events.some(
          (evt) =>
            Math.abs(evt.beat - currentBeatRef.current) <= 0.42 &&
            evt.tineIndices.includes(tineIndex)
        );
        if (nearMatch) {
          spawnHitBursts([tineIndex]);
        }
      }
    },
    [
      parsedSong,
      activeSong,
      countdownValue,
      practiceMode,
      isPlaying,
      triggerVisualTinePluck,
      spawnHitBursts,
    ]
  );

  /**
   * Starts 3 - 2 - 1 countdown before launching playback
   */
  const startCountdownAndPlay = useCallback(
    (fromStart = false) => {
      if (!activeSong || !parsedSong || parsedSong.events.length === 0) return;

      clearCountdownTimers();
      setIsPlaying(false);

      const isAtEnd = currentBeatRef.current >= parsedSong.totalBeats - 0.05;
      if (fromStart || isAtEnd) {
        resetTimelineToBeat(-0.4);
      }

      audioEngine.ensureInitialized();
      setCountdownValue(3);
      audioEngine.playCountdownTick(false);

      const t1 = window.setTimeout(() => {
        setCountdownValue(2);
        audioEngine.playCountdownTick(false);
      }, 720);

      const t2 = window.setTimeout(() => {
        setCountdownValue(1);
        audioEngine.playCountdownTick(false);
      }, 1440);

      const t3 = window.setTimeout(() => {
        setCountdownValue(null);
        audioEngine.playCountdownTick(true);
        setIsPlaying(true);
      }, 2160);

      countdownTimerIdsRef.current = [t1, t2, t3];
    },
    [activeSong, parsedSong, clearCountdownTimers, resetTimelineToBeat]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying || countdownValue !== null) {
      clearCountdownTimers();
      setIsPlaying(false);
      isWaitingRef.current = false;
      setIsWaitingForInput(false);
    } else {
      startCountdownAndPlay(false);
    }
  }, [isPlaying, countdownValue, clearCountdownTimers, startCountdownAndPlay]);

  const handleRestart = useCallback(() => {
    startCountdownAndPlay(true);
  }, [startCountdownAndPlay]);

  // Main Guided Practice Animation Loop
  useEffect(() => {
    if (!isPlaying || !activeSong || !parsedSong || countdownValue !== null) {
      return;
    }

    let rafId: number;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.065, (now - lastTime) / 1000);
      lastTime = now;

      const beatsPerSec = (activeSong.bpm * speed) / 60;

      if (practiceMode === 'wait') {
        const targetIdx = nextEventIdxRef.current;
        const targetEvt = parsedSong.events[targetIdx];

        if (targetEvt) {
          const proposedBeat = currentBeatRef.current + dt * beatsPerSec;
          if (proposedBeat >= targetEvt.beat) {
            currentBeatRef.current = targetEvt.beat;
            setCurrentBeat(targetEvt.beat);
            if (!isWaitingRef.current) {
              isWaitingRef.current = true;
              setIsWaitingForInput(true);
              setWaitingEventIndex(targetIdx);
            }
          } else {
            currentBeatRef.current = proposedBeat;
            setCurrentBeat(proposedBeat);
          }
        } else {
          // All events satisfied: glide gently past the final beat and finish
          const proposedBeat = currentBeatRef.current + dt * beatsPerSec;
          currentBeatRef.current = proposedBeat;
          setCurrentBeat(proposedBeat);

          if (proposedBeat >= parsedSong.totalBeats + 0.6) {
            setIsPlaying(false);
            resetTimelineToBeat(-0.6);
            return;
          }
        }
      } else {
        // Rhythm Mode: advance continuously
        const proposedBeat = currentBeatRef.current + dt * beatsPerSec;
        currentBeatRef.current = proposedBeat;
        setCurrentBeat(proposedBeat);

        // Optional Auto-Play Guide Audio
        if (autoPlayGuide) {
          let scanIdx = lastAutoPlayedIdxRef.current + 1;
          while (
            scanIdx < parsedSong.events.length &&
            parsedSong.events[scanIdx].beat <= proposedBeat
          ) {
            const evt = parsedSong.events[scanIdx];
            if (proposedBeat - evt.beat <= 0.25) {
              audioEngine.pluckChord(evt.tineIndices, 0.8);
              triggerVisualTinePluck(evt.tineIndices);
              spawnHitBursts(evt.tineIndices);
            }
            lastAutoPlayedIdxRef.current = scanIdx;
            scanIdx++;
          }
        } else {
          // Keep index pointer caught up in case user toggles Auto-Play mid-song
          while (
            lastAutoPlayedIdxRef.current + 1 < parsedSong.events.length &&
            parsedSong.events[lastAutoPlayedIdxRef.current + 1].beat <= proposedBeat
          ) {
            lastAutoPlayedIdxRef.current += 1;
          }
        }

        if (proposedBeat >= parsedSong.totalBeats + 0.8) {
          setIsPlaying(false);
          resetTimelineToBeat(-0.6);
          return;
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    activeSong,
    parsedSong,
    countdownValue,
    speed,
    practiceMode,
    autoPlayGuide,
    resetTimelineToBeat,
    triggerVisualTinePluck,
    spawnHitBursts,
  ]);

  // Computer Keyboard Support (17 keys split across left & right hands + Space for Play/Pause)
  useEffect(() => {
    const downKeys = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      if (isDrawerOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.code === 'Space' && activeSong) {
        e.preventDefault();
        if (!e.repeat) {
          handleTogglePlay();
        }
        return;
      }

      const tineIdx = KEYCODE_TO_TINE_INDEX[e.code];
      if (tineIdx !== undefined) {
        e.preventDefault();
        if (e.repeat || downKeys.has(e.code)) return;
        downKeys.add(e.code);
        handleUserPluckTine(tineIdx);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      downKeys.delete(e.code);
    };

    const onWindowBlur = () => {
      downKeys.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [isDrawerOpen, activeSong, handleUserPluckTine, handleTogglePlay]);

  // Compute highlighted tines on KalimbaBoard for Guided Practice
  const highlightedTines = useMemo(() => {
    const set = new Set<number>();
    if (!parsedSong || !activeSong || !isPlaying || countdownValue !== null) {
      return set;
    }

    if (practiceMode === 'wait') {
      const targetEvt =
        waitingEventIndex !== null ? parsedSong.events[waitingEventIndex] : undefined;
      if (targetEvt && (isWaitingForInput || targetEvt.beat - currentBeat <= 0.45)) {
        targetEvt.tineIndices.forEach((idx) => set.add(idx));
      }
      return set;
    }

    // Rhythm mode: softly highlight tines for events crossing hit zone
    for (const evt of parsedSong.events) {
      const diff = evt.beat - currentBeat;
      if (diff >= -0.12 && diff <= 0.36) {
        evt.tineIndices.forEach((idx) => set.add(idx));
      }
    }
    return set;
  }, [
    parsedSong,
    activeSong,
    isPlaying,
    countdownValue,
    practiceMode,
    waitingEventIndex,
    isWaitingForInput,
    currentBeat,
  ]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    audioEngine.setMuted(next);
  };

  const handleSaveNewSong = (newSong: SongPreset) => {
    setCustomSongs((prev) => [newSong, ...prev]);
    setActiveSongId(newSong.id);
    setDismissedWarningSongId(null);
  };

  const handleDeleteSong = (songId: string) => {
    setCustomSongs((prev) => prev.filter((s) => s.id !== songId));
    if (activeSongId === songId) {
      setActiveSongId(BUILTIN_SONGS[0]?.id || null);
    }
  };

  const handleSeekProgress = (ratio: number) => {
    if (!parsedSong) return;
    const targetBeat = ratio * parsedSong.totalBeats;
    resetTimelineToBeat(targetBeat);
  };

  const progressRatio = useMemo(() => {
    if (!parsedSong || parsedSong.totalBeats <= 0) return 0;
    return Math.max(0, Math.min(1, currentBeat / parsedSong.totalBeats));
  }, [parsedSong, currentBeat]);

  const visibleWarnings =
    parsedSong &&
    activeSong &&
    dismissedWarningSongId !== activeSong.id &&
    parsedSong.warnings.length > 0
      ? parsedSong.warnings
      : [];

  return (
    <div className="relative h-dvh w-screen overflow-hidden flex flex-col bg-[#0d0b0a] text-stone-100">
      {/* Subtle Ambient Warm Wood Backlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(75% 55% at 50% 85%, rgba(180, 102, 42, 0.14) 0%, rgba(13, 11, 10, 0) 100%)',
        }}
      />

      {/* Minimalist Top Bar */}
      <header className="relative z-20 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3.5 pb-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-2.5 w-2.5 rounded-full bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.8)]" />
          <h1 className="text-sm sm:text-base font-semibold tracking-tight text-stone-100">
            Kalimba <span className="text-amber-400 font-normal">17</span>
          </h1>
          <span className="hidden sm:inline-block text-[11px] text-stone-500 font-medium px-2 py-0.5 rounded-full border border-stone-800/80">
            C Major
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Note Label Switcher: C4/D4 vs 1/2° */}
          <div className="flex items-center p-0.5 rounded-full bg-stone-900/90 border border-stone-800/90 text-xs">
            <button
              type="button"
              onClick={() => setNotationFormat('number')}
              className={`px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                notationFormat === 'number'
                  ? 'bg-stone-800 text-amber-300'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              1 • 2°
            </button>
            <button
              type="button"
              onClick={() => setNotationFormat('letter')}
              className={`px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                notationFormat === 'letter'
                  ? 'bg-stone-800 text-amber-300'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              C4 • D4
            </button>
          </div>

          {/* Toggle Keyboard Shortcuts on Tines */}
          <button
            type="button"
            onClick={() => setShowShortcuts((v) => !v)}
            title="Bật/tắt hiển thị phím tắt bàn phím trên 17 thanh đàn"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              showShortcuts
                ? 'bg-stone-800/90 border-stone-700 text-stone-100'
                : 'bg-stone-900/80 border-stone-800/80 text-stone-400 hover:text-stone-200'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5 text-amber-400/90" />
            <span className="hidden sm:inline">Phím tắt</span>
          </button>

          {/* Quick Import Tab Trigger */}
          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 transition-colors cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Import Tab</span>
          </button>

          {/* Mute Toggle */}
          <button
            type="button"
            onClick={handleToggleMute}
            title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="p-2 rounded-full bg-stone-900/80 hover:bg-stone-800 border border-stone-800/80 text-stone-300 transition-colors cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-stone-300" />
            )}
          </button>
        </div>
      </header>

      {/* Main Centered Stage: Practice Controls + Falling Notes Guide + 17-Key Kalimba */}
      <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-2 sm:px-6 pb-3 sm:pb-5 flex flex-col justify-between min-h-0 gap-2.5">
        {/* Compact Practice Controls */}
        <PracticeControls
          activeSong={activeSong}
          isPlaying={isPlaying}
          isCountingDown={countdownValue !== null}
          practiceMode={practiceMode}
          speed={speed}
          autoPlayGuide={autoPlayGuide}
          progress={progressRatio}
          warnings={visibleWarnings}
          onDismissWarnings={() =>
            activeSong && setDismissedWarningSongId(activeSong.id)
          }
          onTogglePlay={handleTogglePlay}
          onRestart={handleRestart}
          onChangeMode={setPracticeMode}
          onChangeSpeed={setSpeed}
          onToggleAutoPlayGuide={() => setAutoPlayGuide((v) => !v)}
          onSeekProgress={handleSeekProgress}
          onOpenSongDrawer={() => setIsDrawerOpen(true)}
          onExitSong={() => {
            clearCountdownTimers();
            setIsPlaying(false);
            setActiveSongId(null);
          }}
        />

        {/* Unified Instrument & Falling Notes Column (zero gap so notes drop straight onto tines) */}
        <div className="flex-1 min-h-0 flex flex-col justify-end">
          <FallingNotesCanvas
            events={parsedSong?.events || []}
            currentBeat={currentBeat}
            isPlaying={isPlaying}
            isWaitingForInput={isWaitingForInput}
            waitingEventIndex={practiceMode === 'wait' ? waitingEventIndex : null}
            satisfiedTines={satisfiedTines}
            countdownValue={countdownValue}
            notationFormat={notationFormat}
            showShortcuts={showShortcuts}
            tineMetrics={tineMetrics}
            hitBursts={hitBursts}
            hasActiveSong={Boolean(activeSong && parsedSong && parsedSong.events.length > 0)}
            songTitle={activeSong?.title}
          />

          <KalimbaBoard
            notationFormat={notationFormat}
            showShortcuts={showShortcuts}
            pluckCounters={pluckCounters}
            highlightedTines={highlightedTines}
            satisfiedTines={satisfiedTines}
            onPluckTine={handleUserPluckTine}
            onMetricsChange={setTineMetrics}
          />
        </div>
      </main>

      {/* Song Library & Tab Import Drawer */}
      <ImportModal
        isOpen={isDrawerOpen}
        songs={allSongs}
        activeSongId={activeSongId}
        onClose={() => setIsDrawerOpen(false)}
        onSelectSong={(song) => {
          setActiveSongId(song.id);
          setDismissedWarningSongId(null);
        }}
        onSaveNewSong={handleSaveNewSong}
        onDeleteSong={handleDeleteSong}
      />
    </div>
  );
};

export default App;
