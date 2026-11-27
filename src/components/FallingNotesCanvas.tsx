import React, { useEffect, useRef, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { KALIMBA_TINES, NotationFormat } from '../constants/kalimbaData';
import { NoteEvent, SongPhrase } from '../utils/TabParser';
import { TineMetric } from './KalimbaBoard';

export interface HitBurst {
  id: number;
  tineIndex: number;
  createdAt: number;
}

interface FallingNotesCanvasProps {
  events: NoteEvent[];
  phrases: SongPhrase[];
  currentBeat: number;
  isPlaying: boolean;
  isWaitingForInput: boolean;
  waitingEventIndex: number | null;
  satisfiedTines: Set<number>;
  countdownValue: number | null;
  notationFormat: NotationFormat;
  showShortcuts: boolean;
  tineMetrics: TineMetric[];
  hitBursts: HitBurst[];
  hasActiveSong: boolean;
  onJumpToPhrase: (phraseIndex: number) => void;
}

const VISIBLE_BEATS_AHEAD = 3.8;

function formatEventLabel(evt: NoteEvent, notationFormat: NotationFormat): string {
  const labels = evt.tineIndices.map((idx) => {
    const t = KALIMBA_TINES[idx];
    return notationFormat === 'letter' ? t.letter : t.numberLabel;
  });
  return labels.length > 1 ? `(${labels.join(' ')})` : labels[0] || '';
}

export const FallingNotesCanvas: React.FC<FallingNotesCanvasProps> = ({
  events,
  phrases,
  currentBeat,
  isWaitingForInput,
  waitingEventIndex,
  satisfiedTines,
  countdownValue,
  notationFormat,
  showShortcuts,
  tineMetrics,
  hitBursts,
  hasActiveSong,
  onJumpToPhrase,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Determine the single active event index and active phrase ("câu hát hiện tại")
  const activeEventIndex = useMemo(() => {
    if (!hasActiveSong || events.length === 0) return -1;
    if (waitingEventIndex !== null) {
      return Math.min(waitingEventIndex, events.length - 1);
    }
    const idx = events.findIndex((e) => e.beat >= currentBeat - 0.12);
    return idx === -1 ? events.length - 1 : idx;
  }, [hasActiveSong, events, waitingEventIndex, currentBeat]);

  const activePhrase = useMemo(() => {
    if (!hasActiveSong || phrases.length === 0 || activeEventIndex < 0) return null;
    const evt = events[activeEventIndex];
    if (!evt) return phrases[0];
    return phrases[evt.phraseIndex] || phrases[0];
  }, [hasActiveSong, phrases, events, activeEventIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    let animFrameId: number;

    const render = () => {
      const rect = wrapper.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const width = rect.width;
      const height = rect.height;

      if (
        canvas.width !== Math.floor(width * dpr) ||
        canvas.height !== Math.floor(height * dpr)
      ) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Reserve top 58px for the Phrase / Lyric Strip so falling notes stay uncluttered
      const topSafeInset = hasActiveSong && phrases.length > 0 ? 58 : 14;
      const hitLineY = height - 8;
      const usableHeight = Math.max(90, hitLineY - topSafeInset);
      const pixelsPerBeat = usableHeight / VISIBLE_BEATS_AHEAD;

      // 1. Draw 17 vertical lane guides aligned to exact tine centers
      if (tineMetrics.length === 17) {
        tineMetrics.forEach((metric) => {
          const isCenter = metric.index === 8;
          ctx.beginPath();
          ctx.moveTo(metric.centerX, topSafeInset);
          ctx.lineTo(metric.centerX, hitLineY);
          ctx.strokeStyle = isCenter
            ? 'rgba(251, 191, 36, 0.13)'
            : KALIMBA_TINES[metric.index].isMarkedTine
            ? 'rgba(231, 229, 228, 0.055)'
            : 'rgba(231, 229, 228, 0.025)';
          ctx.lineWidth = isCenter ? 1.5 : 1;
          ctx.stroke();
        });
      }

      // 2. Horizon / Hit Target Line right above Kalimba bridge
      const lineGrad = ctx.createLinearGradient(0, hitLineY, width, hitLineY);
      lineGrad.addColorStop(0, 'rgba(245, 158, 11, 0.05)');
      lineGrad.addColorStop(
        0.5,
        isWaitingForInput ? 'rgba(251, 191, 36, 0.7)' : 'rgba(245, 158, 11, 0.3)'
      );
      lineGrad.addColorStop(1, 'rgba(245, 158, 11, 0.05)');
      ctx.beginPath();
      ctx.moveTo(0, hitLineY);
      ctx.lineTo(width, hitLineY);
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = isWaitingForInput ? 2.5 : 1.5;
      ctx.stroke();

      if (hasActiveSong && tineMetrics.length === 17 && events.length > 0) {
        // Clip falling area gently below the Phrase Strip
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, topSafeInset - 6, width, height - topSafeInset + 6);
        ctx.clip();

        // 2.5 Draw subtle horizontal Phrase Divider lines ("Câu 2", "Câu 3"...) between sentences
        if (phrases.length > 1) {
          for (let p = 1; p < phrases.length; p++) {
            const phrase = phrases[p];
            const dividerBeat = phrase.startBeat - 0.55;
            const beatDelta = dividerBeat - currentBeat;
            if (beatDelta < -0.2 || beatDelta > VISIBLE_BEATS_AHEAD + 0.3) continue;

            const divY = hitLineY - beatDelta * pixelsPerBeat;
            ctx.save();
            ctx.setLineDash([4, 6]);
            ctx.beginPath();
            ctx.moveTo(24, divY);
            ctx.lineTo(width - 24, divY);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = 'rgba(251, 191, 36, 0.45)';
            ctx.font = '500 10px Inter, system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(`Câu ${p + 1}`, 28, divY - 4);
            ctx.restore();
          }
        }

        // 2.8 Draw chronological Melody Sequence Thread connecting consecutive notes in the same phrase
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
        for (let i = 0; i < events.length - 1; i++) {
          const curr = events[i];
          const next = events[i + 1];
          // Break thread cleanly at sentence boundaries!
          if (curr.phraseIndex !== next.phraseIndex) continue;
          if (waitingEventIndex !== null && i < waitingEventIndex) continue;

          const d1 = curr.beat - currentBeat;
          const d2 = next.beat - currentBeat;
          if (d2 < -0.2 || d1 > VISIBLE_BEATS_AHEAD + 0.4) continue;

          const y1 = hitLineY - d1 * pixelsPerBeat - 12;
          const y2 = hitLineY - d2 * pixelsPerBeat - 12;

          // Connect mean X center of curr event to mean X center of next event
          const x1 =
            curr.tineIndices.reduce((s, idx) => s + (tineMetrics[idx]?.centerX || 0), 0) /
            curr.tineIndices.length;
          const x2 =
            next.tineIndices.reduce((s, idx) => s + (tineMetrics[idx]?.centerX || 0), 0) /
            next.tineIndices.length;

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
        ctx.restore();

        // 3. Draw Falling Note Pills
        for (let i = 0; i < events.length; i++) {
          const evt = events[i];
          const beatDelta = evt.beat - currentBeat;

          if (beatDelta < -0.45 || beatDelta > VISIBLE_BEATS_AHEAD + 0.45) continue;
          if (waitingEventIndex !== null && i < waitingEventIndex && beatDelta <= 0.02) {
            continue;
          }

          const noteBottomY = hitLineY - beatDelta * pixelsPerBeat;
          const pillHeight = Math.max(
            24,
            Math.min(evt.durationBeats * pixelsPerBeat * 0.55, 36)
          );
          const noteTopY = noteBottomY - pillHeight;

          const alpha =
            beatDelta < 0
              ? Math.max(0, 1 + beatDelta / 0.4)
              : Math.min(1, (VISIBLE_BEATS_AHEAD + 0.35 - beatDelta) * 1.6);

          if (alpha <= 0.02) continue;

          const isImmediateNext = i === activeEventIndex;

          // Horizontal chord connector beam
          if (evt.tineIndices.length > 1) {
            const firstMetric = tineMetrics[evt.tineIndices[0]];
            const lastMetric =
              tineMetrics[evt.tineIndices[evt.tineIndices.length - 1]];
            if (firstMetric && lastMetric) {
              const beamY = noteBottomY - pillHeight / 2;
              ctx.save();
              ctx.globalAlpha = alpha * 0.85;
              ctx.beginPath();
              ctx.moveTo(firstMetric.centerX, beamY);
              ctx.lineTo(lastMetric.centerX, beamY);
              ctx.strokeStyle = isImmediateNext
                ? '#fde047'
                : 'rgba(251, 191, 36, 0.45)';
              ctx.lineWidth = 2.5;
              ctx.stroke();
              ctx.restore();
            }
          }

          for (const tineIdx of evt.tineIndices) {
            const metric = tineMetrics[tineIdx];
            const tine = KALIMBA_TINES[tineIdx];
            if (!metric || !tine) continue;

            const isTineSatisfied =
              waitingEventIndex === i && satisfiedTines.has(tineIdx);

            const pillWidth = Math.min(32, Math.max(20, metric.width * 0.82));
            const pillX = metric.centerX - pillWidth / 2;
            const radius = Math.min(9, pillWidth / 2);

            ctx.save();
            ctx.globalAlpha = isImmediateNext ? alpha : alpha * 0.78;

            if (isImmediateNext && !isTineSatisfied) {
              ctx.shadowColor = 'rgba(251, 191, 36, 0.8)';
              ctx.shadowBlur = 16;
            } else if (isTineSatisfied) {
              ctx.shadowColor = 'rgba(52, 211, 153, 0.65)';
              ctx.shadowBlur = 12;
            }

            const grad = ctx.createLinearGradient(pillX, noteTopY, pillX, noteBottomY);
            if (isTineSatisfied) {
              grad.addColorStop(0, '#34d399');
              grad.addColorStop(1, '#10b981');
            } else if (isImmediateNext) {
              grad.addColorStop(0, '#fef08a');
              grad.addColorStop(1, '#f59e0b');
            } else {
              grad.addColorStop(0, 'rgba(231, 195, 138, 0.85)');
              grad.addColorStop(1, 'rgba(180, 120, 52, 0.92)');
            }

            ctx.beginPath();
            ctx.roundRect(pillX, noteTopY, pillWidth, pillHeight, radius);
            ctx.fillStyle = grad;
            ctx.fill();

            ctx.lineWidth = isImmediateNext ? 1.5 : 1;
            ctx.strokeStyle = isImmediateNext
              ? 'rgba(255, 255, 255, 0.92)'
              : 'rgba(255, 255, 255, 0.22)';
            ctx.stroke();

            ctx.shadowBlur = 0;

            const label =
              notationFormat === 'letter' ? tine.letter : tine.numberLabel;
            ctx.fillStyle = '#1c1917';
            ctx.font = `${isImmediateNext ? 700 : 600} 11px Inter, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, metric.centerX, noteBottomY - 11);

            if (showShortcuts && pillHeight >= 34) {
              ctx.fillStyle = 'rgba(28, 25, 23, 0.72)';
              ctx.font = '600 9px "JetBrains Mono", monospace';
              ctx.fillText(tine.keyLabel, metric.centerX, noteBottomY - 23);
            }

            ctx.restore();
          }
        }

        ctx.restore();
      }

      // 4. Draw Hit Bursts at the Bridge Line
      const now = performance.now();
      for (const burst of hitBursts) {
        const elapsed = now - burst.createdAt;
        if (elapsed > 380) continue;
        const metric = tineMetrics[burst.tineIndex];
        if (!metric) continue;

        const progress = elapsed / 380;
        const radius = 8 + progress * 24;
        const alpha = (1 - progress) * 0.75;

        ctx.save();
        ctx.beginPath();
        ctx.arc(metric.centerX, hitLineY, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(253, 224, 71, ${alpha})`;
        ctx.lineWidth = 2.2 * (1 - progress);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    };

    render();
    const tick = () => {
      render();
      animFrameId = requestAnimationFrame(tick);
    };
    animFrameId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(animFrameId);
  }, [
    events,
    phrases,
    currentBeat,
    activeEventIndex,
    isWaitingForInput,
    waitingEventIndex,
    satisfiedTines,
    notationFormat,
    showShortcuts,
    tineMetrics,
    hitBursts,
    hasActiveSong,
  ]);

  return (
    <div
      ref={wrapperRef}
      className="relative w-full flex-1 min-h-[185px] sm:min-h-[225px] md:min-h-[260px] overflow-hidden rounded-t-3xl"
      style={{
        background:
          'linear-gradient(180deg, rgba(20, 18, 16, 0.42) 0%, rgba(28, 23, 19, 0.82) 100%)',
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Current Sentence / Phrase Strip ("Mỗi dòng là 1 câu hát") */}
      {hasActiveSong && activePhrase && (
        <div className="absolute top-0 inset-x-0 z-10 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 bg-stone-950/65 backdrop-blur-md border-b border-stone-800/60">
          {/* Previous Phrase Button */}
          <button
            type="button"
            disabled={activePhrase.index <= 0}
            onClick={() => onJumpToPhrase(activePhrase.index - 1)}
            title="Câu hát trước"
            className="p-1 rounded-full text-stone-400 hover:text-stone-100 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Center: Lyric Sentence + Left-to-Right Note Order of Current Line */}
          <div className="flex-1 min-w-0 flex flex-col items-center text-center">
            {activePhrase.lyric && (
              <div className="w-full truncate text-xs sm:text-[13px] font-medium text-stone-200 leading-snug">
                {activePhrase.eventIndices.some(
                  (idx) => events[idx]?.lyricWord !== undefined
                )
                  ? activePhrase.eventIndices.map((evtIdx, i) => {
                      const evt = events[evtIdx];
                      const isCurrent = evtIdx === activeEventIndex;
                      const isPast = evtIdx < activeEventIndex;
                      return (
                        <span
                          key={evtIdx}
                          className={`inline-block mx-0.5 transition-colors ${
                            isCurrent
                              ? 'text-amber-300 font-bold underline decoration-amber-400/70 underline-offset-4'
                              : isPast
                              ? 'text-emerald-300/65'
                              : 'text-stone-300/90'
                          }`}
                        >
                          {evt.lyricWord}
                          {i < activePhrase.eventIndices.length - 1 ? ' ' : ''}
                        </span>
                      );
                    })
                  : activePhrase.lyric}
              </div>
            )}

            {/* Exact Left-to-Right Note Sequence of this single line */}
            <div className="mt-0.5 flex items-center justify-center gap-1 sm:gap-1.5 flex-wrap max-w-full overflow-hidden">
              <span className="text-[10px] font-mono text-stone-500 mr-1">
                Câu {activePhrase.index + 1}/{phrases.length}:
              </span>
              {activePhrase.eventIndices.map((evtIdx) => {
                const evt = events[evtIdx];
                if (!evt) return null;
                const isCurrent = evtIdx === activeEventIndex;
                const isPast = evtIdx < activeEventIndex;
                return (
                  <span
                    key={evt.id}
                    className={`px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-mono leading-none transition-all ${
                      isCurrent
                        ? 'bg-amber-400 text-stone-950 font-bold shadow-[0_0_10px_rgba(251,191,36,0.6)] scale-105'
                        : isPast
                        ? 'text-emerald-400/60'
                        : 'text-stone-300/85'
                    }`}
                  >
                    {formatEventLabel(evt, notationFormat)}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Next Phrase Button */}
          <button
            type="button"
            disabled={activePhrase.index >= phrases.length - 1}
            onClick={() => onJumpToPhrase(activePhrase.index + 1)}
            title="Câu hát tiếp theo"
            className="p-1 rounded-full text-stone-400 hover:text-stone-100 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Empty Free-Play State Hint */}
      {!hasActiveSong && countdownValue === null && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm sm:text-base text-stone-300/80 font-medium tracking-tight">
            Chạm trực tiếp lên 17 thanh đàn hoặc gõ bàn phím để chơi tự do
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Chọn bài hát hoặc nhấn{' '}
            <span className="text-amber-300/90 font-medium">Import Tab</span> để bật chế độ Nốt Rơi hướng dẫn
          </p>
        </div>
      )}

      {/* 3 - 2 - 1 Countdown Overlay */}
      {countdownValue !== null && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
          <div
            key={countdownValue}
            className="animate-countdown-pop flex flex-col items-center"
          >
            <span className="text-6xl sm:text-7xl font-bold text-amber-300 drop-shadow-[0_0_28px_rgba(251,191,36,0.55)]">
              {countdownValue}
            </span>
            <span className="mt-1 text-xs uppercase tracking-widest text-stone-300/80">
              Chuẩn bị
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
