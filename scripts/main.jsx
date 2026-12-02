import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { audioStore } from './audio-store.js'
import { updateMeters } from './components.js'
import { LayerControls, LoopStrip, Tempo, Transport } from './performance.jsx'
import { PieceWorkspace } from './piece-editor.jsx'
import { createVoiceEffects, MasterStrip, skyColor, Sun, Timeline } from './scene.js'
import { PIECE_TRACKS, SCORE } from './score.js'
import { useAudio } from './use-audio.js'
import { VOICE_PANELS } from './voices.js'

const { actions, parameter, visuals } = audioStore
const stage = document.getElementById('Stage')
const sun = Sun({ readWaveform: visuals.waveform, onChange: actions.moveSun })
const master = MasterStrip({ parameter, readMeter: visuals.meter })
const timeline = Timeline({
  take: visuals.take,
  lanes: PIECE_TRACKS.map((lane) => ({ ...lane, rows: SCORE.voices[lane.voice].length, height: 25 }))
})

// Canvas, пэды и крутилки сохраняют собственные обработчики.
const InstrumentMount = memo(function InstrumentMount({ node }) {
  const container = useRef(null)
  useLayoutEffect(() => {
    container.current.append(node)
    return () => node.remove()
  }, [node])
  return <div className="InstrumentMount" ref={container} />
})

function VoicePanel({ panel }) {
  const { voice, tag, chain } = panel
  const muted = useAudio((state) => state.parameters[`${voice}.channel.mute`])
  const [effects] = useState(() => createVoiceEffects({ voice, chain, parameter }))
  return (
    <section className={`VoicePanel VoicePanel--${voice}${muted ? ' is-muted' : ''}`} data-param={voice}>
      <header className="VoicePanel__Header">
        <span className="Pill">{tag}</span>
        <LayerControls voice={voice} />
      </header>
      <InstrumentMount node={visuals.garden(voice)} />
      <InstrumentMount node={effects} />
    </section>
  )
}

function DayStrip() {
  const current = useAudio((state) => state.day)
  return (
    <section className="DayStrip" data-param="day">
      <span className="Pill Pill--light">время суток</span>
      <div className="DayStrip__Buttons">
        {SCORE.day.map(({ name }, index) => {
          const phase = index / SCORE.day.length
          return (
            <button
              key={name}
              type="button"
              className="DayStrip__Button"
              aria-pressed={name === current}
              style={{ '--sky': skyColor(phase) }}
              onClick={() => actions.glideDay(phase)}
            >
              {name}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function useSceneAnimation() {
  useEffect(() => {
    let frameId
    function frame() {
      const { phase, name } = visuals.day()
      sun.draw(phase, name)
      if (timeline.root.isConnected) timeline.draw()
      updateMeters()
      frameId = requestAnimationFrame(frame)
    }

    frameId = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(frameId)
  }, [])
}

function App() {
  const bpm = useAudio((state) => state.bpm)
  const [drops, wind, hearts, stars] = VOICE_PANELS

  useSceneAnimation()
  useEffect(() => actions.bindKeyboard(), [])
  useLayoutEffect(() => {
    stage.style.setProperty('--beat', `${60 / bpm}s`)
  }, [bpm])
  useLayoutEffect(() => {
    function fitStage() {
      stage.style.setProperty('--scale', Math.min(innerWidth / 1440, innerHeight / 810))
    }
    fitStage()
    window.addEventListener('resize', fitStage)
    return () => window.removeEventListener('resize', fitStage)
  }, [])

  return (
    <>
      <header className="StageHeader">
        <LoopStrip />
        <Transport />
        <Tempo />
      </header>
      <div className="StageMain">
        <VoicePanel panel={drops} />
        <div className="StageCenter">
          <InstrumentMount node={sun.root} />
          <DayStrip />
          <InstrumentMount node={master} />
        </div>
        <VoicePanel panel={wind} />
        <VoicePanel panel={hearts} />
        <VoicePanel panel={stars} />
      </div>
      <PieceWorkspace recording={<InstrumentMount node={timeline.root} />} />
    </>
  )
}

createRoot(stage).render(<App />)
