import * as Tone from 'tone'
import { notifyAudioChange } from './audio-events.js'
import { easeInOut, instrument } from './instrument.js'
import { Looper } from './looper.js'
import { INITIAL_ARRANGEMENT, PIECE_FORM, PIECE_PICKING, PIECE_STEPS, SCORE, STEPS_PER_PHRASE } from './score.js'
import { Take } from './take.js'

const transport = Tone.getTransport()

let arrangement = INITIAL_ARRANGEMENT
let run = null
let starting = false
let autoDay = true

function playCell(voice, index, time, stepTicks, step, energy) {
  const { notes } = SCORE.voices[voice][index]
  const stepSeconds = Tone.Ticks(stepTicks).toSeconds()
  const play = (pitches, { offset = 0, length, velocity, release }) => {
    instrument.playHit(voice, {
      index,
      notes: pitches,
      length: Math.round(stepTicks * length),
      velocity: Math.min(1, velocity * energy),
      release
    }, time + stepSeconds * offset)
  }

  if (voice === 'drops') {
    for (const [offset, length, velocity, release] of PIECE_PICKING[step]) {
      play(notes, { offset, length, velocity, release })
    }
  } else if (voice === 'wind') {
    notes.forEach((pitch, i) => play([pitch], { offset: i * 0.055, length: 2.85, velocity: 0.63 - i * 0.04 }))
  } else if (voice === 'hearts') {
    play(notes, { length: 0.95, velocity: 0.45 })
  } else if (voice === 'stars') {
    play([notes[1]], { offset: 0.21, length: 0.36, velocity: 0.50 })
    play([notes.at(-1)], { offset: 0.66, length: 0.31, velocity: 0.36 })
  }
}

function playStep(time, position) {
  const currentRun = run
  if (!currentRun || Take.state === 'playing') return
  const section = Math.floor(position / PIECE_STEPS)
  const step = position % PIECE_STEPS
  const { energy: [from, to], sun } = PIECE_FORM[section]

  if (autoDay && step % STEPS_PER_PHRASE === 0) {
    const target = sun[step / STEPS_PER_PHRASE]
    const duration = Tone.Ticks(currentRun.stepTicks * STEPS_PER_PHRASE).toSeconds() * 1000
    Tone.getDraw().schedule(() => {
      if (run === currentRun && autoDay && Take.state !== 'playing') {
        instrument.glideDay(target, duration)
      }
    }, time)
  }

  const energy = from + (to - from) * easeInOut(step / (PIECE_STEPS - 1))
  for (const [voice, track] of Object.entries(arrangement[section])) {
    const note = track[step]
    if (note !== null) playCell(voice, note, time, currentRun.stepTicks, step, energy)
  }
}

async function start() {
  if (run || starting) return
  starting = true
  notifyAudioChange()
  try {
    await Tone.start()
    const grid = Looper.joinPieceGrid(PIECE_STEPS)
    const stepTicks = grid.length / PIECE_STEPS
    const positions = PIECE_FORM.length * PIECE_STEPS
    const totalTicks = grid.length * PIECE_FORM.length
    const events = Array.from({ length: positions }, (_, position) => [`${position * stepTicks}i`, position])
    const part = new Tone.Part(playStep, events)
    run = { start: grid.start, part, stepTicks, totalTicks }
    part.loop = true
    part.loopEnd = `${totalTicks}i`
    part.start(`${grid.start}i`)
  } catch (error) {
    stop()
    throw error
  } finally {
    starting = false
    notifyAudioChange()
  }
}

function stop() {
  if (run && autoDay) instrument.cancelDayGlide()
  run?.part.dispose()
  run = null
  Looper.leavePieceGrid()
  notifyAudioChange()
}

function status() {
  const elapsed = run ? transport.ticks - run.start : -1
  const position = elapsed < 0 ? null : Math.floor((elapsed % run.totalTicks) / run.stepTicks)
  return {
    playing: run !== null,
    starting,
    autoDay,
    section: position === null ? null : Math.floor(position / PIECE_STEPS),
    step: position === null ? null : position % PIECE_STEPS
  }
}

function setNote(section, voice, step, note) {
  const pattern = arrangement[section]
  if (pattern[voice][step] === note) return
  const next = Object.freeze({
    ...pattern,
    [voice]: Object.freeze(pattern[voice].with(step, note))
  })
  arrangement = Object.freeze(arrangement.with(section, next))
  notifyAudioChange()
}

export const Piece = {
  start,
  stop,
  status,
  setNote,
  setAutoDay(value) {
    autoDay = value
    if (!value && run) instrument.cancelDayGlide()
    notifyAudioChange()
  },
  get playing() { return run !== null },
  get arrangement() { return arrangement },
  reset() {
    arrangement = INITIAL_ARRANGEMENT
    notifyAudioChange()
  }
}
