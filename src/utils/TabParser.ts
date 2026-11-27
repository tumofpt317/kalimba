import {
  LETTER_TO_TINE_INDEX,
  NUMBER_KEY_TO_TINE_INDEX,
} from '../constants/kalimbaData';

export interface NoteEvent {
  /** Unique sequential event ID */
  id: string;
  /** Beat timestamp from song start (0-based, 1 beat = quarter note) */
  beat: number;
  /** Duration in beats (typically 1, extended by trailing '-') */
  durationBeats: number;
  /** Sorted, deduplicated physical tine indices (0..16). >1 means chord */
  tineIndices: number[];
  /** Original raw token for debugging/reference */
  rawToken: string;
}

export interface ParsedSongResult {
  events: NoteEvent[];
  totalBeats: number;
  noteCount: number;
  chordCount: number;
  skippedTokens: string[];
  warnings: string[];
}

export interface ImportedJsonSong {
  title?: string;
  subtitle?: string;
  bpm?: number;
  tabs?: string;
  notation?: string;
  notes?: string | string[];
}

/**
 * Resolves an individual atomic note token (e.g. "1", "1'", "2°°", "C4", "e5")
 * Returns:
 * - { type: 'valid', tineIndex }
 * - { type: 'out_of_range', token }
 * - { type: 'unknown', token }
 */
function resolveSingleNoteToken(
  raw: string
):
  | { type: 'valid'; tineIndex: number }
  | { type: 'out_of_range'; token: string }
  | { type: 'unknown'; token: string } {
  const cleaned = raw.trim();
  if (!cleaned) return { type: 'unknown', token: cleaned };

  // 1. Check Scientific Pitch Letter Notation (e.g. C4, D#4, Bb5, G6, C3)
  const letterMatch = /^([A-Ga-g])([#b♯♭]?)(\d)$/.exec(cleaned);
  if (letterMatch) {
    const noteLetter = letterMatch[1].toUpperCase();
    const accidental = letterMatch[2];
    const octave = letterMatch[3];
    const normalized = `${noteLetter}${accidental}${octave}`;

    if (accidental) {
      // C Major 17-key Kalimba has no sharps or flats
      return { type: 'out_of_range', token: normalized };
    }

    const idx = LETTER_TO_TINE_INDEX[normalized];
    if (idx !== undefined) {
      return { type: 'valid', tineIndex: idx };
    }
    return { type: 'out_of_range', token: normalized };
  }

  // 2. Check Kalimba Numbered Notation (e.g. 1, 5, 1', 2'', 1°, 3°°, #4, 4#, 1.)
  // Normalize various octave up markers: ' ’ ′ ° º * ˙
  const numMatch = /^([#b♯♭]?)(\d)([#b♯♭]?)(['’′°º*˙.,_]*)$/.exec(cleaned);
  if (numMatch) {
    const preAcc = numMatch[1];
    const digit = parseInt(numMatch[2], 10);
    const postAcc = numMatch[3];
    const markers = numMatch[4] || '';

    if (digit < 1 || digit > 7) {
      return { type: 'out_of_range', token: cleaned };
    }

    if (preAcc || postAcc) {
      return { type: 'out_of_range', token: cleaned };
    }

    // Lower octave markers like '.' or ',' or '_' drop below C4 (out of 17-key C4..E6 range)
    if (/[.,_]/.test(markers)) {
      return { type: 'out_of_range', token: cleaned };
    }

    // Count upper octave markers (' ’ ′ ° º * ˙)
    const octaveShift = markers.length;
    const idx = NUMBER_KEY_TO_TINE_INDEX[`${digit}:${octaveShift}`];
    if (idx !== undefined) {
      return { type: 'valid', tineIndex: idx };
    }
    return { type: 'out_of_range', token: cleaned };
  }

  return { type: 'unknown', token: cleaned };
}

/**
 * Extracts individual note tokens inside a chord group like "(1 3 5)", "(135)", "(1 5 1')", "(C4 E4 G4)"
 */
function extractChordSubTokens(inner: string): string[] {
  const parts = inner
    .trim()
    .split(/[\s/,+]+/)
    .filter(Boolean);

  const atomicTokens: string[] = [];
  const compactScanner =
    /([A-Ga-g][#b♯♭]?\d|[#b♯♭]?\d[#b♯♭]?['’′°º*˙.,_]*)/g;

  for (const part of parts) {
    // Try direct single-note match first
    if (
      /^([A-Ga-g][#b♯♭]?\d|[#b♯♭]?\d[#b♯♭]?['’′°º*˙.,_]*)$/.test(part)
    ) {
      atomicTokens.push(part);
      continue;
    }

    // Otherwise unpack compact chord tokens like "135", "151'", "C4E4G4"
    const matches = part.match(compactScanner);
    if (matches && matches.length > 0) {
      atomicTokens.push(...matches);
    } else {
      atomicTokens.push(part);
    }
  }

  return atomicTokens;
}

/**
 * Parses raw Kalimba tab text into a structured beat timeline.
 * Gracefully skips out-of-range notes and returns clear user-facing warnings.
 */
export function parseKalimbaTab(rawText: string): ParsedSongResult {
  const events: NoteEvent[] = [];
  const skippedTokens: string[] = [];

  // Strip comment lines starting with # or //
  const cleanedLines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('//'))
    .join(' ');

  // Match either (...) chord groups, '-' rest/sustain dashes, '|' barlines, or standalone tokens
  const topLevelRegex = /\(([^)]*)\)|(-)|(\|)|([^\s()|-]+)/g;

  let currentBeat = 0;
  let match: RegExpExecArray | null;
  let seq = 0;

  while ((match = topLevelRegex.exec(cleanedLines)) !== null) {
    const chordInner = match[1];
    const dashToken = match[2];
    const barLine = match[3];
    const singleToken = match[4];

    if (barLine) {
      // Bar separator: purely visual in tabs
      continue;
    }

    if (dashToken) {
      // Rest / sustain beat: extend previous note's visual duration and advance beat
      if (events.length > 0) {
        const prev = events[events.length - 1];
        if (Math.abs(prev.beat + prev.durationBeats - currentBeat) < 0.001) {
          prev.durationBeats += 1;
        }
      }
      currentBeat += 1;
      continue;
    }

    if (chordInner !== undefined) {
      const subTokens = extractChordSubTokens(chordInner);
      const validIndices: number[] = [];

      for (const sub of subTokens) {
        if (sub === '-') continue;
        const res = resolveSingleNoteToken(sub);
        if (res.type === 'valid') {
          validIndices.push(res.tineIndex);
        } else if (res.token) {
          skippedTokens.push(res.token);
        }
      }

      const uniqueSorted = Array.from(new Set(validIndices)).sort((a, b) => a - b);
      if (uniqueSorted.length > 0) {
        events.push({
          id: `evt-${seq++}`,
          beat: currentBeat,
          durationBeats: 1,
          tineIndices: uniqueSorted,
          rawToken: `(${chordInner.trim()})`,
        });
        currentBeat += 1;
      }
      continue;
    }

    if (singleToken !== undefined) {
      // Also support slash-chords written as 1/3/5 without parentheses
      if (singleToken.includes('/')) {
        const subTokens = extractChordSubTokens(singleToken);
        const validIndices: number[] = [];
        for (const sub of subTokens) {
          const res = resolveSingleNoteToken(sub);
          if (res.type === 'valid') {
            validIndices.push(res.tineIndex);
          } else if (res.token) {
            skippedTokens.push(res.token);
          }
        }
        const uniqueSorted = Array.from(new Set(validIndices)).sort((a, b) => a - b);
        if (uniqueSorted.length > 0) {
          events.push({
            id: `evt-${seq++}`,
            beat: currentBeat,
            durationBeats: 1,
            tineIndices: uniqueSorted,
            rawToken: singleToken,
          });
          currentBeat += 1;
        }
        continue;
      }

      const res = resolveSingleNoteToken(singleToken);
      if (res.type === 'valid') {
        events.push({
          id: `evt-${seq++}`,
          beat: currentBeat,
          durationBeats: 1,
          tineIndices: [res.tineIndex],
          rawToken: singleToken,
        });
        currentBeat += 1;
      } else if (res.token) {
        skippedTokens.push(res.token);
      }
    }
  }

  const warnings: string[] = [];
  if (skippedTokens.length > 0) {
    const uniqueSkipped = Array.from(new Set(skippedTokens));
    const preview = uniqueSkipped.slice(0, 6).join(', ');
    const more = uniqueSkipped.length > 6 ? ` (+${uniqueSkipped.length - 6})` : '';
    warnings.push(
      `Đã tự động bỏ qua ${skippedTokens.length} ký hiệu ngoài phạm vi 17 phím C trưởng: ${preview}${more}`
    );
  }

  const chordCount = events.filter((e) => e.tineIndices.length > 1).length;
  const noteCount = events.reduce((acc, e) => acc + e.tineIndices.length, 0);

  return {
    events,
    totalBeats: Math.max(currentBeat, events.length > 0 ? events[events.length - 1].beat + 1 : 0),
    noteCount,
    chordCount,
    skippedTokens,
    warnings,
  };
}

/**
 * Parses uploaded .txt or .json file content into { title, bpm, rawTab }
 */
export function parseUploadedSongFile(
  fileName: string,
  content: string
): { title: string; bpm: number; rawTab: string; error?: string } {
  const baseName = fileName.replace(/\.(txt|json)$/i, '').trim() || 'Bài hát mới';

  if (fileName.toLowerCase().endsWith('.json')) {
    try {
      const data = JSON.parse(content) as ImportedJsonSong;
      const title =
        typeof data.title === 'string' && data.title.trim() ? data.title.trim() : baseName;
      const bpm =
        typeof data.bpm === 'number' && data.bpm >= 40 && data.bpm <= 240 ? data.bpm : 96;

      let rawTab = '';
      if (typeof data.tabs === 'string') {
        rawTab = data.tabs;
      } else if (typeof data.notation === 'string') {
        rawTab = data.notation;
      } else if (typeof data.notes === 'string') {
        rawTab = data.notes;
      } else if (Array.isArray(data.notes)) {
        rawTab = data.notes.join(' ');
      } else {
        return {
          title,
          bpm,
          rawTab: '',
          error: 'File JSON cần chứa trường "tabs", "notation" hoặc "notes" dạng chuỗi ký âm.',
        };
      }

      return { title, bpm, rawTab: rawTab.trim() };
    } catch {
      return {
        title: baseName,
        bpm: 96,
        rawTab: '',
        error: 'Không thể đọc cấu trúc JSON. Vui lòng kiểm tra lại định dạng file.',
      };
    }
  }

  // .txt file: optionally extract `# Title` on first line
  const lines = content.split(/\r?\n/);
  let title = baseName;
  const bodyLines: string[] = [];

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (idx === 0 && trimmed.startsWith('#')) {
      const extracted = trimmed.replace(/^#+\s*/, '').trim();
      if (extracted) title = extracted;
    } else {
      bodyLines.push(line);
    }
  });

  return {
    title,
    bpm: 96,
    rawTab: bodyLines.join('\n').trim(),
  };
}
