import * as Tone from 'tone'
import { notifyAudioChange } from './audio-events.js'
import { bindPadInput } from './components.js'
import { Engine } from './engine.js'
import { Looper } from './looper.js'
import { SCORE } from './score.js'
import { Take } from './take.js'
import { VOICE_PANELS } from './voices.js'

const pads = SCORE.voices
const gardens = Object.fromEntries(
  VOICE_PANELS.map(({ voice, garden }) => [voice, garden(pads[voice])])
)
const held = new Set() // 'drops:3', 'stars:0' — что звучит сейчас

function press(voice, index, { fromTake = false } = {}) {
  const id = `${voice}:${index}`
  if (held.has(id)) return
  held.add(id)
  Tone.start()
  Engine.attack(voice, index, pads[voice][index].notes)
  gardens[voice].setActive(index, true)
  if (!fromTake) Take.log(voice, index, 'on')
}

function lift(voice, index, { fromTake = false } = {}) {
  const id = `${voice}:${index}`
  if (!held.has(id)) return
  held.delete(id)
  Engine.release(voice, index, pads[voice][index].notes)
  gardens[voice].setActive(index, false)
  if (!fromTake) Take.log(voice, index, 'off')
}

function releaseAll() {
  held.forEach((id) => {
    const [voice, index] = id.split(':')
    lift(voice, +index, { fromTake: true })
  })
}

/* ---------- Время суток ---------- */

let dayPhase = 0 // 0 рассвет · .25 полдень · .5 закат · .75 ночь
let dayName = SCORE.day[0].name
let glide = null
export const easeInOut = (t) => t * t * (3 - 2 * t)

function cancelDayGlide() {
  cancelAnimationFrame(glide)
  glide = null
}

function setDay(phase, { fromTake = false } = {}) {
  dayPhase = phase
  const next = Engine.setDay(phase).name
  if (next !== dayName) {
    dayName = next
    notifyAudioChange()
  }
  if (!fromTake) Take.log('day', 0, 'set', { value: phase })
}

// Плавный переход солнца к нужному часу по короткой дуге
function glideDay(to, duration = 1200) {
  cancelDayGlide()
  const from = dayPhase
  const delta = ((to - from + 1.5) % 1) - 0.5
  const start = performance.now()
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration)
    const eased = easeInOut(t)
    setDay((from + delta * eased + 1) % 1)
    glide = t < 1 ? requestAnimationFrame(step) : null
  }
  glide = requestAnimationFrame(step)
}

/* ---------- Лупер ---------- */

// Движок сообщает о каждой ноте — лупер забирает её в записываемый слой
Engine.listen(Looper.capture)

// Нота из слоя: звучит, отзывается в саду и попадает в запись пьесы
function playHit(voice, hit, time) {
  const { index, notes, length, velocity, release } = hit
  const duration = Tone.Ticks(length).toSeconds()
  Engine.play(voice, notes, duration, time, { velocity, release })
  Take.log(voice, index, 'hit', { notes, duration, velocity, release }, time - Tone.now())
  Tone.getDraw().schedule(() => gardens[voice].echo(index, duration * 1000), time)
}
Looper.listen(playHit)

async function recordLayer(voice) {
  await Tone.start()
  Looper.record(voice)
}

/* ---------- Запись пьесы ---------- */

// Пока звучит запись пьесы, лупы молчат — они уже есть внутри неё
let loopsWerePaused = false

async function stopTake() {
  const wasPlaying = Take.state === 'playing'
  await Take.stop()
  if (wasPlaying) endPlayback()
}

function endPlayback() {
  releaseAll()
  Looper.setPaused(loopsWerePaused)
}

async function toggleRecord() {
  if (Take.state === 'recording') return stopTake()
  await stopTake()
  await Tone.start()
  Take.record()
  // запись помнит, в каком часу суток она началась
  Take.log('day', 0, 'set', { value: dayPhase })
}

async function togglePlay() {
  if (Take.state === 'playing') return stopTake()
  if (Take.state === 'recording') await stopTake()
  if (!Take.hasNotes()) return
  await Tone.start()
  cancelDayGlide()
  loopsWerePaused = Looper.paused
  Looper.setPaused(true)
  Take.play({
    onEvent: (e) => {
      if (e.voice === 'day') return setDay(e.value, { fromTake: true })
      if (e.type === 'hit') {
        Engine.play(e.voice, e.notes, e.duration, undefined, { velocity: e.velocity, release: e.release })
        return gardens[e.voice].echo(e.index, e.duration * 1000)
      }
      ;(e.type === 'on' ? press : lift)(e.voice, e.index, { fromTake: true })
    },
    onEnd: endPlayback
  })
}

const keyCode = (key) => (/\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`)
const keymap = new Map(
  Object.entries(pads).flatMap(([voice, list]) => list.map((pad, i) => [keyCode(pad.key), [voice, i]]))
)

function keyDown(e) {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.target.closest?.('input, select, textarea, [contenteditable="true"]')) return
  if (e.code === 'Space' && !e.target.closest?.('button')) {
    e.preventDefault()
    togglePlay()
  } else if (e.code === 'KeyR') {
    toggleRecord()
  } else if (keymap.has(e.code)) {
    const [voice, index] = keymap.get(e.code)
    // Shift + клавиша голоса — записать круг этого голоса
    e.shiftKey ? recordLayer(voice) : press(voice, index)
  }
}

function keyUp(e) {
  if (keymap.has(e.code)) lift(...keymap.get(e.code))
}

for (const [voice, garden] of Object.entries(gardens)) {
  bindPadInput(garden.root, {
    onDown: (index) => press(voice, index),
    onUp: (index) => lift(voice, index)
  })
}

function bindKeyboard() {
  window.addEventListener('keydown', keyDown)
  window.addEventListener('keyup', keyUp)
  return () => {
    window.removeEventListener('keydown', keyDown)
    window.removeEventListener('keyup', keyUp)
    releaseAll()
  }
}

function moveSun(phase) {
  cancelDayGlide()
  setDay(phase)
}

setDay(dayPhase, { fromTake: true })

export const instrument = {
  gardens,
  bindKeyboard,
  moveSun,
  glideDay,
  cancelDayGlide,
  playHit,
  recordLayer,
  toggleRecord,
  togglePlay,
  stopTake,
  day: () => ({ phase: dayPhase, name: dayName })
}
