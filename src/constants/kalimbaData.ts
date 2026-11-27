export type NotationFormat = 'letter' | 'number';

export interface TineSpec {
  /** Physical index from left to right (0..16) */
  index: number;
  /** Standard scientific pitch name, e.g., C4, D6 */
  letter: string;
  /** Kalimba numbered notation with degree dots, e.g., 1, 2°, 3°° */
  numberLabel: string;
  /** Scale degree 1..7 */
  degree: number;
  /** Octave shift above C4..B4 (0, 1, or 2) */
  octaveShift: 0 | 1 | 2;
  /** Fundamental frequency in Hz (A4 = 440Hz) */
  frequency: number;
  /** Relative physical length percentage (43..100) */
  lengthPercent: number;
  /** Physical KeyboardEvent.code mapping */
  keyCode: string;
  /** Human-readable shortcut key label */
  keyLabel: string;
  /** Hand ergonomics zone */
  hand: 'left' | 'center' | 'right';
  /** Subtle tuning reference tint on traditional 17-key kalimbas */
  isMarkedTine: boolean;
}

/**
 * Exact 17-key C Major Kalimba layout from Left to Right:
 * D6 - B5 - G5 - E5 - C5 - A4 - F4 - D4 - [C4] - E4 - G4 - B4 - D5 - F5 - A5 - C6 - E6
 */
export const KALIMBA_TINES: TineSpec[] = [
  {
    index: 0,
    letter: 'D6',
    numberLabel: '2°°',
    degree: 2,
    octaveShift: 2,
    frequency: 1174.66,
    lengthPercent: 46,
    keyCode: 'KeyQ',
    keyLabel: 'Q',
    hand: 'left',
    isMarkedTine: false,
  },
  {
    index: 1,
    letter: 'B5',
    numberLabel: '7°',
    degree: 7,
    octaveShift: 1,
    frequency: 987.77,
    lengthPercent: 52,
    keyCode: 'KeyA',
    keyLabel: 'A',
    hand: 'left',
    isMarkedTine: true,
  },
  {
    index: 2,
    letter: 'G5',
    numberLabel: '5°',
    degree: 5,
    octaveShift: 1,
    frequency: 783.99,
    lengthPercent: 58,
    keyCode: 'KeyW',
    keyLabel: 'W',
    hand: 'left',
    isMarkedTine: false,
  },
  {
    index: 3,
    letter: 'E5',
    numberLabel: '3°',
    degree: 3,
    octaveShift: 1,
    frequency: 659.25,
    lengthPercent: 64,
    keyCode: 'KeyS',
    keyLabel: 'S',
    hand: 'left',
    isMarkedTine: true,
  },
  {
    index: 4,
    letter: 'C5',
    numberLabel: '1°',
    degree: 1,
    octaveShift: 1,
    frequency: 523.25,
    lengthPercent: 70,
    keyCode: 'KeyE',
    keyLabel: 'E',
    hand: 'left',
    isMarkedTine: false,
  },
  {
    index: 5,
    letter: 'A4',
    numberLabel: '6',
    degree: 6,
    octaveShift: 0,
    frequency: 440.0,
    lengthPercent: 76,
    keyCode: 'KeyD',
    keyLabel: 'D',
    hand: 'left',
    isMarkedTine: true,
  },
  {
    index: 6,
    letter: 'F4',
    numberLabel: '4',
    degree: 4,
    octaveShift: 0,
    frequency: 349.23,
    lengthPercent: 83,
    keyCode: 'KeyR',
    keyLabel: 'R',
    hand: 'left',
    isMarkedTine: false,
  },
  {
    index: 7,
    letter: 'D4',
    numberLabel: '2',
    degree: 2,
    octaveShift: 0,
    frequency: 293.66,
    lengthPercent: 91,
    keyCode: 'KeyF',
    keyLabel: 'F',
    hand: 'left',
    isMarkedTine: false,
  },
  {
    index: 8,
    letter: 'C4',
    numberLabel: '1',
    degree: 1,
    octaveShift: 0,
    frequency: 261.63,
    lengthPercent: 100,
    keyCode: 'KeyG',
    keyLabel: 'G',
    hand: 'center',
    isMarkedTine: true,
  },
  {
    index: 9,
    letter: 'E4',
    numberLabel: '3',
    degree: 3,
    octaveShift: 0,
    frequency: 329.63,
    lengthPercent: 87,
    keyCode: 'KeyH',
    keyLabel: 'H',
    hand: 'right',
    isMarkedTine: false,
  },
  {
    index: 10,
    letter: 'G4',
    numberLabel: '5',
    degree: 5,
    octaveShift: 0,
    frequency: 392.0,
    lengthPercent: 79.5,
    keyCode: 'KeyU',
    keyLabel: 'U',
    hand: 'right',
    isMarkedTine: false,
  },
  {
    index: 11,
    letter: 'B4',
    numberLabel: '7',
    degree: 7,
    octaveShift: 0,
    frequency: 493.88,
    lengthPercent: 73,
    keyCode: 'KeyJ',
    keyLabel: 'J',
    hand: 'right',
    isMarkedTine: true,
  },
  {
    index: 12,
    letter: 'D5',
    numberLabel: '2°',
    degree: 2,
    octaveShift: 1,
    frequency: 587.33,
    lengthPercent: 67,
    keyCode: 'KeyI',
    keyLabel: 'I',
    hand: 'right',
    isMarkedTine: false,
  },
  {
    index: 13,
    letter: 'F5',
    numberLabel: '4°',
    degree: 4,
    octaveShift: 1,
    frequency: 698.46,
    lengthPercent: 61,
    keyCode: 'KeyK',
    keyLabel: 'K',
    hand: 'right',
    isMarkedTine: true,
  },
  {
    index: 14,
    letter: 'A5',
    numberLabel: '6°',
    degree: 6,
    octaveShift: 1,
    frequency: 880.0,
    lengthPercent: 55,
    keyCode: 'KeyO',
    keyLabel: 'O',
    hand: 'right',
    isMarkedTine: false,
  },
  {
    index: 15,
    letter: 'C6',
    numberLabel: '1°°',
    degree: 1,
    octaveShift: 2,
    frequency: 1046.5,
    lengthPercent: 49,
    keyCode: 'KeyL',
    keyLabel: 'L',
    hand: 'right',
    isMarkedTine: true,
  },
  {
    index: 16,
    letter: 'E6',
    numberLabel: '3°°',
    degree: 3,
    octaveShift: 2,
    frequency: 1318.51,
    lengthPercent: 43,
    keyCode: 'KeyP',
    keyLabel: 'P',
    hand: 'right',
    isMarkedTine: false,
  },
];

export const KEYCODE_TO_TINE_INDEX: Record<string, number> = Object.fromEntries(
  KALIMBA_TINES.map((t) => [t.keyCode, t.index])
);

export const LETTER_TO_TINE_INDEX: Record<string, number> = Object.fromEntries(
  KALIMBA_TINES.map((t) => [t.letter, t.index])
);

export const NUMBER_KEY_TO_TINE_INDEX: Record<string, number> = Object.fromEntries(
  KALIMBA_TINES.map((t) => [`${t.degree}:${t.octaveShift}`, t.index])
);

export interface SongPreset {
  id: string;
  title: string;
  subtitle?: string;
  bpm: number;
  rawTab: string;
  isPreset?: boolean;
  createdAt: number;
}

export const BUILTIN_SONGS: SongPreset[] = [
  {
    id: 'preset-twinkle',
    title: 'Twinkle Twinkle Little Star',
    subtitle: ' Chia theo từng câu chuẩn nhịp & hợp âm',
    bpm: 104,
    isPreset: true,
    createdAt: 1,
    rawTab: `Twinkle twinkle little star
(1 1') 1' 5' 5' (4 6') 6' (1 5') -
How I wonder what you are
(4 4') 4' (1 3') 3' (5 2') 2' (1 3 1') -
Up above the world so high
(5 5') 5' (4 4') 4' (1 3') 3' (5 2') -
Like a diamond in the sky
(5 5') 5' (4 4') 4' (1 3') 3' (5 2') -
Twinkle twinkle little star
(1 1') 1' 5' 5' (4 6') 6' (1 5') -
How I wonder what you are
(4 4') 4' (1 3') 3' (5 2') 2' (1 5 1') -`,
  },
  {
    id: 'preset-happy-birthday',
    title: 'Happy Birthday',
    subtitle: 'Chuẩn phách lấy đà 3/4 & hòa âm êm tai',
    bpm: 108,
    isPreset: true,
    createdAt: 2,
    rawTab: `Happy birthday to you
5-5 (4 6) (1 5) 1' (5 7) -
Happy birthday to you
5-5 (5 2') 5 2' (1 3 1') -
Happy birthday dear friend
5-5 (1 5') 3' (4 1') 7 6 -
Happy birthday to you
4'-4' (1 3') 1' (5 2') (1 3 5 1') -`,
  },
  {
    id: 'preset-noi-nay-co-anh',
    title: 'Nơi Này Có Anh (Sơn Tùng M-TP)',
    subtitle: 'Từng dòng ứng với 1 câu hát kèm lời',
    bpm: 136,
    isPreset: true,
    createdAt: 3,
    rawTab: `Em là ai từ đâu bước đến nơi đây dịu dàng chân phương
6 5 6 1' 2' 3' 3' 2' 1' 7 7 1' 1'
Em là ai tựa như ánh nắng ban mai ngọt ngào trong sương
6 5 6 1' 2' 3' 3' 2' 1' 7 7 1' 1'
Ngắm em thật lâu con tim anh yếu mềm
1' 7 6 2' 7 7 1' 2' 5 -
Đắm say từ phút đó từng giây trôi yêu thêm
1' 7 6 3' 3' 6 2' 2' 1' 1'`,
  },
];
