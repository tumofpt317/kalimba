import React, { useEffect, useRef } from 'react';
import { KALIMBA_TINES, NotationFormat } from '../constants/kalimbaData';
import { NoteEvent } from '../utils/TabParser';
import { TineMetric } from './KalimbaBoard';

export interface HitBurst {
  id: number;
  tineIndex: number;
  createdAt: number;
}

interface FallingNotesCanvasProps {
  events: NoteEvent[];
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
  songTitle?: string;
}

const VISIBLE_BEATS_AHEAD = 4.6;

export const FallingNotesCanvas: React.FC<FallingNotesCanvasProps> = ({
  events,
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
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const hitLineY = height - 8;
      const pixelsPerBeat = (height - 28) / VISIBLE_BEATS_AHEAD;

      // 1. Draw 17 ultra-subtle vertical lane guides aligned to exact tine centers
      if (tineMetrics.length === 17) {
        tineMetrics.forEach((metric) => {
          const isCenter = metric.index === 8;
          ctx.beginPath();
          ctx.moveTo(metric.centerX, 12);
          ctx.lineTo(metric.centerX, hitLineY);
          ctx.strokeStyle = isCenter
            ? 'rgba(251, 191, 36, 0.12)'
            : KALIMBA_TINES[metric.index].isMarkedTine
            ? 'rgba(231, 229, 228, 0.055)'
            : 'rgba(231, 229, 228, 0.025)';
          ctx.lineWidth = isCenter ? 1.5 : 1;
          ctx.stroke();
        });
      }

      // 2. Subtle Horizon / Hit Target Line right above Kalimba bridge
      const lineGrad = ctx.createLinearGradient(0, hitLineY, width, hitLineY);
      lineGrad.addColorStop(0, 'rgba(245, 158, 11, 0.05)');
      lineGrad.addColorStop(0.5, isWaitingForInput ? 'rgba(251, 191, 36, 0.65)' : 'rgba(245, 158, 11, 0.28)');
      lineGrad.addColorStop(1, 'rgba(245, 158, 11, 0.05)');
      ctx.beginPath();
      ctx.moveTo(0, hitLineY);
      ctx.lineTo(width, hitLineY);
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = isWaitingForInput ? 2.5 : 1.5;
      ctx.stroke();

      // 3. Draw Falling Notes & Chord Connectors if a song is active
      if (hasActiveSong && tineMetrics.length === 17 && events.length > 0) {
        for (let i = 0; i < events.length; i++) {
          const evt = events[i];
          const beatDelta = evt.beat - currentBeat;

          // Skip notes far in the past or beyond top of canvas
          if (beatDelta < -0.55 || beatDelta > VISIBLE_BEATS_AHEAD + 0.5) continue;

          // Skip already completed events in Wait mode if we're right on the same beat
          if (waitingEventIndex !== null && i < waitingEventIndex && beatDelta <= 0.01) {
            continue;
          }

          const noteBottomY = hitLineY - beatDelta * pixelsPerBeat;
          const visualHeight = Math.max(
            26,
            Math.min(evt.durationBeats * pixelsPerBeat * 0.62, pixelsPerBeat * 1.45)
          );
          const noteTopY = noteBottomY - visualHeight;

          // Fade out smoothly right after passing hitLineY in Rhythm mode
          const alpha =
            beatDelta < 0 ? Math.max(0, 1 + beatDelta / 0.45) : Math.min(1, (VISIBLE_BEATS_AHEAD + 0.35 - beatDelta) * 1.5);

          if (alpha <= 0.02) continue;

          const isCurrentTarget =
            (waitingEventIndex === i && isWaitingForInput) ||
            (waitingEventIndex === null && Math.abs(beatDelta) < 0.18);

          // Draw horizontal chord beam connecting simultaneous notes
          if (evt.tineIndices.length > 1) {
            const firstMetric = tineMetrics[evt.tineIndices[0]];
            const lastMetric = tineMetrics[evt.tineIndices[evt.tineIndices.length - 1]];
            if (firstMetric && lastMetric) {
              const beamY = noteBottomY - 13;
              ctx.save();
              ctx.globalAlpha = alpha * 0.75;
              ctx.beginPath();
              ctx.moveTo(firstMetric.centerX, beamY);
              ctx.lineTo(lastMetric.centerX, beamY);
              ctx.strokeStyle = isCurrentTarget ? '#fcd34d' : 'rgba(251, 191, 36, 0.5)';
              ctx.lineWidth = 2.5;
              ctx.stroke();
              ctx.restore();
            }
          }

          // Draw individual note pill for each tine in the event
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
            ctx.globalAlpha = alpha;

            // Soft glow on active target notes
            if (isCurrentTarget && !isTineSatisfied) {
              ctx.shadowColor = 'rgba(251, 191, 36, 0.75)';
              ctx.shadowBlur = 16;
            } else if (isTineSatisfied) {
              ctx.shadowColor = 'rgba(52, 211, 153, 0.65)';
              ctx.shadowBlur = 12;
            }

            const grad = ctx.createLinearGradient(pillX, noteTopY, pillX, noteBottomY);
            if (isTineSatisfied) {
              grad.addColorStop(0, '#34d399');
              grad.addColorStop(1, '#10b981');
            } else if (isCurrentTarget) {
              grad.addColorStop(0, '#fef08a');
              grad.addColorStop(1, '#f59e0b');
            } else if (tineIdx === 8) {
              grad.addColorStop(0, 'rgba(251, 191, 36, 0.92)');
              grad.addColorStop(1, 'rgba(217, 119, 6, 0.95)');
            } else {
              grad.addColorStop(0, 'rgba(245, 208, 144, 0.86)');
              grad.addColorStop(1, 'rgba(217, 149, 67, 0.94)');
            }

            ctx.beginPath();
            ctx.roundRect(pillX, noteTopY, pillWidth, visualHeight, radius);
            ctx.fillStyle = grad;
            ctx.fill();

            ctx.lineWidth = 1;
            ctx.strokeStyle = isCurrentTarget
              ? 'rgba(255, 255, 255, 0.85)'
              : 'rgba(255, 255, 255, 0.28)';
            ctx.stroke();

            // Reset shadow before drawing crisp text
            ctx.shadowBlur = 0;

            // Note text inside pill
            const label =
              notationFormat === 'letter' ? tine.letter : tine.numberLabel;
            ctx.fillStyle = '#1c1917';
            ctx.font = '700 11px Inter, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, metric.centerX, noteBottomY - 12);

            if (showShortcuts && visualHeight >= 38) {
              ctx.fillStyle = 'rgba(28, 25, 23, 0.72)';
              ctx.font = '600 9px "JetBrains Mono", monospace';
              ctx.fillText(tine.keyLabel, metric.centerX, noteBottomY - 25);
            }

            ctx.restore();
          }
        }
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

    // Keep lightweight animation loop alive while bursts decay or waiting pulse is active
    const tick = () => {
      render();
      animFrameId = requestAnimationFrame(tick);
    };
    animFrameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animFrameId);
    };
  }, [
    events,
    currentBeat,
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
      className="relative w-full flex-1 min-h-[165px] sm:min-h-[210px] md:min-h-[250px] overflow-hidden rounded-t-3xl"
      style={{
        background:
          'linear-gradient(180deg, rgba(20, 18, 16, 0.35) 0%, rgba(28, 23, 19, 0.78) 100%)',
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Empty Free-Play State Hint */}
      {!hasActiveSong && countdownValue === null && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm sm:text-base text-stone-300/80 font-medium tracking-tight">
            Chạm trực tiếp lên 17 thanh đàn hoặc gõ bàn phím để chơi tự do
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Chọn bài hát hoặc nhấn <span className="text-amber-300/90 font-medium">Import Tab</span> để bật chế độ Nốt Rơi hướng dẫn
          </p>
        </div>
      )}

      {/* Wait Mode subtle prompt pill */}
      {hasActiveSong && isWaitingForInput && countdownValue === null && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-medium backdrop-blur-sm">
          Gảy phím đang sáng để tiếp tục...
        </div>
      )}

      {/* 3 - 2 - 1 Countdown Overlay */}
      {countdownValue !== null && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 backdrop-blur-[2px]">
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
