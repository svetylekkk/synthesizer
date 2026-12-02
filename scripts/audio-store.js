import { Param, Signal } from 'tone'
import { notifyAudioChange, onAudioChange } from './audio-events.js'
import { Engine } from './engine.js'
import { instrument } from './instrument.js'
import { Looper } from './looper.js'
import { Piece } from './piece.js'
import { SCORE } from './score.js'
import { Take } from './take.js'
import { VOICE_PANELS } from './voices.js'

const voices = Object.keys(SCORE.voices)
const bindings = new Map()

function registerParameter(path, node, prop) {
  const control = node[prop]
  const [target, property] = control instanceof Param || control instanceof Signal
    ? [control, 'value']
    : [node, prop]
  bindings.set(path, { target, property })
}

for (const { voice, chain } of VOICE_PANELS) {
  const { channel, effects } = Engine.voices[voice]
  for (const { effect, knobs } of chain) {
    for (const { prop } of knobs) {
      registerParameter(`${voice}.${effect}.${prop}`, effects[effect], prop)
    }
  }
  for (const prop of ['mute', 'volume', 'pan']) {
    registerParameter(`${voice}.channel.${prop}`, channel, prop)
  }
}
registerParameter('master.volume', Engine.master, 'volume')

let parameters = Object.freeze(Object.fromEntries(
  [...bindings].map(([path, { target, property }]) => [path, target[property]])
))
let bpm = SCORE.bpm
let startError = false

function setParameter(path, value) {
  const binding = bindings.get(path)
  if (!binding || Object.is(parameters[path], value)) return
  const { target, property } = binding
  target[property] = value
  parameters = Object.freeze({ ...parameters, [path]: target[property] })
  notifyAudioChange()
}

function setTempo(value) {
  if (!Number.isFinite(value)) return
  const next = Math.min(160, Math.max(60, Math.round(value)))
  if (bpm === next) return
  Engine.setTempo(next)
  bpm = next
  notifyAudioChange()
}

function changeDay(phase, apply) {
  if (Piece.playing) Piece.setAutoDay(false)
  apply(phase)
}

async function togglePiece() {
  startError = false
  if (Piece.playing) {
    Piece.stop()
    return
  }
  try {
    await Piece.start()
  } catch (error) {
    console.error(error)
    startError = true
    notifyAudioChange()
  }
}

function reuse(previous, next) {
  if (previous && Object.keys(next).every((key) => Object.is(previous[key], next[key]))) return previous
  return Object.freeze(next)
}

function readSnapshot(previous) {
  const loop = reuse(previous?.loop, {
    bars: Looper.bars,
    locked: Looper.locked,
    canManage: Looper.locked && (!Piece.playing || Looper.hasRecordingOrLayers),
    paused: Looper.paused,
    metronome: Looper.metronome,
    beat: Looper.position()?.beat ?? null
  })

  const layers = reuse(previous?.layers, Object.fromEntries(voices.map((voice) => [
    voice,
    reuse(previous?.layers[voice], Looper.status(voice))
  ])))

  const piece = reuse(previous?.piece, { ...Piece.status(), arrangement: Piece.arrangement, startError })
  const playbackTime = Take.state === 'playing' ? Take.position() : Take.length()
  const take = reuse(previous?.take, {
    state: Take.state,
    hasNotes: Take.hasNotes(),
    hasAudio: Take.hasAudio(),
    clock: Math.floor(playbackTime * 10) / 10
  })

  return reuse(previous, { bpm, day: instrument.day().name, loop, layers, piece, take, parameters })
}

const subscribers = new Set()
let snapshot = readSnapshot()
let frame = null
let lastTick = -Infinity

function update() {
  const next = readSnapshot(snapshot)
  if (next === snapshot) return
  snapshot = next
  subscribers.forEach((listener) => listener())
}

function syncClock() {
  // Только позиции в музыке зависят от хода часов, остальные данные
  // обновляются по событиям звукового движка и командам интерфейса.
  const ticking = subscribers.size > 0 && (snapshot.loop.locked || snapshot.take.state !== 'idle')
  if (ticking && frame === null) frame = requestAnimationFrame(tick)
  if (!ticking && frame !== null) {
    cancelAnimationFrame(frame)
    frame = null
  }
}

function tick(now) {
  frame = null
  if (now - lastTick >= 32) {
    lastTick = now
    update()
  }
  syncClock()
}

onAudioChange(() => {
  update()
  syncClock()
})

export const audioStore = {
  getSnapshot: () => snapshot,
  subscribe(listener) {
    subscribers.add(listener)
    syncClock()
    return () => {
      subscribers.delete(listener)
      syncClock()
    }
  },
  actions: {
    setTempo,
    setBars: Looper.setBars,
    toggleMetronome: () => Looper.setMetronome(!Looper.metronome),
    toggleLoops: () => Looper.setPaused(!Looper.paused),
    clearLoops: Looper.clearAll,
    recordLayer: instrument.recordLayer,
    undoLayer: Looper.undo,
    clearVoice: Looper.clearVoice,
    toggleRecord: instrument.toggleRecord,
    togglePlayback: instrument.togglePlay,
    stopTake: instrument.stopTake,
    clearTake: Take.clear,
    downloadTake: Take.download,
    togglePiece,
    setNote: Piece.setNote,
    resetPattern: Piece.reset,
    setAutoDay: Piece.setAutoDay,
    glideDay: (phase) => changeDay(phase, instrument.glideDay),
    moveSun: (phase) => changeDay(phase, instrument.moveSun),
    bindKeyboard: instrument.bindKeyboard
  },
  parameter(path) {
    return {
      get: () => parameters[path],
      set: (value) => setParameter(path, value)
    }
  },
  visuals: {
    garden: (voice) => instrument.gardens[voice].root,
    day: instrument.day,
    waveform: () => Engine.waveform.getValue(),
    meter: (side) => Engine.meters[side].getValue(),
    take: {
      get state() { return Take.state },
      length: Take.length,
      hasNotes: Take.hasNotes,
      notes: Take.notes,
      dayChanges: Take.dayChanges,
      position: Take.position
    }
  }
}
