const listeners = new Set()
let queued = false

export function onAudioChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Транзакция может изменить лупер, пьесу и запись в одном вызове.
export function notifyAudioChange() {
  if (queued) return
  queued = true
  queueMicrotask(() => {
    queued = false
    listeners.forEach((listener) => listener())
  })
}
