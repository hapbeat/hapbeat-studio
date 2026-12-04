import { useSceneStore } from '@/stores/sceneStore'
import { useWaveformStore } from '@/stores/waveformStore'
import { useEventStore } from '@/stores/eventStore'
import { openMaterialForAdjust } from '@/components/waveform/eventEditing'
import { documentMessage } from '@/i18n/messages'

/** The editor folder a video project gets when no editor folder is set: `editor/` in the project (no picker, no question). */
export const PROJECT_EDITOR_DIR = 'editor'

/**
 * Scene 「切る・調整」 (a video project's haptic clip `clip` of event `key`): the clip opens in the editor as an adjusted
 * material (eventEditing.openMaterialForAdjust: the effects — Trim, fade … — render back to the project's WAV, the
 * original kept), and the editor tab comes forward with its waveform and effects. Pending Scene edits are saved first
 * (a sample just added is a WAV still to write). The editor folder is the one set, else the project's `editor/`.
 * Call from a click (a remembered folder may ask for permission).
 */
export async function adjustClipInEditor(key: string, clip: string): Promise<void> {
  const scene = useSceneStore.getState()
  if (!scene.root || !scene.lib) throw new Error(documentMessage('scene.noProject'))
  if (scene.dirty) await scene.save()
  if (useSceneStore.getState().dirty) throw new Error(documentMessage('scene.chooser.adjustUnsaved'))
  const editor = useWaveformStore.getState()
  if (!await editor.ensureFolder()) {
    const dir = await scene.root.getDirectoryHandle(PROJECT_EDITOR_DIR, { create: true })
    if (!await editor.adoptMadeFolder(dir)) throw new Error(useWaveformStore.getState().error ?? documentMessage('scene.chooser.adjustNoFolder'))
  }
  await openMaterialForAdjust(key, 'haptic', clip)
  useEventStore.getState().showAdjust()
}
