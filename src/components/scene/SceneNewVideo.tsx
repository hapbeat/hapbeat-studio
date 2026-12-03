import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { useI18n } from '@/i18n/I18nProvider'
import { useSceneStore } from '@/stores/sceneStore'
import { projectNameFrom } from '@/utils/sceneNewVideo'
import { useScene } from './sceneContext'
import '@/components/display/LedConfigModal.css'

/** Whether 「動画から新規作成」 is open (the project menu and the empty video panel open it). */
export const useSceneNewVideo = create<{ open: boolean; video: File | null; show: (open: boolean, video?: File | null) => void; setVideo: (video: File | null) => void }>(set => ({
  open: false, video: null,
  show: (open, video = null) => set({ open, video }),
  setVideo: video => set({ video }),
}))
/** A dropped file that is a video (by type or extension). */
export const isVideoFile = (f: File) => f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm)$/i.test(f.name)

/**
 * 「動画から新規作成」 (DEC-119, B1): a video file and the folder to make the project in, each picked by its own click (a
 * picker needs one), then 「作成」 makes `<folder>/<project name>/` (scene-recording section 3.7 item 6) and opens it.
 */
export function SceneNewVideoDialog() {
  const { t } = useI18n()
  const { confirmDiscard } = useScene()
  const open = useSceneNewVideo(s => s.open)
  const busy = useSceneStore(s => s.busy)
  const video = useSceneNewVideo(s => s.video), setVideo = useSceneNewVideo.getState().setVideo
  const [parent, setParent] = useState<FileSystemDirectoryHandle | null>(null)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  if (!open) return null
  const close = () => { useSceneNewVideo.getState().show(false); setParent(null); setError(null) }
  const pickPlace = async () => {
    try { setParent(await window.showDirectoryPicker({ id: 'hapbeat-scene-new', mode: 'readwrite' })); setError(null) }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) setError(e instanceof Error ? e.message : String(e)) }
  }
  const make = async () => {
    if (!video || !parent) return
    if (useSceneStore.getState().dirty && !await confirmDiscard()) return
    if (await useSceneStore.getState().createFromVideo(video, parent)) close()
    else setError(useSceneStore.getState().log.slice(-1)[0] ?? '')
  }
  return createPortal(<>
    <div className="modal-overlay" onClick={close} />
    <div className="led-config-modal is-narrow scene-new-video" role="dialog" aria-modal="true" aria-label={t('scene.newVideo.title')}>
      <div className="modal-header">
        <h3>{t('scene.newVideo.title')}</h3>
        <button type="button" className="modal-close" onClick={close} aria-label={t('common.close')}>x</button>
      </div>
      <div className="modal-body">
        <p className="scene-dim">{t('scene.newVideo.intro')}</p>
        <input ref={input} type="file" accept="video/*,.mp4,.m4v,.mov,.webm" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setVideo(f); setError(null) } }} />
        <div className="scene-new-video-row">
          <span className="scene-new-video-label">{t('scene.newVideo.video')}</span>
          <span className="scene-new-video-value">{video?.name ?? t('scene.newVideo.none')}</span>
          <button type="button" className="toolbar-btn" onClick={() => input.current?.click()}>{t('scene.newVideo.choose')}</button>
        </div>
        <div className="scene-new-video-row">
          <span className="scene-new-video-label">{t('scene.newVideo.place')}</span>
          <span className="scene-new-video-value">{parent?.name ?? t('scene.newVideo.none')}</span>
          <button type="button" className="toolbar-btn" disabled={!('showDirectoryPicker' in window)} onClick={() => void pickPlace()}>{t('scene.newVideo.choose')}</button>
        </div>
        <div className="scene-dim scene-new-video-folder">{video && parent ? t('scene.newVideo.folder', { name: `${parent.name}/${projectNameFrom(video.name, new Date())}/` }) : ''}</div>
        {error && <div className="scene-dirty">{error}</div>}
        <div className="scene-new-video-actions">
          <button type="button" className="toolbar-btn" onClick={close}>{t('common.cancel')}</button>
          <button type="button" className="toolbar-btn primary" disabled={!video || !parent || busy} onClick={() => void make()}>{t('scene.newVideo.create')}</button>
        </div>
      </div>
    </div>
  </>, document.body)
}
