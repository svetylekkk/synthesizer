import { useState } from 'react'
import { audioStore } from './audio-store.js'
import { INITIAL_ARRANGEMENT, PIECE_FORM, PIECE_STEPS, PIECE_TRACKS, SCORE, STEPS_PER_PHRASE } from './score.js'
import { useAudio } from './use-audio.js'

const { actions } = audioStore

const noteLabel = (pad) => (pad.chord ?? pad.label).replace('#', '♯')

function PieceForm({ shown, current, pinned, onSelect }) {
  return (
    <div className="PieceForm" role="group" aria-label="Части пьесы">
      <button
        className="ToggleButton"
        type="button"
        aria-pressed={pinned === null}
        title="Показывать часть, которая сейчас играет"
        onClick={() => onSelect(null)}
      >
        Следить
      </button>
      {PIECE_FORM.map(({ name }, index) => (
        <button
          key={name}
          className="PieceForm__Section"
          type="button"
          aria-current={index === current ? 'step' : undefined}
          aria-pressed={index === shown}
          onClick={() => onSelect(index)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

function PieceGrid({ pattern, selected, current, onSelect }) {
  function moveSelection(event, row, step) {
    const offsets = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }
    const offset = offsets[event.key]
    if (!offset) return
    event.preventDefault()
    const nextRow = Math.max(0, Math.min(PIECE_TRACKS.length - 1, row + offset[0]))
    const nextStep = Math.max(0, Math.min(PIECE_STEPS - 1, step + offset[1]))
    const nextVoice = PIECE_TRACKS[nextRow].voice
    onSelect({ voice: nextVoice, step: nextStep })
    event.currentTarget.closest('.PieceGrid')
      .querySelector(`[data-voice="${nextVoice}"][data-step="${nextStep}"]`).focus()
  }

  return (
    <div className="PieceGrid" role="group" aria-label="Шаги пьесы">
      {PIECE_TRACKS.map(({ voice, name }, row) => (
        <div className={`PieceGrid__Track PieceGrid__Track--${voice}`} key={voice}>
          <span className={`Pill Pill--${voice}`}>{name}</span>
          {pattern[voice].map((note, step) => {
            const active = selected?.voice === voice && selected.step === step
            const label = note === null ? 'Пауза' : noteLabel(SCORE.voices[voice][note])
            return (
              <button
                key={step}
                type="button"
                className="PieceGrid__Step"
                data-voice={voice}
                data-step={step}
                data-note={note !== null}
                data-phrase-start={step % STEPS_PER_PHRASE === 0}
                tabIndex={active || (!selected && row === 0 && step === 0) ? 0 : -1}
                aria-label={`${name}, шаг ${step + 1}, ${label}`}
                aria-current={step === current ? 'step' : undefined}
                aria-pressed={active}
                onClick={() => onSelect({ voice, step })}
                onKeyDown={(event) => moveSelection(event, row, step)}
              >
                {note === null ? '·' : label}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

export function PieceWorkspace({ recording }) {
  const [view, setView] = useState('piece')
  const [selected, setSelected] = useState(null)
  const [pinnedSection, setPinnedSection] = useState(null)
  const { playing, starting, autoDay, section, step, arrangement, startError } = useAudio((state) => state.piece)
  const shown = pinnedSection ?? section ?? 0
  const pattern = arrangement[shown]
  const selection = selected?.section === shown ? selected : null
  const track = PIECE_TRACKS.find(({ voice }) => voice === selection?.voice)
  const currentNote = selection ? pattern[selection.voice][selection.step] : null

  function editNote(event) {
    const value = event.target.value
    actions.setNote(shown, selection.voice, selection.step, value === '' ? null : Number(value))
  }

  function selectCell(cell) {
    setSelected({ ...cell, section: shown })
    if (playing && pinnedSection === null) setPinnedSection(shown)
  }

  return (
    <section className="PieceWorkspace" aria-label="Пьеса и запись">
      <div className="PieceWorkspace__Toolbar">
        <div className="Segmented" role="group" aria-label="Вид нижней панели">
          <button className="Segmented__Option" type="button" aria-pressed={view === 'piece'} onClick={() => setView('piece')}>«Один день»</button>
          <button className="Segmented__Option" type="button" aria-pressed={view === 'take'} onClick={() => setView('take')}>Запись сета</button>
        </div>
        <button className="PieceWorkspace__Play" type="button" disabled={starting} onClick={actions.togglePiece}>
          {playing ? '■ Остановить пьесу' : '▶ Играть пьесу'}
        </button>
        {view === 'piece' && (
          <>
            <button className="ToggleButton" type="button" aria-pressed={autoDay} onClick={() => actions.setAutoDay(!autoDay)}>
              Автосолнце
            </button>
            <button
              className="PieceWorkspace__Reset"
              type="button"
              disabled={arrangement === INITIAL_ARRANGEMENT}
              title="Вернуть исходные ноты всей пьесы"
              onClick={actions.resetPattern}
            >
              Исходные ноты
            </button>
            <label className="PieceWorkspace__Note">
              <span>{track ? `${track.name} · шаг ${selection.step + 1}` : 'Выбери шаг'}</span>
              <select aria-label="Нота шага" value={currentNote ?? ''} disabled={!selection} onChange={editNote}>
                <option value="">Пауза</option>
                {selection && SCORE.voices[selection.voice].map((pad, index) => (
                  <option key={pad.key} value={index}>{noteLabel(pad)}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {startError && <span role="alert">Звук не запустился. Попробуй ещё раз.</span>}
      </div>
      {view === 'piece' ? (
        <div className="PieceWorkspace__Score">
          <PieceForm shown={shown} current={section} pinned={pinnedSection} onSelect={setPinnedSection} />
          <PieceGrid
            pattern={pattern}
            selected={selection}
            current={shown === section ? step : null}
            onSelect={selectCell}
          />
        </div>
      ) : recording}
    </section>
  )
}
