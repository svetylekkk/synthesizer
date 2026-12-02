import { useSyncExternalStore } from 'react'
import { audioStore } from './audio-store.js'

export function useAudio(select) {
  return useSyncExternalStore(audioStore.subscribe, () => select(audioStore.getSnapshot()))
}
