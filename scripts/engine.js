import * as Tone from 'tone'
import { createPluckedVoice } from './plucked-string.js'
import { SCORE } from './score.js'

const transport = Tone.getTransport()

/* ==========================================================================
   Звуковой движок.
   Каждый голос: Synth → своя цепочка эффектов → свой Channel (громкость,
   панорама, mute) → Presence (громкость голоса в этот час суток).
   Голоса разведены по стерео.

   drops  (A) Капли   Струна   → Filter → Drive → Compressor → Chorus → Tremolo → PingPongDelay → Reverb
   wind   (B) Ветер   Synth     → AutoFilter → Chorus → Reverb
   hearts (C) Сердце  MonoSynth → Distortion → Filter → Compressor
   stars  (D) Звёзды  FMSynth   → Vibrato → FeedbackDelay → Phaser
   Все голоса → Day: Light (low-pass) → Air (reverb) → Master →
   выход + осциллограф + L/R-метры + Recorder

   Способ игры (play): 'hold' — звучит, пока держишь;
   'loop' — пока держишь, повторяется ритмический рисунок в темпе.
   ========================================================================== */

export const Engine = (() => {
  transport.bpm.value = SCORE.bpm

  const master = new Tone.Channel({ volume: -4 }).toDestination()
  const waveform = new Tone.Waveform(512)
  const recorder = new Tone.Recorder()
  const split = new Tone.Split()
  const meters = {
    left: new Tone.Meter({ smoothing: 0.85 }),
    right: new Tone.Meter({ smoothing: 0.85 })
  }
  master.fan(waveform, recorder, split)
  split.connect(meters.left, 0, 0)
  split.connect(meters.right, 1, 0)

  // Слой времени суток — общий для всех голосов
  const day = {
    light: new Tone.Filter({ type: 'lowpass', frequency: 18000, rolloff: -12 }),
    air: new Tone.Reverb({ decay: 5, wet: 0.1 })
  }
  day.light.chain(day.air, master)

  // Модуляция перед эхом обрывает прямой сигнал, оставляя отражения.
  const tremolo = new Tone.Tremolo({
    frequency: SCORE.bpm / 20,
    type: 'square',
    depth: 0.72,
    spread: 0,
    wet: 0.38
  }).start()

  function setTempo(bpm) {
    transport.bpm.value = bpm
    tremolo.frequency.rampTo(bpm / 20, 0.08)
  }

  function createVoice({ synth, effects, pan, volume = -6, play = 'hold', loop }) {
    const channel = new Tone.Channel({ volume, pan })
    const presence = new Tone.Gain(1)
    synth.chain(...Object.values(effects), channel, presence, day.light)
    return { synth, effects, channel, presence, play, loop }
  }

  const voices = {
    drops: createVoice({
      pan: -0.18,
      volume: -4,
      synth: createPluckedVoice(SCORE.voices.drops.flatMap(({ notes }) => notes), -6),
      effects: {
        filter: new Tone.Filter({ type: 'lowpass', frequency: 3920, Q: 0.72 }),
        drive: new Tone.Distortion({ distortion: 0.14, wet: 0.18 }),
        compressor: new Tone.Compressor({ threshold: -22, ratio: 2.35, attack: 0.018, release: 0.24 }),
        chorus: new Tone.Chorus({ frequency: 0.38, delayTime: 5.6, depth: 0.36, wet: 0.26 }).start(),
        tremolo,
        delay: new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.46, wet: 0.34 }),
        reverb: new Tone.Reverb({ decay: 5.6, wet: 0.39 })
      }
    }),

    wind: createVoice({
      pan: 0.36,
      volume: -10,
      synth: new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fattriangle', count: 3, spread: 14 },
        envelope: { attack: 0.22, decay: 0.65, sustain: 0.65, release: 1.9 },
        volume: -8
      }),
      effects: {
        autoFilter: new Tone.AutoFilter({
          frequency: 0.14,
          baseFrequency: 760,
          octaves: 1.7,
          depth: 0.28
        }).start(),
        chorus: new Tone.Chorus({ frequency: 0.52, delayTime: 5, depth: 0.51, wet: 0.43 }).start(),
        reverb: new Tone.Reverb({ decay: 6.2, wet: 0.47 })
      }
    }),

    hearts: createVoice({
      pan: -0.08,
      volume: -8,
      play: 'loop',
      // «тук-тук» на каждую четверть
      loop: { steps: ([note]) => [note, note, null, null], subdivision: '16n', length: '16n' },
      synth: new Tone.PolySynth(Tone.MonoSynth, {
        oscillator: { type: 'triangle' },
        filter: { type: 'lowpass', Q: 0.8, rolloff: -24 },
        envelope: { attack: 0.012, decay: 0.24, sustain: 0.30, release: 0.31 },
        filterEnvelope: { attack: 0.015, decay: 0.22, sustain: 0.25, release: 0.33, baseFrequency: 95, octaves: 1.85 },
        volume: -12
      }),
      effects: {
        distortion: new Tone.Distortion({ distortion: 0.14, wet: 0.18 }),
        filter: new Tone.Filter({ type: 'lowpass', frequency: 640, Q: 0.75 }),
        compressor: new Tone.Compressor({ threshold: -26, ratio: 3 })
      }
    }),

    stars: createVoice({
      pan: 0.29,
      volume: -9,
      play: 'loop',
      // арпеджио вверх-вниз шестнадцатыми
      loop: { steps: (notes) => [...notes, ...notes.slice(1, -1).reverse()], subdivision: '16n', length: '32n' },
      synth: new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 2,
        modulationIndex: 0.68,
        oscillator: { type: 'sine' },
        modulation: { type: 'sine' },
        envelope: { attack: 0.012, decay: 0.28, sustain: 0.12, release: 0.52 },
        modulationEnvelope: { attack: 0.005, decay: 0.18, sustain: 0.08, release: 0.27 },
        volume: -15
      }),
      effects: {
        vibrato: new Tone.Vibrato({ frequency: 3.7, depth: 0.045 }),
        delay: new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0.37, wet: 0.33 }),
        phaser: new Tone.Phaser({ frequency: 0.36, octaves: 2, baseFrequency: 950, wet: 0.22 })
      }
    })
  }

  // Фаза суток 0…1 → плавное смешивание двух соседних состояний из SCORE.day
  function setDay(phase) {
    const n = SCORE.day.length
    const p = (((phase % 1) + 1) % 1) * n
    const from = SCORE.day[Math.floor(p)]
    const to = SCORE.day[(Math.floor(p) + 1) % n]
    const t = p - Math.floor(p)
    const mix = (a, b) => a + (b - a) * t
    day.light.frequency.rampTo(Math.exp(mix(Math.log(from.light), Math.log(to.light))), 0.05)
    day.air.wet.rampTo(mix(from.air, to.air), 0.05)
    for (const voice in voices) {
      voices[voice].presence.gain.rampTo(mix(from.presence[voice], to.presence[voice]), 0.05)
    }
    return SCORE.day[Math.round(p) % n]
  }

  /* Каждая прозвучавшая нота сообщается слушателю (лупер её записывает):
     onHit(voice, index, notes, time, duration). Ноты «держащих» голосов
     сообщаются при отпускании, ноты циклов — на каждом шаге. */
  let onHit = () => {}
  const heldSince = {} // 'drops:3' → время нажатия

  // Цикл стартует с ближайшей доли сетки — первой нотой рисунка, поэтому
  // даже короткое касание звучит, а рисунок остаётся в темпе.
  const loops = {} // 'stars:2' → { sequence, startTick }

  function attack(voice, index, notes) {
    const v = voices[voice]
    const id = `${voice}:${index}`
    if (v.play === 'hold') {
      heldSince[id] = Tone.now()
      return v.synth.triggerAttack(notes)
    }
    if (transport.state !== 'started') transport.start()
    const { steps, subdivision, length } = v.loop
    const startTick = transport.getTicksAtTime(transport.nextSubdivision(subdivision))
    const sequence = new Tone.Sequence(
      (time, note) => {
        if (!note) return
        v.synth.triggerAttackRelease(note, length, time)
        onHit(voice, index, [note], time, Tone.Time(length).toSeconds())
      },
      steps(notes),
      subdivision
    ).start(`${startTick}i`)
    loops[id] = { sequence, startTick }
  }

  function release(voice, index, notes) {
    const v = voices[voice]
    const id = `${voice}:${index}`
    if (v.play === 'hold') {
      v.synth.triggerRelease(notes)
      onHit(voice, index, notes, heldSince[id], Tone.now() - heldSince[id])
      delete heldSince[id]
      return
    }
    if (!loops[id]) return
    const { sequence, startTick } = loops[id]
    delete loops[id]
    // не обрываем раньше первой ноты
    sequence.stop(`${Math.max(transport.ticks, startTick + 1)}i`)
    setTimeout(() => sequence.dispose(), 1000)
  }

  // Сыграть готовую ноту в заданное время — так звучат лупы и повтор записи
  function play(voice, notes, duration, time, { velocity = 1, release } = {}) {
    const { synth } = voices[voice]
    if (voice === 'drops') return synth.triggerAttackRelease(notes, duration, time, velocity, release)
    return synth.triggerAttackRelease(notes, duration, time, velocity)
  }

  return {
    master,
    voices,
    waveform,
    recorder,
    meters,
    attack,
    release,
    play,
    setDay,
    setTempo,
    listen: (fn) => (onHit = fn)
  }
})()
