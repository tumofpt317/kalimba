import React, { useState, useMemo, useRef } from 'react';
import {
  X,
  Upload,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  Sparkles,
  FileText,
} from 'lucide-react';
import { SongPreset } from '../constants/kalimbaData';
import { parseKalimbaTab, parseUploadedSongFile } from '../utils/TabParser';

interface ImportModalProps {
  isOpen: boolean;
  songs: SongPreset[];
  activeSongId: string | null;
  onClose: () => void;
  onSelectSong: (song: SongPreset) => void;
  onSaveNewSong: (song: SongPreset) => void;
  onDeleteSong: (songId: string) => void;
}

const QUICK_SAMPLE_NUMBER = `1 1 5 5 6 6 5 - 4 4 3 3 2 2 (1 3 5) -`;
const QUICK_SAMPLE_LETTER = `C4 E4 G4 C5 - (F4 A4 C5) - (G4 B4 D5) - (C4 E4 G4 C5)`;

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  songs,
  activeSongId,
  onClose,
  onSelectSong,
  onSaveNewSong,
  onDeleteSong,
}) => {
  const [tabView, setTabView] = useState<'library' | 'import'>('library');
  const [title, setTitle] = useState('');
  const [bpm, setBpm] = useState(96);
  const [rawTab, setRawTab] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const preview = useMemo(() => {
    if (!rawTab.trim()) return null;
    return parseKalimbaTab(rawTab);
  }, [rawTab]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);

    try {
      const content = await file.text();
      const parsedFile = parseUploadedSongFile(file.name, content);
      if (parsedFile.error) {
        setFileError(parsedFile.error);
        return;
      }
      setTitle(parsedFile.title);
      setBpm(parsedFile.bpm);
      setRawTab(parsedFile.rawTab);
    } catch {
      setFileError('Không thể đọc file đã chọn.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleCreateSong = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview || preview.events.length === 0) return;

    const newSong: SongPreset = {
      id: `song-${Date.now()}`,
      title: title.trim() || 'Bài hát chưa đặt tên',
      subtitle: `${preview.events.length} nhịp • ${bpm} BPM`,
      bpm: Math.max(40, Math.min(240, bpm || 96)),
      rawTab: rawTab.trim(),
      isPreset: false,
      createdAt: Date.now(),
    };

    onSaveNewSong(newSong);
    setTitle('');
    setRawTab('');
    setFileError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      {/* Backdrop click to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Minimalist Slide-over Drawer */}
      <div className="relative w-full max-w-lg bg-[#141210] border-l border-stone-800/80 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-stone-800/70">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setTabView('library')}
              className={`text-sm font-semibold pb-1 border-b-2 transition-colors cursor-pointer ${
                tabView === 'library'
                  ? 'border-amber-400 text-stone-100'
                  : 'border-transparent text-stone-400 hover:text-stone-200'
              }`}
            >
              Thư viện bài hát ({songs.length})
            </button>
            <button
              type="button"
              onClick={() => setTabView('import')}
              className={`flex items-center gap-1.5 text-sm font-semibold pb-1 border-b-2 transition-colors cursor-pointer ${
                tabView === 'import'
                  ? 'border-amber-400 text-stone-100'
                  : 'border-transparent text-stone-400 hover:text-stone-200'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Import Tab mới</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tabView === 'library' ? (
            <div className="flex flex-col gap-2.5">
              {songs.map((song) => {
                const isSelected = song.id === activeSongId;
                const stats = parseKalimbaTab(song.rawTab);

                return (
                  <div
                    key={song.id}
                    className={`group flex items-center justify-between gap-3 p-4 rounded-2xl border transition-all ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500/40'
                        : 'bg-stone-900/50 border-stone-800/70 hover:border-stone-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSong(song);
                        onClose();
                      }}
                      className="flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-stone-100">
                          {song.title}
                        </span>
                        {song.isPreset && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-800 text-amber-300/90">
                            Mẫu
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-stone-400">
                        {stats.noteCount} nốt • {stats.chordCount} hợp âm • {song.bpm} BPM
                      </p>
                      <p className="mt-1.5 text-[11px] font-mono text-stone-500 truncate max-w-[340px]">
                        {song.rawTab.replace(/\s+/g, ' ')}
                      </p>
                    </button>

                    <div className="flex items-center gap-1.5">
                      {isSelected && (
                        <span className="p-1.5 rounded-full bg-amber-500/20 text-amber-300">
                          <Check className="w-4 h-4" />
                        </span>
                      )}
                      {!song.isPreset && (
                        <button
                          type="button"
                          onClick={() => onDeleteSong(song.id)}
                          title="Xóa bài hát này"
                          className="p-2 rounded-full text-stone-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setTabView('import')}
                className="mt-2 flex items-center justify-center gap-2 py-3.5 rounded-2xl border border-dashed border-stone-700 hover:border-amber-500/50 text-stone-300 hover:text-amber-300 text-sm font-medium transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Dán ký âm hoặc tải lên file .txt / .json</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleCreateSong} className="flex flex-col gap-5">
              {/* File Upload Strip */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-stone-900/60 border border-stone-800/80">
                <div className="flex items-center gap-2.5 text-xs text-stone-300">
                  <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Hỗ trợ tải nhanh file bài hát (.txt hoặc .json)</span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium transition-colors cursor-pointer shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Chọn file</span>
                </button>
              </div>

              {fileError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                  {fileError}
                </div>
              )}

              {/* Title & BPM */}
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-stone-400 mb-1.5">
                    Tên bài hát
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ví dụ: Canon in C..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-900 border border-stone-800 focus:border-amber-500/60 focus:outline-none text-sm text-stone-100 placeholder:text-stone-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-400 mb-1.5">
                    Tempo (BPM)
                  </label>
                  <input
                    type="number"
                    min={40}
                    max={240}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-900 border border-stone-800 focus:border-amber-500/60 focus:outline-none text-sm font-mono text-stone-100"
                  />
                </div>
              </div>

              {/* Kalimba Tab Textarea */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-stone-400">
                    Ký âm Kalimba (Số hoặc Chữ)
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setRawTab(QUICK_SAMPLE_NUMBER)}
                      className="text-amber-400/90 hover:text-amber-300 cursor-pointer"
                    >
                      + Mẫu số
                    </button>
                    <span className="text-stone-700">•</span>
                    <button
                      type="button"
                      onClick={() => setRawTab(QUICK_SAMPLE_LETTER)}
                      className="text-amber-400/90 hover:text-amber-300 cursor-pointer"
                    >
                      + Mẫu chữ
                    </button>
                  </div>
                </div>

                <textarea
                  rows={6}
                  value={rawTab}
                  onChange={(e) => setRawTab(e.target.value)}
                  placeholder={`Ví dụ dạng số:\n1 1 5 5 6 6 5 - (1 3 5)\n\nHoặc dạng chữ:\nC4 C4 G4 G4 A4 A4 G4 - (C4 E4 G4)`}
                  className="w-full px-3.5 py-3 rounded-xl bg-stone-900 border border-stone-800 focus:border-amber-500/60 focus:outline-none text-sm font-mono text-stone-100 placeholder:text-stone-600 leading-relaxed resize-y"
                />

                <p className="mt-2 text-[11px] text-stone-500 leading-relaxed">
                  Hỗ trợ quãng tám cao (<code className="text-stone-300">1&apos;</code>,{' '}
                  <code className="text-stone-300">1&apos;&apos;</code> hoặc{' '}
                  <code className="text-stone-300">1°</code>,{' '}
                  <code className="text-stone-300">1°°</code>), hợp âm trong ngoặc đơn{' '}
                  <code className="text-stone-300">(1 3 5)</code> /{' '}
                  <code className="text-stone-300">(C4 E4 G4)</code>, và dấu{' '}
                  <code className="text-stone-300">-</code> làm nhịp nghỉ.
                </p>
              </div>

              {/* Live Parser Analysis Preview */}
              {preview && (
                <div className="p-3.5 rounded-xl bg-stone-900/80 border border-stone-800 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-stone-300 font-medium">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Kết quả phân tích tự động
                    </span>
                    <span className="font-mono text-amber-300">
                      {preview.events.length} phách • {preview.noteCount} nốt •{' '}
                      {preview.chordCount} hợp âm
                    </span>
                  </div>

                  {preview.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 text-xs text-amber-300/90 bg-amber-500/10 px-3 py-2 rounded-lg"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                      <span>{w}</span>
                    </div>
                  ))}

                  {preview.events.length === 0 && (
                    <p className="text-xs text-rose-400">
                      Chưa tìm thấy nốt hợp lệ nào trong phạm vi 17 phím C trưởng (C4 – E6).
                    </p>
                  )}
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={!preview || preview.events.length === 0}
                className="w-full py-3 rounded-full bg-amber-500 hover:bg-amber-400 disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-semibold text-sm transition-all cursor-pointer disabled:cursor-not-allowed"
              >
                Lưu & Bắt đầu tập bài này
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
