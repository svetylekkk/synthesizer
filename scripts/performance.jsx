import { audioStore } from './audio-store.js'
import { cls, format } from './components.js'
import { useAudio } from './use-audio.js'

const { actions } = audioStore

export function LoopStrip() {
  const { bars, locked, canManage, paused, metronome, beat } = useAudio((state) => state.loop)
  const total = bars * 4
  const counting = beat != null && beat < 0
  const current = beat == null ? null : ((beat % total) + total) % total

  return (
    <div className="LoopStrip" data-param="looper">
      <span className="LoopStrip__Name">круг</span>
      <div className="Segmented" data-param="looper.bars" title="Длина круга в тактах" role="group" aria-label="Длина круга в тактах">
        {[2, 4, 8].map((length) => (
          <button
            key={length}
            type="button"
            className="Segmented__Option"
            aria-pressed={bars === length}
            disabled={locked}
            onClick={() => actions.setBars(length)}
          >
            {length}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="ToggleButton"
        data-param="looper.metronome"
        aria-label="Метроном"
        aria-pressed={metronome}
        onClick={actions.toggleMetronome}
      >
        ♩
      </button>
      <div className="LoopStrip__Beats" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={[
              'LoopStrip__Beat',
              i % 4 === 0 && 'is-bar',
              !counting && current === i && 'is-current',
              counting && i >= 4 + beat && i < 4 && 'is-counting'
            ].filter(Boolean).join(' ')}
          />
        ))}
      </div>
      <button
        type="button"
        className="LoopStrip__Button"
        title={paused ? 'Продолжить воспроизведение лупов' : 'Пауза лупов'}
        disabled={!canManage}
        onClick={actions.toggleLoops}
      >
        {paused ? '▶' : '❚❚'}
      </button>
      <button type="button" className="LoopStrip__Button" title="Стереть все слои" disabled={!canManage} onClick={actions.clearLoops}>
        ✕
      </button>
    </div>
  )
}

export function LayerControls({ voice }) {
  const { state, layers, progress } = useAudio((snapshot) => snapshot.layers[voice])
  const empty = layers === 0 && state === 'idle'
  return (
    <div className="LayerControls" data-param={voice + '.layers'}>
      <button
        type="button"
        className="LayerControls__Record"
        title="Записать круг этого голоса (Shift + клавиша голоса)"
        data-state={state}
        style={{ '--progress': progress }}
        onClick={() => actions.recordLayer(voice)}
      >
        <span className="LayerControls__Dot" />
        <span className="LayerControls__Count">{layers || ''}</span>
      </button>
      <button type="button" className="LayerControls__Button" title="Отменить последний слой" disabled={empty} onClick={() => actions.undoLayer(voice)}>
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 3 2 6l3 3" />
          <path d="M2 6h7a4 4 0 0 1 0 8H7" />
        </svg>
      </button>
      <button type="button" className="LayerControls__Button" title="Стереть все слои голоса" disabled={empty} onClick={() => actions.clearVoice(voice)}>
        ✕
      </button>
    </div>
  )
}

function TransportButton({ name, icon, modifier, active, ...props }) {
  return (
    <button type="button" className={cls('Button', modifier) + (active ? ' is-active' : '')} {...props}>
      <span className="Button__Icon" aria-hidden="true">{icon}</span>
      <span className="Button__Name">{name}</span>
    </button>
  )
}

export function Transport() {
  const { state, hasNotes, hasAudio, clock } = useAudio((snapshot) => snapshot.take)
  const recording = state === 'recording'
  return (
    <nav className="Transport" aria-label="Запись и воспроизведение">
      <TransportButton name="запись" icon="●" modifier="record" active={recording} title="Записать всю пьесу (R)" onClick={actions.toggleRecord} />
      <TransportButton name="слушать" icon="▶" active={state === 'playing'} title="Слушать запись (Space)" disabled={!hasNotes || recording} onClick={actions.togglePlayback} />
      <TransportButton name="стоп" icon="■" disabled={state === 'idle'} onClick={actions.stopTake} />
      <span className="Transport__Time">{format.time(clock)}</span>
      <TransportButton name="аудио" icon="↓" disabled={!hasAudio} onClick={actions.downloadTake} />
      <TransportButton name="заново" icon="↺" disabled={!hasNotes || state !== 'idle'} onClick={actions.clearTake} />
    </nav>
  )
}

export function Tempo() {
  const bpm = useAudio((state) => state.bpm)
  return (
    <div className="Stepper" data-param="transport.bpm">
      <span className="Stepper__Name">темп</span>
      <button className="Stepper__Button" type="button" aria-label="Уменьшить темп" disabled={bpm === 60} onClick={() => actions.setTempo(bpm - 1)}>−</button>
      <span className="Stepper__Value">{bpm}</span>
      <button className="Stepper__Button" type="button" aria-label="Увеличить темп" disabled={bpm === 160} onClick={() => actions.setTempo(bpm + 1)}>+</button>
    </div>
  )
}
