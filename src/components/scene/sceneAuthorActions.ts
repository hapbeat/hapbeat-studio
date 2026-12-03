import { useSceneStore } from '@/stores/sceneStore'
import { UNDO_LIMIT, useSceneStrength } from '@/stores/sceneStrength'
import type { AuthorStep } from '@/utils/sceneAuthoring'
import { isVideoProject } from '@/utils/sceneData'

/**
 * The timeline's and the 「発生」 panel's firing authoring in a video project (DEC-119): the store writes viewer-data.json,
 * this keeps the selection on the result and puts each change on the Scene's undo stack (Ctrl+Z / Ctrl+Shift+Z), with
 * the strength edits: steps are undone in order, so the firing indices the older steps name hold again when reached.
 */
const canAuthor = () => { const s = useSceneStore.getState(); return !!s.table && isVideoProject(s.lib) }
const done = (step: AuthorStep, selected: Iterable<number>) => useSceneStrength.setState(st => ({
  selected: new Set(selected), dragRatio: null, dragDt: null,
  undo: [...st.undo.slice(-(UNDO_LIMIT - 1)), { kind: 'recording', ...step }], redo: [],
}))

/** A firing at replay time `t` (of the picked event, else 「トン」), selected. */
export async function addFiringNow(t: number): Promise<void> {
  if (!canAuthor()) return
  const r = await useSceneStore.getState().addFiringAt(t)
  if (r) done(r.step, [r.index])
}

/** A copy of each selected firing a little later (Ctrl+D), the copies selected. */
export async function duplicateSelectedFirings(): Promise<boolean> {
  const selected = [...useSceneStrength.getState().selected]
  if (!canAuthor() || !selected.length) return false
  const r = await useSceneStore.getState().duplicateFiringsAt(selected)
  if (r) done(r.step, r.indices)
  return true
}

/** The selected firings taken out. */
export async function removeSelectedFirings(): Promise<boolean> {
  const selected = [...useSceneStrength.getState().selected]
  if (!canAuthor() || !selected.length) return false
  const step = await useSceneStore.getState().removeFiringsAt(selected)
  if (step) done(step, [])
  return true
}

/** The selected firings made firings of the event `name` (they stay selected). */
export async function retargetSelectedFirings(name: string): Promise<void> {
  const selected = [...useSceneStrength.getState().selected]
  if (!canAuthor() || !selected.length) return
  const step = await useSceneStore.getState().retargetFiringsAt(selected, name)
  if (step) done(step, selected)
}
