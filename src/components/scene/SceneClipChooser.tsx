import { useEffect, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { useSceneStore } from '@/stores/sceneStore'
import { clipsForCue, routeClips, type CueRoute, type CueTable } from '@/utils/sceneCueTable'
import { RATE } from '@/utils/sceneHaptics'
import { fetchSampleWav, loadSampleIndex, oneShotsByCategory, sampleClipGain, sampleClipName, type SampleMeta } from '@/utils/sceneSamples'
import { useScene } from './sceneContext'

/** Decoded samples for ▶ (mono 16 kHz), per sample id, for the page. */
const previews = new Map<string, Promise<Float32Array>>()
function samplePcm(m: SampleMeta): Promise<Float32Array> {
  let p = previews.get(m.id)
  if (!p) {
    p = fetchSampleWav(import.meta.env.BASE_URL, m).then(buf => new OfflineAudioContext(1, 1, RATE).decodeAudioData(buf)).then(b => {
      const out = new Float32Array(b.length)
      for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < b.length; i++) out[i] += d[i] / b.numberOfChannels }
      return out
    })
    p.catch(() => previews.delete(m.id))
    previews.set(m.id, p)
  }
  return p
}

/**
 * 「触覚の選択」 (A1・A2): the clips the event's route `route` may play — the project's one-shots and Studio's sample
 * library by category — each with ▶ (sent to the route's Hapbeats now) and a click that makes it the route's only ★
 * (the former ★ stay as alternates). `route` may be past the last route: the first choice makes the route.
 */
export function SceneClipChooser({ table, eventKey, cue, route, r, onClose }: { table: CueTable; eventKey: string; cue: string; route: number; r: CueRoute | undefined; onClose: () => void }) {
  const { t } = useI18n()
  const { runtime } = useScene()
  const [index, setIndex] = useState<SampleMeta[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => { loadSampleIndex(import.meta.env.BASE_URL).then(setIndex, e => setError(e instanceof Error ? e.message : String(e))) }, [])
  const at = r?.at ?? 'pos_neck', gain = r?.gain ?? 1
  const starred = r ? routeClips(r) : []
  const project = clipsForCue(table, cue)
  const groups = index ? oneShotsByCategory(index) : []
  const choose = (clip: string) => { useSceneStore.getState().chooseClip(eventKey, route, clip) }
  const chooseSample = async (m: SampleMeta) => {
    setBusy(m.id); setError(null)
    try { await useSceneStore.getState().chooseSample(eventKey, route, m) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(null) }
  }
  const play = (clip: string) => { runtime.audio(); runtime.testRoute({ clip, at, gain }) }
  const playSample = async (m: SampleMeta) => { try { runtime.testPcm(await samplePcm(m), at, sampleClipGain(m) * gain) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } }
  const row = (key: string, label: string, on: boolean, onPlay: () => void, onPick: () => void, note?: string) =>
    <li key={key} className={`scene-chooser-row ${on ? 'on' : ''}`}>
      <button type="button" className="scene-icon-btn" title={t('scene.chooser.play')} aria-label={t('scene.chooser.play')} onClick={ev => { ev.currentTarget.blur(); onPlay() }}>▶</button>
      <button type="button" className="scene-chooser-pick" disabled={busy !== null} title={t('scene.chooser.pickHint')} onClick={ev => { ev.currentTarget.blur(); onPick() }}>
        <span className="scene-chooser-mark" aria-hidden="true">{on ? '★' : ''}</span>{label}{note && <span className="scene-dim"> {note}</span>}
      </button>
    </li>
  return <div className="scene-chooser" role="dialog" aria-label={t('scene.chooser.title')}>
    <div className="scene-row"><b className="scene-grow">{t('scene.chooser.title')}</b>
      <button type="button" className="scene-icon-btn" onClick={onClose}>{t('common.close')}</button></div>
    <div className="scene-dim">{t('scene.chooser.hint')}</div>
    {error && <div className="scene-dirty">{error}</div>}
    <details open>
      <summary>{t('scene.chooser.project', { count: project.length })}</summary>
      <ul className="scene-chooser-list">{project.map(c => row(c, c, starred.includes(c), () => play(c), () => choose(c)))}</ul>
    </details>
    {!index && !error && <div className="scene-dim">{t('scene.chooser.loading')}</div>}
    {groups.map(g => <details key={g.category}>
      <summary>{t('scene.chooser.library', { category: g.category, count: g.samples.length })}</summary>
      <ul className="scene-chooser-list">{g.samples.map(m => {
        const name = sampleClipName(m)
        return row(m.id, m.name, starred.includes(name), () => void playSample(m), () => void chooseSample(m), `${(m.duration_ms / 1000).toFixed(2)} s`)
      })}</ul>
    </details>)}
  </div>
}
