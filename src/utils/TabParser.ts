import {
  LETTER_TO_TINE_INDEX,
  NUMBER_KEY_TO_TINE_INDEX,
} from '../constants/kalimbaData';

export interface NoteEvent {
  /** Unique sequential event ID */
  id: string;
  /** Beat timestamp from song start (0-based) */
  beat: number;
  /** Duration in beats */
  durationBeats: number;
  /** Sorted, deduplicated physical tine indices (0..16). >1 means chord */
  tineIndices: number[];
  /** Original raw token for reference */
  rawToken: string;
  /** 0-based index of the musical phrase / line ("câu hát") this note belongs to */
  phraseIndex: number;
  /** 0-based index of this note within its phrase */
  noteIndexInPhrase: number;
  /** Matched lyric syllable/word if the phrase has 1-to-1 or aligned lyrics */
  lyricWord?: string;
}

export interface SongPhrase {
  /** 0-based phrase index */
  index: number;
  /** Associated lyric sentence (if present above the note line) */
  lyric?: string;
  /** Start beat of the first note in this phrase */
  startBeat: number;
  /** End beat after the phrase finishes (including breath) */
  endBeat: number;
  /** Indices into ParsedSongResult.events belonging to this phrase */
  eventIndices: number[];
}

export interface ParsedSongResult {
  events: NoteEvent[];
  phrases: SongPhrase[];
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

const SOLFEGE_TO_DEGREE: Record<string, number> = {
  do: 1,
  đô: 1,
  re: 2,
  rê: 2,
  mi: 3,
  fa: 4,
  pha: 4,
  sol: 5,
  son: 5,
  la: 6,
  si: 7,
  xi: 7,
};

const VIETNAMESE_DIACRITIC_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const SECTION_HEADER_REGEX =
  /^(?:lời|đoạn|câu|verse|chorus|điệp\s*khúc|đk|intro|outro|bridge|pre-?chorus|lần)\s*\d*[:.)\-\s]*$/i;

const GUITAR_CHORD_NAME_REGEX =
  /^[A-G][#b♯♭]?(?:m|maj|min|dim|aug|sus|add)(?:\d+)?(?:\/[A-G][#b♯♭]?)?$/i;

/**
 * Normalizes diverse web copy-paste quote marks, Unicode primes, degree symbols,
 * zero-width characters, and detached octave marks on a single line.
 */
function normalizeNoteLine(rawLine: string): string {
  let s = rawLine
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim();

  // Convert double-quote variants (" “ ” ″ ＂) into two apostrophes ('') even if separated by space
  s = s.replace(/["“”″＂]/g, "''");

  // Convert superscript ² / ³ on numbers (e.g. 1² -> 1', 1³ -> 1'')
  s = s.replace(/([1-7])²/g, "$1'");
  s = s.replace(/([1-7])³/g, "$1''");

  // Normalize all single-octave up markers (‘ ’ ‛ ′ ‵ ` ´ ʼ ˈ ˊ ˋ ＇ * ˙ ° º ⁰ ˚) to canonical '
  s = s.replace(/['‘’‛′‵`´ʼˈˊˋ＇*˙°º⁰˚]/g, "'");

  // Re-attach octave apostrophes accidentally separated by space from a number (e.g. "1 ’" -> "1'")
  s = s.replace(/([1-7])\s+('+)/g, '$1$2');

  return s;
}

/**
 * Resolves an atomic note token (e.g. "1", "1'", "2''", "C4", "e5", or solfège "do2", "la")
 */
function resolveAtomicNote(
  raw: string,
  allowSolfege: boolean
):
  | { type: 'valid'; tineIndex: number }
  | { type: 'out_of_range'; token: string }
  | { type: 'unknown'; token: string } {
  const cleaned = raw.trim().replace(/^[,.;:!?]+|[,.;:!?]+$/g, '');
  if (!cleaned) return { type: 'unknown', token: '' };

  // 1. Scientific Pitch Letter Notation (e.g. C4, D#4, G5, E6)
  const letterMatch = /^([A-Ga-g])([#b♯♭]?)(\d)$/.exec(cleaned);
  if (letterMatch) {
    const noteLetter = letterMatch[1].toUpperCase();
    const accidental = letterMatch[2];
    const octave = letterMatch[3];
    const normalized = `${noteLetter}${accidental}${octave}`;

    if (accidental) {
      return { type: 'out_of_range', token: normalized };
    }
    const idx = LETTER_TO_TINE_INDEX[normalized];
    if (idx !== undefined) {
      return { type: 'valid', tineIndex: idx };
    }
    return { type: 'out_of_range', token: normalized };
  }

  // 2. Kalimba Numbered Notation (e.g. 1, 5, 1', 2'', #4, 1_)
  const numMatch = /^([#b♯♭]?)(\d)([#b♯♭]?)(['']*)$/.exec(cleaned);
  if (numMatch) {
    const preAcc = numMatch[1];
    const digit = parseInt(numMatch[2], 10);
    const postAcc = numMatch[3];
    const quotes = numMatch[4] || '';

    if (digit < 1 || digit > 7 || preAcc || postAcc) {
      return { type: 'out_of_range', token: cleaned };
    }

    const octaveShift = quotes.length;
    const idx = NUMBER_KEY_TO_TINE_INDEX[`${digit}:${octaveShift}`];
    if (idx !== undefined) {
      return { type: 'valid', tineIndex: idx };
    }
    return { type: 'out_of_range', token: cleaned };
  }

  // Sub-octave underscore notation (e.g. _6, 6_) -> below C4 on 17-key C-major Kalimba
  if (/^_?[1-7]_+$|^_+[1-7]$/.test(cleaned)) {
    return { type: 'out_of_range', token: cleaned };
  }

  // 3. Optional Vietnamese/French Solfège (do, re, mi, fa, sol, la, si + optional 2/3 or ')
  if (allowSolfege) {
    const solMatch = /^(do|đô|re|rê|mi|fa|pha|sol|son|la|si|xi)([#b♯♭]?)([123]?)(['']*)$/i.exec(
      cleaned
    );
    if (solMatch) {
      const base = solMatch[1].toLowerCase();
      const acc = solMatch[2];
      const octNum = solMatch[3];
      const quotes = solMatch[4] || '';
      const degree = SOLFEGE_TO_DEGREE[base];

      if (acc || !degree) {
        return { type: 'out_of_range', token: cleaned };
      }

      // In Vietnamese cảm âm: "do" or "do1" = C4 (shift 0), "do2" or "do'" = C5 (shift 1), "do3" or "do''" = C6 (shift 2)
      let octaveShift = quotes.length;
      if (octNum === '2') octaveShift += 1;
      else if (octNum === '3') octaveShift += 2;

      const idx = NUMBER_KEY_TO_TINE_INDEX[`${degree}:${octaveShift}`];
      if (idx !== undefined) {
        return { type: 'valid', tineIndex: idx };
      }
      return { type: 'out_of_range', token: cleaned };
    }
  }

  return { type: 'unknown', token: cleaned };
}

/**
 * Unpacks packed note sequences like "1'763'3'62'2'1'1'" or "135" or "C4E4G4" in exact left-to-right order
 */
function unpackContiguousNotes(token: string): string[] | null {
  const stripped = token.replace(/^[,.;:!?]+|[,.;:!?]+$/g, '');
  if (!stripped) return null;

  const unitRegex = /[A-Ga-g][#b♯♭]?\d|[#b♯♭]?[1-7]['']*/g;
  const matches: string[] = [];
  let lastEnd = 0;
  let m: RegExpExecArray | null;

  while ((m = unitRegex.exec(stripped)) !== null) {
    if (m.index !== lastEnd) {
      // Contains non-note characters in between -> not a pure packed note sequence
      return null;
    }
    matches.push(m[0]);
    lastEnd = m.index + m[0].length;
  }

  if (lastEnd !== stripped.length || matches.length === 0) {
    return null;
  }
  return matches;
}

/**
 * Determines whether a line is a Lyric/Header line vs a Musical Note line,
 * and splits inline "Prefix Lyric: 6 5 6 1'..." if present.
 */
function classifyLine(rawLine: string): {
  kind: 'empty' | 'header' | 'lyric' | 'notes';
  inlineLyric?: string;
  noteBody: string;
  allowSolfege: boolean;
  repeatCount: number;
} {
  const trimmed = rawLine.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) {
    return { kind: 'empty', noteBody: '', allowSolfege: false, repeatCount: 1 };
  }

  if (SECTION_HEADER_REGEX.test(trimmed)) {
    return { kind: 'header', noteBody: '', allowSolfege: false, repeatCount: 1 };
  }

  let working = normalizeNoteLine(trimmed);
  let inlineLyric: string | undefined;

  // Check for "Câu 1: 6 5 6..." or "Em là ai: 6 5 6..."
  const colonIdx = working.lastIndexOf(':');
  if (colonIdx > 0 && colonIdx < working.length - 1) {
    const left = working.slice(0, colonIdx).trim();
    const right = working.slice(colonIdx + 1).trim();
    const rightCheck = classifyLine(right);
    if (rightCheck.kind === 'notes') {
      if (!SECTION_HEADER_REGEX.test(left)) {
        inlineLyric = left;
      }
      return {
        kind: 'notes',
        inlineLyric,
        noteBody: rightCheck.noteBody,
        allowSolfege: rightCheck.allowSolfege,
        repeatCount: rightCheck.repeatCount,
      };
    }
  }

  // Extract trailing repeat marker like "(x2)" or "x2" so "2" is never played as note D4!
  let repeatCount = 1;
  const repeatMatch = /(?:\(\s*[x×]\s*([2-4])\s*\)|(?:^|\s)[x×]\s*([2-4]))\s*$/i.exec(
    working
  );
  if (repeatMatch) {
    repeatCount = parseInt(repeatMatch[1] || repeatMatch[2], 10) || 1;
    working = working.slice(0, repeatMatch.index).trim();
  }

  if (!working) {
    return { kind: 'header', noteBody: '', allowSolfege: false, repeatCount: 1 };
  }

  // Check tokens to decide between Lyric vs Note line
  const rawTokens = working
    .replace(/[()|]/g, ' ')
    .split(/[\s,/]+/)
    .map((t) => t.replace(/^[,.;:!?]+|[,.;:!?]+$/g, ''))
    .filter((t) => t.length > 0 && t !== '-' && t !== '~');

  if (rawTokens.length === 0) {
    return { kind: 'empty', noteBody: '', allowSolfege: false, repeatCount: 1 };
  }

  let strictNoteTokens = 0;
  let solfegeTokens = 0;
  let wordTokens = 0;

  for (const tok of rawTokens) {
    if (GUITAR_CHORD_NAME_REGEX.test(tok)) continue;

    // Hyphenated pair like "5-5" or "sol-la"
    const subParts = tok.includes('-') ? tok.split('-').filter(Boolean) : [tok];
    let allStrict = subParts.length > 0;
    let allSolfege = subParts.length > 0;

    for (const sp of subParts) {
      const strictRes = resolveAtomicNote(sp, false);
      if (strictRes.type === 'valid' || strictRes.type === 'out_of_range') {
        continue;
      }
      const unpacked = unpackContiguousNotes(sp);
      if (unpacked && unpacked.length > 0) {
        continue;
      }
      allStrict = false;

      const solRes = resolveAtomicNote(sp, true);
      if (solRes.type !== 'valid' && solRes.type !== 'out_of_range') {
        allSolfege = false;
      }
    }

    if (allStrict) {
      strictNoteTokens++;
    } else if (allSolfege) {
      solfegeTokens++;
    } else {
      wordTokens++;
    }
  }

  const totalMeaningful = strictNoteTokens + solfegeTokens + wordTokens;
  if (totalMeaningful === 0) {
    return { kind: 'empty', noteBody: '', allowSolfege: false, repeatCount: 1 };
  }

  // Standard number / scientific-letter note line
  if (strictNoteTokens > 0 && strictNoteTokens >= wordTokens) {
    return {
      kind: 'notes',
      noteBody: working,
      allowSolfege: false,
      repeatCount,
    };
  }

  // Pure Vietnamese solfège line (e.g. "La sol la do2 re2 mi2...") — require >=75% solfège/note tokens and no unrelated Vietnamese words
  if (
    strictNoteTokens + solfegeTokens >= Math.ceil(totalMeaningful * 0.75) &&
    (!VIETNAMESE_DIACRITIC_REGEX.test(working) || wordTokens === 0)
  ) {
    return {
      kind: 'notes',
      noteBody: working,
      allowSolfege: true,
      repeatCount,
    };
  }

  return { kind: 'lyric', noteBody: trimmed, allowSolfege: false, repeatCount: 1 };
}

/**
 * Extracts note tokens inside parentheses "(1 3 5)", "(135)", "(C4 E4 G4)"
 */
function parseChordGroup(
  inner: string,
  allowSolfege: boolean,
  skippedTokens: string[]
): number[] | 'ignore' {
  const trimmed = inner.trim();
  if (!trimmed) return 'ignore';

  // Ignore standalone guitar chord annotations like (Am), (Fmaj7), (Dm7), (G), (C), (x2)
  if (
    GUITAR_CHORD_NAME_REGEX.test(trimmed) ||
    /^[A-G][#b♯♭]?$/i.test(trimmed) ||
    /^[x×]\s*\d+$/i.test(trimmed)
  ) {
    return 'ignore';
  }

  // Ignore parenthetical Vietnamese comments like "(hoặc sol2-la2)" or "(Lần 2)"
  if (VIETNAMESE_DIACRITIC_REGEX.test(trimmed) && !allowSolfege) {
    return 'ignore';
  }

  const parts = trimmed.split(/[\s/,+]+/).filter(Boolean);
  const validIndices: number[] = [];

  for (const part of parts) {
    if (part === '-' || part === '~') continue;
    const direct = resolveAtomicNote(part, allowSolfege);
    if (direct.type === 'valid') {
      validIndices.push(direct.tineIndex);
      continue;
    }
    if (direct.type === 'out_of_range') {
      skippedTokens.push(direct.token);
      continue;
    }

    const unpacked = unpackContiguousNotes(part);
    if (unpacked && unpacked.length > 0) {
      for (const u of unpacked) {
        const subRes = resolveAtomicNote(u, allowSolfege);
        if (subRes.type === 'valid') {
          validIndices.push(subRes.tineIndex);
        } else if (subRes.token) {
          skippedTokens.push(subRes.token);
        }
      }
    }
  }

  return Array.from(new Set(validIndices)).sort((a, b) => a - b);
}

/**
 * Parses raw Kalimba tab text line-by-line:
 * - Each note line is preserved as 1 musical phrase ("1 câu hát")
 * - Pairs lyric lines above each note line without polluting notes or warnings
 * - Unpacks packed notes, smart quotes, double quotes, commas, and eighth-note pairs accurately
 * - Adds natural end-of-phrase sustain & breath between lines
 */
export function parseKalimbaTab(rawText: string): ParsedSongResult {
  const events: NoteEvent[] = [];
  const phrases: SongPhrase[] = [];
  const skippedTokens: string[] = [];

  const rawLines = rawText.split(/\r?\n/);
  const classifiedLines = rawLines.map((line) => classifyLine(line));
  const totalNoteLines = classifiedLines.filter((c) => c.kind === 'notes').length;

  let pendingLyrics: string[] = [];
  let currentBeat = 0;
  let seq = 0;

  for (const lineInfo of classifiedLines) {
    if (lineInfo.kind === 'empty') {
      continue;
    }

    if (lineInfo.kind === 'header') {
      pendingLyrics = [];
      continue;
    }

    if (lineInfo.kind === 'lyric') {
      pendingLyrics.push(lineInfo.noteBody);
      continue;
    }

    // It's a musical Note Line ("1 câu hát")!
    const combinedLyric = [
      ...pendingLyrics,
      ...(lineInfo.inlineLyric ? [lineInfo.inlineLyric] : []),
    ]
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    pendingLyrics = [];

    for (let rep = 0; rep < lineInfo.repeatCount; rep++) {
      const phraseIndex = phrases.length;
      const phraseStartBeat = currentBeat;
      const phraseEventIndices: number[] = [];
      let endedWithExplicitRest = false;

      // Scan left-to-right across the note line
      const tokenRegex = /\(([^)]*)\)|(\|)|([^\s()|]+)/g;
      let match: RegExpExecArray | null;

      while ((match = tokenRegex.exec(lineInfo.noteBody)) !== null) {
        const chordInner = match[1];
        const barLine = match[2];
        const rawTok = match[3];

        if (barLine) continue;

        // 1. Parenthesized Chord Group: (1 3 5) or (C4 E4 G4)
        if (chordInner !== undefined) {
          const chordRes = parseChordGroup(
            chordInner,
            lineInfo.allowSolfege,
            skippedTokens
          );
          if (chordRes !== 'ignore' && chordRes.length > 0) {
            phraseEventIndices.push(events.length);
            events.push({
              id: `evt-${seq++}`,
              beat: currentBeat,
              durationBeats: 1,
              tineIndices: chordRes,
              rawToken: `(${chordInner.trim()})`,
              phraseIndex,
              noteIndexInPhrase: phraseEventIndices.length - 1,
            });
            currentBeat += 1;
            endedWithExplicitRest = false;
          }
          continue;
        }

        if (rawTok === undefined) continue;

        // 2. Standalone rest/sustain dashes: "-", "--", "~"
        if (/^[-~]+$/.test(rawTok)) {
          const beats = rawTok.length;
          if (events.length > 0) {
            const prev = events[events.length - 1];
            prev.durationBeats += beats;
          }
          currentBeat += beats;
          endedWithExplicitRest = true;
          continue;
        }

        // 3. Standalone comma / semicolon pause token
        if (/^[,;]+$/.test(rawTok)) {
          if (events.length > 0) {
            events[events.length - 1].durationBeats += 0.5;
          }
          currentBeat += 0.5;
          endedWithExplicitRest = true;
          continue;
        }

        // Check if token has a trailing comma/semicolon mid-phrase breath (e.g. "5',")
        const hasTrailingBreath = /[,;]+$/.test(rawTok);
        const cleanTok = rawTok.replace(/^[,.;:!?]+|[,.;:!?]+$/g, '');
        if (!cleanTok) continue;

        // Ignore inline guitar chord symbols if any
        if (GUITAR_CHORD_NAME_REGEX.test(cleanTok)) continue;

        // 4. Slash-chord written without parens: 1/3/5 or C4/E4/G4
        if (cleanTok.includes('/')) {
          const chordRes = parseChordGroup(
            cleanTok,
            lineInfo.allowSolfege,
            skippedTokens
          );
          if (chordRes !== 'ignore' && chordRes.length > 0) {
            phraseEventIndices.push(events.length);
            events.push({
              id: `evt-${seq++}`,
              beat: currentBeat,
              durationBeats: 1,
              tineIndices: chordRes,
              rawToken: cleanTok,
              phraseIndex,
              noteIndexInPhrase: phraseEventIndices.length - 1,
            });
            currentBeat += 1;
            endedWithExplicitRest = false;
          }
          if (hasTrailingBreath) {
            if (events.length > 0) events[events.length - 1].durationBeats += 0.5;
            currentBeat += 0.5;
          }
          continue;
        }

        // 5. Hyphen-connected quick eighth notes (e.g. "5-5" or "sol-la" or "1'-2'")
        if (cleanTok.includes('-')) {
          const subNotes = cleanTok.split('-').filter(Boolean);
          const stepDur = subNotes.length === 2 ? 0.5 : 1 / Math.max(1, subNotes.length);
          let emittedAny = false;

          for (const sn of subNotes) {
            const res = resolveAtomicNote(sn, lineInfo.allowSolfege);
            if (res.type === 'valid') {
              phraseEventIndices.push(events.length);
              events.push({
                id: `evt-${seq++}`,
                beat: currentBeat,
                durationBeats: stepDur,
                tineIndices: [res.tineIndex],
                rawToken: sn,
                phraseIndex,
                noteIndexInPhrase: phraseEventIndices.length - 1,
              });
              currentBeat += stepDur;
              emittedAny = true;
            } else if (res.type === 'out_of_range') {
              skippedTokens.push(res.token);
            }
          }
          if (emittedAny) endedWithExplicitRest = false;
          if (hasTrailingBreath) {
            if (events.length > 0) events[events.length - 1].durationBeats += 0.5;
            currentBeat += 0.5;
          }
          continue;
        }

        // 6. Standard single note token (e.g. "6", "1'", "C4")
        const singleRes = resolveAtomicNote(cleanTok, lineInfo.allowSolfege);
        if (singleRes.type === 'valid') {
          phraseEventIndices.push(events.length);
          events.push({
            id: `evt-${seq++}`,
            beat: currentBeat,
            durationBeats: 1,
            tineIndices: [singleRes.tineIndex],
            rawToken: cleanTok,
            phraseIndex,
            noteIndexInPhrase: phraseEventIndices.length - 1,
          });
          currentBeat += 1;
          endedWithExplicitRest = false;
          if (hasTrailingBreath) {
            events[events.length - 1].durationBeats += 0.5;
            currentBeat += 0.5;
          }
          continue;
        }

        if (singleRes.type === 'out_of_range') {
          skippedTokens.push(singleRes.token);
          continue;
        }

        // 7. Packed contiguous note string without spaces (e.g. "1'763'3'62'2'1'1'" or "3'3'")
        const unpacked = unpackContiguousNotes(cleanTok);
        if (unpacked && unpacked.length > 0) {
          for (const u of unpacked) {
            const uRes = resolveAtomicNote(u, false);
            if (uRes.type === 'valid') {
              phraseEventIndices.push(events.length);
              events.push({
                id: `evt-${seq++}`,
                beat: currentBeat,
                durationBeats: 1,
                tineIndices: [uRes.tineIndex],
                rawToken: u,
                phraseIndex,
                noteIndexInPhrase: phraseEventIndices.length - 1,
              });
              currentBeat += 1;
              endedWithExplicitRest = false;
            } else if (uRes.type === 'out_of_range') {
              skippedTokens.push(uRes.token);
            }
          }
          if (hasTrailingBreath && events.length > 0) {
            events[events.length - 1].durationBeats += 0.5;
            currentBeat += 0.5;
          }
          continue;
        }
      }

      if (phraseEventIndices.length > 0) {
        // Align lyric syllables 1-to-1 when word count matches note count in this phrase
        const lyricText =
          rep > 0 && combinedLyric ? `${combinedLyric} (lần ${rep + 1})` : combinedLyric;
        if (combinedLyric) {
          const words = combinedLyric.split(/\s+/).filter(Boolean);
          if (words.length === phraseEventIndices.length) {
            phraseEventIndices.forEach((evtIdx, wordIdx) => {
              events[evtIdx].lyricWord = words[wordIdx];
            });
          }
        }

        // Natural end-of-phrase sustain & breath ("Mỗi một dòng là 1 câu hát")
        if (totalNoteLines > 1 && !endedWithExplicitRest) {
          const lastEvtIdx = phraseEventIndices[phraseEventIndices.length - 1];
          events[lastEvtIdx].durationBeats += 1.25;
          currentBeat += 1.25;
        }

        phrases.push({
          index: phraseIndex,
          lyric: lyricText || undefined,
          startBeat: phraseStartBeat,
          endBeat: currentBeat,
          eventIndices: phraseEventIndices,
        });
      }
    }
  }

  const warnings: string[] = [];
  if (skippedTokens.length > 0) {
    const uniqueSkipped = Array.from(new Set(skippedTokens));
    const preview = uniqueSkipped.slice(0, 6).join(', ');
    const more = uniqueSkipped.length > 6 ? ` (+${uniqueSkipped.length - 6})` : '';
    warnings.push(
      `Đã bỏ qua ${skippedTokens.length} nốt ngoài phạm vi 17 phím C trưởng: ${preview}${more}`
    );
  }

  const chordCount = events.filter((e) => e.tineIndices.length > 1).length;
  const noteCount = events.reduce((acc, e) => acc + e.tineIndices.length, 0);

  return {
    events,
    phrases,
    totalBeats: Math.max(
      currentBeat,
      events.length > 0 ? events[events.length - 1].beat + 1 : 0
    ),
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
        typeof data.bpm === 'number' && data.bpm >= 40 && data.bpm <= 240
          ? data.bpm
          : 128;

      let rawTab = '';
      if (typeof data.tabs === 'string') {
        rawTab = data.tabs;
      } else if (typeof data.notation === 'string') {
        rawTab = data.notation;
      } else if (typeof data.notes === 'string') {
        rawTab = data.notes;
      } else if (Array.isArray(data.notes)) {
        rawTab = data.notes.join('\n');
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
        bpm: 128,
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
    bpm: 128,
    rawTab: bodyLines.join('\n').trim(),
  };
}
