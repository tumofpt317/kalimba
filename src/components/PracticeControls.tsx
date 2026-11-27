import React from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Music2,
  Hand,
  Timer,
  Headphones,
  X,
} from 'lucide-react';
import { SongPreset } from '../constants/kalimbaData';

export type PracticeMode = 'wait' | 'rhythm' | 'listen';

interface PracticeControlsProps {
  activeSong: SongPreset | null;
  isPlaying: boolean;
  isCountingDown: boolean;
  practiceMode: PracticeMode;
  speed: number;
  progress: number;
  warnings: string[];
  onDismissWarnings: () => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onChangeMode: (mode: PracticeMode) => void;
  onChangeSpeed: (speed: number) => void;
  onSeekProgress: (ratio: number) => void;
  onOpenSongDrawer: () => void;
  onExitSong: () => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5];

export const PracticeControls: React.FC<PracticeControlsProps> = ({
  activeSong,
  isPlaying,
  isCountingDown,
  practiceMode,
  speed,
  progress,
  warnings,
  onDismissWarnings,
  onTogglePlay,
  onRestart,
  onChangeMode,
  onChangeSpeed,
  onSeekProgress,
  onOpenSongDrawer,
  onExitSong,
}) => {
  return (
    <div className="w-full flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-1">
        {/* Left: Song Picker Pill */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSongDrawer}
            className="group flex items-center gap-2 px-3.5 py-2 rounded-full bg-stone-900/90 hover:bg-stone-800/90 border border-stone-800 hover:border-amber-500/40 text-left transition-all cursor-pointer"
          >
            <Music2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-stone-100 max-w-[160px] sm:max-w-[230px] truncate">
              {activeSong ? activeSong.title : 'Chọn bài hát / Import Tab'}
            </span>
            <span className="text-[11px] text-stone-400 group-hover:text-amber-300 transition-colors">
              Đổi
            </span>
          </button>

          {activeSong && (
            <button
              type="button"
              onClick={onExitSong}
              title="Thoát bài hát để chơi tự do"
              className="p-2 rounded-full text-stone-400 hover:text-stone-200 hover:bg-stone-800/70 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Center/Right: Playback & Mode Controls */}
        {activeSong && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Play / Pause & Restart */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePlay}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-xs sm:text-sm shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
              >
                {isPlaying || isCountingDown ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    <span>Tạm dừng</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Bắt đầu</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onRestart}
                title="Chơi lại từ đầu (Restart)"
                className="p-2 rounded-full bg-stone-900/90 hover:bg-stone-800 text-stone-300 hover:text-stone-100 border border-stone-800 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* 3-Way Practice Mode Switcher: Chờ phím | Theo nhịp | Nghe mẫu */}
            <div className="flex items-center p-0.5 rounded-full bg-stone-900/90 border border-stone-800">
              <button
                type="button"
                onClick={() => onChangeMode('wait')}
                title="Dừng chờ đến khi bạn bấm đúng phím"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                  practiceMode === 'wait'
                    ? 'bg-stone-800 text-amber-300 shadow-sm'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>Chờ phím</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('rhythm')}
                title="Chạy liên tục theo nhịp để bạn tự đánh theo"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                  practiceMode === 'rhythm'
                    ? 'bg-stone-800 text-amber-300 shadow-sm'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Theo nhịp</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('listen')}
                title="Đàn tự động gảy mẫu toàn bộ giai điệu bài hát"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                  practiceMode === 'listen'
                    ? 'bg-stone-800 text-amber-300 shadow-sm'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>Nghe mẫu</span>
              </button>
            </div>

            {/* Speed Selector (0.5x .. 1.5x) */}
            <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-stone-900/90 border border-stone-800">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChangeSpeed(opt)}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                    Math.abs(speed - opt) < 0.01
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {opt}x
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Thin Timeline Progress Bar */}
      {activeSong && (
        <div
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeekProgress(ratio);
          }}
          title="Nhấn để tua vị trí câu hát"
          className="group relative h-1.5 w-full rounded-full bg-stone-800/80 overflow-hidden cursor-pointer"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-75"
            style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
          />
        </div>
      )}

      {warnings.length > 0 && (
        <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200/90 text-xs">
          <span>{warnings[0]}</span>
          <button
            type="button"
            onClick={onDismissWarnings}
            className="text-amber-300/70 hover:text-amber-200 cursor-pointer shrink-0"
          >
            Đã hiểu
          </button>
        </div>
      )}
    </div>
  );
};
