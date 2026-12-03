import { useSceneStore } from '@/stores/sceneStore'
import { useSceneStrength } from '@/stores/sceneStrength'
import { isVideoProject } from '@/utils/sceneData'

/**
 * The timeline's and the 「発生」 panel's firing authoring in a video project (DEC-119): the store writes viewer-data.json,
 * this keeps the selection on the result. The strength undo steps name firings by their index, which an added or removed
 * firing shifts: they are dropped (the before-edit version keeps the state before the first change).
 */
const canAuthor = () => { const s = useSceneStore.getState(); return !!s.table && isVideoProject(s.lib) }
const fresh = (selected: Iterable<number>) => useSceneStrength.setState({ selected: new Set(selected), undo: [], redo: [], dragRatio: null, dragDt: null })

/** A firing at replay time `t` (of the picked event, else 「トン」), selected. */
export async function addFiringNow(t: number): Promise<void> {
  if (!canAuthor()) return
  const i = await useSceneStore.getState().addFiringAt(t)
  if (i !== null) fresh([i])
}

/** The selected firings taken out. */
export async function removeSelectedFirings(): Promise<boolean> {
  const selected = [...useSceneStrength.getState().selected]
  if (!canAuthor() || !selected.length) return false
  await useSceneStore.getState().removeFiringsAt(selected)
  fresh([])
  return true
}

/** The selected firings made firings of the event `name` (they stay selected). */
export async function retargetSelectedFirings(name: string): Promise<void> {
  const selected = [...useSceneStrength.getState().selected]
  if (!canAuthor() || !selected.length) return
  await useSceneStore.getState().retargetFiringsAt(selected, name)
  fresh(selected)
}
