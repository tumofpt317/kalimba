import React, { useEffect, useRef, useCallback } from 'react';
import { KALIMBA_TINES, NotationFormat } from '../constants/kalimbaData';

export interface TineMetric {
  index: number;
  centerX: number;
  width: number;
}

interface KalimbaBoardProps {
  notationFormat: NotationFormat;
  showShortcuts: boolean;
  /** Map of tineIndex -> pluck counter (increments on every pluck to retrigger vibration) */
  pluckCounters: Record<number, number>;
  /** Tines currently highlighted as required targets in Guided Practice */
  highlightedTines: Set<number>;
  /** Subset of highlighted tines already satisfied in a multi-note chord (Wait mode) */
  satisfiedTines: Set<number>;
  onPluckTine: (tineIndex: number) => void;
  onMetricsChange: (metrics: TineMetric[]) => void;
}

export const KalimbaBoard: React.FC<KalimbaBoardProps> = ({
  notationFormat,
  showShortcuts,
  pluckCounters,
  highlightedTines,
  satisfiedTines,
  onPluckTine,
  onMetricsChange,
}) => {
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const tineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const isPointerDownRef = useRef(false);
  const lastGlissandoTineRef = useRef<number | null>(null);

  const measureTines = useCallback(() => {
    const container = boardContainerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    if (containerRect.width === 0) return;

    const metrics: TineMetric[] = KALIMBA_TINES.map((tine) => {
      const el = tineRefs.current[tine.index];
      if (!el) {
        const fallbackWidth = containerRect.width / 17;
        return {
          index: tine.index,
          centerX: fallbackWidth * (tine.index + 0.5),
          width: fallbackWidth * 0.72,
        };
      }
      const rect = el.getBoundingClientRect();
      return {
        index: tine.index,
        centerX: rect.left - containerRect.left + rect.width / 2,
        width: rect.width,
      };
    });

    onMetricsChange(metrics);
  }, [onMetricsChange]);

  useEffect(() => {
    measureTines();
    const container = boardContainerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      measureTines();
    });
    observer.observe(container);
    window.addEventListener('resize', measureTines);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measureTines);
    };
  }, [measureTines]);

  useEffect(() => {
    const handleGlobalPointerUp = () => {
      isPointerDownRef.current = false;
      lastGlissandoTineRef.current = null;
    };
    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalPointerUp);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerUp);
      window.removeEventListener('pointercancel', handleGlobalPointerUp);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent, index: number) => {
    e.preventDefault();
    isPointerDownRef.current = true;
    lastGlissandoTineRef.current = index;
    onPluckTine(index);
  };

  const handlePointerEnter = (index: number) => {
    if (!isPointerDownRef.current) return;
    if (lastGlissandoTineRef.current !== index) {
      lastGlissandoTineRef.current = index;
      onPluckTine(index);
    }
  };

  // Check if any tine was plucked very recently for subtle soundhole resonance glow
  const hasActiveResonance = Object.keys(pluckCounters).length > 0;

  return (
    <div
      ref={boardContainerRef}
      className="relative w-full select-none overflow-hidden rounded-b-3xl"
      style={{
        background:
          'radial-gradient(120% 95% at 50% 10%, #3a2418 0%, #24160e 58%, #170e09 100%)',
        boxShadow:
          '0 24px 60px -15px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 225, 190, 0.08)',
      }}
    >
      {/* Subtle organic wood grain texture lines */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, transparent 0px, transparent 18px, rgba(255,210,170,0.18) 19px, transparent 21px)',
        }}
      />

      {/* Acoustic Center Soundhole (Lỗ thoát âm) */}
      <div className="pointer-events-none absolute left-1/2 bottom-6 -translate-x-1/2 flex items-center justify-center">
        <div
          className="h-32 w-32 sm:h-40 sm:w-40 rounded-full transition-shadow duration-500"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, #090504 0%, #050302 72%, #1d110b 100%)',
            boxShadow: hasActiveResonance
              ? 'inset 0 6px 18px rgba(0,0,0,0.95), 0 0 0 3px rgba(196, 142, 92, 0.22), 0 0 36px rgba(245, 158, 11, 0.08)'
              : 'inset 0 6px 18px rgba(0,0,0,0.95), 0 0 0 3px rgba(196, 142, 92, 0.16)',
          }}
        />
      </div>

      {/* Top Wooden Rest & Metallic Z-Bracket Saddle Bridge */}
      <div className="relative z-20 w-full">
        {/* Upper wooden block */}
        <div
          className="h-2.5 w-full"
          style={{
            background: 'linear-gradient(180deg, #4b2e1e 0%, #2b1910 100%)',
          }}
        />
        {/* Metallic pressure bar & bridge saddle */}
        <div
          className="h-3 w-full flex items-center justify-between px-4"
          style={{
            background:
              'linear-gradient(180deg, #78716c 0%, #d6d3d1 35%, #57534e 85%, #292524 100%)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.65)',
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-stone-800/80 shadow-inner" />
          <span className="h-1.5 w-1.5 rounded-full bg-stone-800/80 shadow-inner" />
          <span className="h-1.5 w-1.5 rounded-full bg-stone-800/80 shadow-inner" />
        </div>
      </div>

      {/* 17 Steel Tines Row */}
      <div className="relative z-10 grid grid-cols-17 gap-1 sm:gap-1.5 md:gap-2 px-2 sm:px-4 pb-6 pt-0 h-[250px] sm:h-[290px] md:h-[320px] items-start">
        {KALIMBA_TINES.map((tine) => {
          const pluckSeq = pluckCounters[tine.index] || 0;
          const isHighlighted = highlightedTines.has(tine.index);
          const isSatisfied = satisfiedTines.has(tine.index);
          const isCenter = tine.index === 8;

          // Tine steel gradient: subtle warm champagne tint on traditional marked tines
          let tineBackground =
            'linear-gradient(180deg, #a8a29e 0%, #f5f5f4 18%, #e7e5e4 62%, #d6d3d1 88%, #fafaf9 100%)';
          if (isCenter) {
            tineBackground =
              'linear-gradient(180deg, #b49a78 0%, #fef3c7 18%, #f5e6ca 65%, #e7cfa8 90%, #fffbeb 100%)';
          } else if (tine.isMarkedTine) {
            tineBackground =
              'linear-gradient(180deg, #9ca3af 0%, #e7e5e4 18%, #d6d0c4 65%, #c7bfb2 90%, #f5f5f4 100%)';
          }

          if (isHighlighted && !isSatisfied) {
            tineBackground =
              'linear-gradient(180deg, #f59e0b 0%, #fde68a 22%, #fcd34d 68%, #fbbf24 92%, #fffbeb 100%)';
          } else if (isSatisfied) {
            tineBackground =
              'linear-gradient(180deg, #10b981 0%, #a7f3d0 25%, #6ee7b7 70%, #34d399 95%, #ecfdf5 100%)';
          }

          return (
            <div
              key={tine.index}
              className="relative h-full flex flex-col items-center justify-start"
            >
              <button
                ref={(el) => {
                  tineRefs.current[tine.index] = el;
                }}
                type="button"
                aria-label={`Phím ${tine.letter} (${tine.numberLabel})`}
                onPointerDown={(e) => handlePointerDown(e, tine.index)}
                onPointerEnter={() => handlePointerEnter(tine.index)}
                style={{
                  height: `${tine.lengthPercent}%`,
                }}
                className="group relative w-full max-w-[38px] rounded-b-full cursor-pointer focus:outline-none transition-transform"
              >
                {/* Vibrating Physical Steel Tine Body (re-mounts animation key on pluck without losing button ref) */}
                <div
                  key={pluckSeq}
                  style={{
                    background: tineBackground,
                    boxShadow:
                      isHighlighted && !isSatisfied
                        ? '0 0 22px rgba(251, 191, 36, 0.65), 0 8px 16px rgba(0,0,0,0.55), inset 0 -2px 3px rgba(255,255,255,0.8)'
                        : isSatisfied
                        ? '0 0 18px rgba(52, 211, 153, 0.55), 0 8px 16px rgba(0,0,0,0.55)'
                        : '0 10px 18px -3px rgba(0, 0, 0, 0.72), inset 0 -2px 3px rgba(255, 255, 255, 0.75), inset 1px 0 1px rgba(255, 255, 255, 0.6)',
                  }}
                  className={`relative w-full h-full rounded-b-full flex flex-col items-center justify-end pb-2.5 sm:pb-3.5 transition-shadow duration-150 ${
                    pluckSeq > 0 ? 'animate-tine-pluck' : ''
                  }`}
                >
                  {/* Soft luminous flash overlay when plucked */}
                  {pluckSeq > 0 && (
                    <span
                      key={`glow-${pluckSeq}`}
                      className="pointer-events-none absolute inset-0 rounded-b-full bg-amber-300/50 animate-ping"
                      style={{ animationIterationCount: 1, animationDuration: '340ms' }}
                    />
                  )}

                  {/* Top subtle engraved center line */}
                  <span className="pointer-events-none absolute top-2 w-[1.5px] h-5 rounded-full bg-stone-500/25" />

                  {/* Wait-mode pulsing target indicator ring near tip */}
                  {isHighlighted && !isSatisfied && (
                    <span className="pointer-events-none absolute -bottom-1 h-7 w-7 rounded-full bg-amber-400/35 blur-sm animate-pulse" />
                  )}

                  {/* Keyboard Shortcut Badge (toggled) */}
                  {showShortcuts && (
                    <span
                      className={`mb-1.5 px-1 py-0.5 rounded text-[9px] sm:text-[10px] font-mono font-semibold leading-none tracking-tight transition-colors ${
                        isHighlighted
                          ? 'bg-stone-900/85 text-amber-200'
                          : tine.hand === 'left'
                          ? 'bg-stone-800/75 text-sky-200/90'
                          : tine.hand === 'center'
                          ? 'bg-stone-800/80 text-amber-200'
                          : 'bg-stone-800/75 text-emerald-200/90'
                      }`}
                    >
                      {tine.keyLabel}
                    </span>
                  )}

                  {/* Primary Note Label (Letter C4 or Number 1 / 1° / 1°°) */}
                  <span
                    className={`font-semibold tracking-tight leading-none select-none ${
                      notationFormat === 'letter'
                        ? 'text-[10px] sm:text-xs md:text-[13px]'
                        : 'text-[11px] sm:text-[13px] md:text-sm'
                    } ${
                      isHighlighted
                        ? 'text-stone-950 font-bold'
                        : isCenter
                        ? 'text-amber-950 font-bold'
                        : 'text-stone-800 group-hover:text-stone-950'
                    }`}
                  >
                    {notationFormat === 'letter' ? tine.letter : tine.numberLabel}
                  </span>
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Subtle Left / Right Hand Ergonomic Guide Bar at very bottom edge when shortcuts are active */}
      {showShortcuts && (
        <div className="relative z-20 flex items-center justify-between px-5 pb-2.5 text-[11px] text-stone-400/75 font-medium">
          <span>Tay trái: Q A W S E D R F</span>
          <span className="text-amber-300/80">Giữa [C4]: G</span>
          <span>Tay phải: H U J I K O L P</span>
        </div>
      )}
    </div>
  );
};
