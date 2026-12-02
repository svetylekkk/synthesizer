/* ==========================================================================
   Партитура сада — музыкальный материал инструмента.
   Тональный центр — си минор, темп 80 BPM.
   Каждый пэд: notes — что звучит, key — клавиша (физическая, работает
   в любой раскладке), label — подпись.
   ========================================================================== */

export const PIECE_TRACKS = [
  { voice: 'drops', name: 'капли', color: '#e2295a' },
  { voice: 'wind', name: 'ветер', color: '#5f72e4' },
  { voice: 'hearts', name: 'сердце', color: '#f06bb4' },
  { voice: 'stars', name: 'звёзды', color: '#8b6cf0' }
]

export const SCORE = {
  bpm: 80,
  // Время суток: солнце плавно переводит сад между этими состояниями.
  // light — яркость (частота общего low-pass), air — сколько общего зала,
  // presence — насколько слышен каждый голос в этот час.
  day: [
    { name: 'рассвет', light: 6000, air: 0.21, presence: { drops: 1, wind: 0.88, hearts: 0.5, stars: 0.58 } },
    { name: 'полдень', light: 11500, air: 0.13, presence: { drops: 1, wind: 0.77, hearts: 0.88, stars: 0.67 } },
    { name: 'закат', light: 4700, air: 0.29, presence: { drops: 0.94, wind: 0.84, hearts: 0.75, stars: 0.8 } },
    { name: 'ночь', light: 2200, air: 0.42, presence: { drops: 0.82, wind: 0.7, hearts: 0.5, stars: 0.95 } }
  ],
  voices: {
    // A · капли — ноты пентатоники си минор / ре мажор
    drops: [
      { notes: ['D4'], key: 'a', label: 'D4' },
      { notes: ['E4'], key: 's', label: 'E4' },
      { notes: ['F#4'], key: 'd', label: 'F#4' },
      { notes: ['A4'], key: 'f', label: 'A4' },
      { notes: ['B4'], key: 'g', label: 'B4' },
      { notes: ['D5'], key: 'h', label: 'D5' },
      { notes: ['E5'], key: 'j', label: 'E5' },
      { notes: ['F#5'], key: 'k', label: 'F#5' }
    ],
    // B · ветер — аккорды «времени суток»
    wind: [
      { notes: ['D3', 'A3', 'E4', 'F#4'], key: 'z', label: 'рассвет', chord: 'Dadd9' },
      { notes: ['B2', 'F#3', 'A3', 'D4'], key: 'x', label: 'тень', chord: 'Bm7' },
      { notes: ['G2', 'D3', 'F#3', 'B3'], key: 'c', label: 'полдень', chord: 'Gmaj7' },
      { notes: ['A2', 'E3', 'A3', 'D4'], key: 'v', label: 'закат', chord: 'Asus4' }
    ],
    // C · сердце — бас пульсом «тук-тук» в темпе, корни тех же аккордов
    hearts: [
      { notes: ['D2'], key: '1', label: 'D' },
      { notes: ['B1'], key: '2', label: 'Bm' },
      { notes: ['G1'], key: '3', label: 'G' },
      { notes: ['A1'], key: '4', label: 'A' }
    ],
    // D · звёзды — арпеджио по аккорду, пока держишь
    stars: [
      { notes: ['D5', 'F#5', 'A5', 'D6'], key: '7', label: 'D' },
      { notes: ['B4', 'D5', 'F#5', 'B5'], key: '8', label: 'Bm' },
      { notes: ['G4', 'B4', 'D5', 'G5'], key: '9', label: 'G' },
      { notes: ['A4', 'D5', 'E5', 'A5'], key: '0', label: 'Asus4' }
    ]
  }
}

export const STEPS_PER_PHRASE = 4
export const PIECE_STEPS = SCORE.day.length * STEPS_PER_PHRASE

// В каждой части один круг. Числа обозначают пэды, пустые места — паузы.
function makeSection(name, energy, sun, notes) {
  const pattern = Object.freeze(Object.fromEntries(PIECE_TRACKS.map(({ voice }, index) => {
    const track = Array(PIECE_STEPS).fill(null)
    for (const [step, pad] of Object.entries(notes[index])) track[Number(step) - 1] = pad
    return [voice, Object.freeze(track)]
  })))
  return { name, energy, sun, pattern }
}

export const PIECE_FORM = [
  makeSection('Вступление', [0.61, 0.78], [0.02, 0.06, 0.12, 0.18], [
    { 1: 2, 4: 1, 5: 2, 7: 0, 9: 2, 11: 4, 13: 0, 15: 1 },
    { 1: 1, 9: 0, 13: 1 },
    {},
    { 14: 1 }
  ]),
  makeSection('Развитие', [0.78, 0.94], [0.21, 0.25, 0.30, 0.36], [
    { 1: 2, 3: 4, 4: 1, 5: 2, 7: 0, 8: 3, 9: 2, 11: 4, 12: 1, 13: 3, 14: 2, 15: 1 },
    { 1: 1, 5: 2, 9: 0, 13: 3 },
    { 5: 2, 9: 0 },
    { 8: 2, 12: 0, 15: 3 }
  ]),
  makeSection('Бридж', [0.94, 0.71], [0.40, 0.44, 0.49, 0.55], [
    { 2: 1, 4: 0, 7: 3, 8: 2, 10: 1, 12: 0, 13: 3, 16: 1 },
    { 1: 2, 5: 3, 9: 2, 13: 3 },
    { 1: 2 },
    { 6: 3, 10: 2, 14: 3 }
  ]),
  makeSection('Кульминация', [0.71, 1.1], [0.59, 0.65, 0.71, 0.77], [
    { 1: 5, 2: 2, 3: 4, 4: 5, 5: 7, 7: 5, 8: 4, 9: 6, 10: 3, 11: 5, 12: 2, 13: 7, 14: 5, 15: 6, 16: 3 },
    { 1: 1, 5: 2, 9: 0, 13: 3 },
    { 1: 1, 4: 1, 5: 2, 8: 2, 9: 0, 12: 0, 13: 3 },
    { 2: 1, 4: 1, 6: 2, 8: 2, 10: 0, 12: 0, 14: 3, 15: 3 }
  ]),
  makeSection('Финал', [1.1, 0.61], [0.81, 0.86, 0.92, 1], [
    { 1: 5, 3: 3, 4: 2, 5: 2, 8: 0, 10: 4, 12: 0 },
    { 1: 0, 5: 2, 9: 1 },
    { 1: 0 },
    { 3: 0, 7: 2, 11: 1 }
  ])
]

export const INITIAL_ARRANGEMENT = Object.freeze(PIECE_FORM.map(({ pattern }) => pattern))

// [смещение и длина в долях шага, сила атаки, отпускание в секундах].
const open = [[0, 0.50, 0.93, 0.26], [0.68, 0.13, 0.46, 0.075]]
const soft = [[0.16, 0.52, 0.70, 0.30]]
const cut = [[0.06, 0.13, 0.84, 0.06], [0.42, 0.12, 0.60, 0.055], [0.73, 0.11, 0.42, 0.065]]
const ring = [[0, 0.77, 0.68, 0.40]]

export const PIECE_PICKING = [
  open, soft, cut, ring,
  open, ring, soft, cut,
  open, soft, cut, ring,
  soft, cut, ring, soft
]
