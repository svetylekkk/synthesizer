import * as Tone from 'tone'

// Струна Карплуса — Стронга: короткий щипок, который повторяется в
// линии задержки. Усреднение быстрее гасит высокие гармоники.
export function renderPluckedString(frequency, sampleRate) {
  const samples = new Float32Array(Math.round(2.8 * sampleRate))
  const period = sampleRate / frequency
  const delay = period - 0.5 // учитываем фазовую задержку усреднения
  const wholeDelay = Math.floor(delay)
  const fraction = delay - wholeDelay
  const attackLength = wholeDelay + 2
  const pickOffset = Math.round(period * 0.22)
  const pickupOffset = Math.round(period * 0.13)
  const damping = 0.09 ** (1 / (1.85 * frequency))

  let seed = Math.imul(Math.round(frequency * 10), 0x9e3779b1)
  const noise = Float32Array.from({ length: attackLength }, () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 0x80000000 - 1
  })

  let sum = 0
  for (let i = 0; i < attackLength; i++) {
    const angle = (i / period) * 2 * Math.PI
    const pick = noise[i] - noise[(i + attackLength - pickOffset) % attackLength]
    samples[i] = 0.50 * Math.sin(angle) + 0.19 * Math.sin(2 * angle) + 0.085 * Math.sin(3 * angle) + 0.22 * pick
    sum += samples[i]
  }

  const mean = sum / attackLength
  let peak = 0
  for (let i = 0; i < attackLength; i++) {
    samples[i] -= mean
    peak = Math.max(peak, Math.abs(samples[i]))
  }

  for (let i = attackLength; i < samples.length; i++) {
    const read = i - wholeDelay
    const first = samples[read] * (1 - fraction) + samples[read - 1] * fraction
    const second = samples[read - 1] * (1 - fraction) + samples[read - 2] * fraction
    samples[i] = (first + second) * 0.5 * damping
  }

  const scale = 0.71 / peak
  const tail = sampleRate * 0.12
  // Сдвинутая копия меняет соотношение гармоник как у звукоснимателя.
  // Идём с конца, чтобы для каждого отсчёта читать исходную струну.
  for (let i = samples.length - 1; i >= 0; i--) {
    const pickup = samples[i] - 0.24 * (samples[i - pickupOffset] ?? 0)
    samples[i] = pickup * scale * Math.min(1, (samples.length - 1 - i) / tail)
  }
  return samples
}

export function createPluckedVoice(notes, volume) {
  const { sampleRate } = Tone.getContext()
  const output = new Tone.Volume(volume)
  const buffers = new Map(notes.map((note) => [
    note,
    Tone.ToneAudioBuffer.fromArray(renderPluckedString(Tone.Frequency(note).toFrequency(), sampleRate))
  ]))
  const held = new Map()

  function strike(note, time, duration, velocity = 1, release = 0.46) {
    const source = new Tone.ToneBufferSource({
      url: buffers.get(note),
      fadeIn: 0.003,
      fadeOut: release,
      onended: (ended) => {
        if (held.get(note) === ended) held.delete(note)
        ended.dispose()
      }
    }).connect(output)
    return source.start(time, 0, duration, velocity)
  }

  return {
    chain: (...nodes) => output.chain(...nodes),
    triggerAttack(notes, time = Tone.now()) {
      for (const note of notes) held.set(note, strike(note, time))
    },
    triggerRelease(notes, time = Tone.now()) {
      for (const note of notes) {
        held.get(note)?.stop(time)
        held.delete(note)
      }
    },
    triggerAttackRelease(notes, duration, time = Tone.now(), velocity, release) {
      for (const note of notes) strike(note, time, duration, velocity, release)
    }
  }
}
