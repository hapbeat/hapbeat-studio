import { useEffect, useState, type ReactNode } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { useSceneStore } from '@/stores/sceneStore'
import { clipsForCue, routeAlternates, routeClips, type CueRoute, type CueTable } from '@/utils/sceneCueTable'
import { RATE } from '@/utils/sceneHaptics'
import { fetchSampleWav, loadSampleIndex, oneShotsByCategory, sampleClipGain, sampleClipName, type SampleMeta } from '@/utils/sceneSamples'
import { stableOrder } from '@/utils/stableOrder'
import { useScene } from './sceneContext'
import { adjustClipInEditor } from './sceneEditorBridge'

/** Decoded samples for a try (mono 16 kHz), per sample id, for the page. */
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
 * The order the rows of 「このイベントの触覚」 are shown in, per project folder + event + route, for the page. The cue
 * table lists the clip that plays first and the earlier choices after it, so its order changes with every 「使用」; the
 * rows must not (owner 2026-12-05: a list never moves its rows by itself). A project opened again starts from the
 * table's order.
 */
const shownOrders = new Map<string, string[]>()

/**
 * 「触覚」 of an event in a video project (A1・A2, one place): the clips the event's route `route` has — the one that
 * plays (★) and the earlier choices — then the project's other clips and Studio's sample library by category. A click
 * on a name only tries it (sent to the route's Hapbeats); 「追加」 makes it the clip that plays (it goes last in the list
 * above, the former stays where it is; 「使用」 brings one back without moving a row), 「外す」 drops one, 「調整」 opens
 * it in the editor (Trim etc.; the result is written back to the project's WAV). `route` may be past the last route:
 * the first 「追加」 makes the route.
 */
export function SceneClipChooser({ table, eventKey, cue, route, r, onRemove }: { table: CueTable; eventKey: string; cue: string; route: number; r: CueRoute | undefined; onRemove: (clip: string) => void }) {
  const { t } = useI18n()
  const { runtime } = useScene()
  const [index, setIndex] = useState<SampleMeta[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const folder = useSceneStore(s => s.root?.name ?? '')
  useEffect(() => { loadSampleIndex(import.meta.env.BASE_URL).then(setIndex, e => setError(e instanceof Error ? e.message : String(e))) }, [])
  const at = r?.at ?? 'pos_neck', gain = r?.gain ?? 1
  const starred = r ? routeClips(r) : [], earlier = r ? routeAlternates(r) : []
  const used = [...starred, ...earlier]
  // the rows' order: see shownOrders (set while rendering: the same input gives the same order)
  const orderKey = `${folder}|${eventKey}|${route}`
  const shown = stableOrder(shownOrders.get(orderKey), used)
  shownOrders.set(orderKey, shown)
  const project = clipsForCue(table, cue).filter(c => !used.includes(c))
  const groups = index ? oneShotsByCategory(index) : []
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  const choose = (clip: string) => { setError(null); useSceneStore.getState().chooseClip(eventKey, route, clip) }
  const chooseSample = async (m: SampleMeta) => {
    setBusy(m.id); setError(null)
    try { await useSceneStore.getState().chooseSample(eventKey, route, m) } catch (e) { fail(e) } finally { setBusy(null) }
  }
  const adjust = async (clip: string) => {
    setBusy(clip); setError(null)
    try { await adjustClipInEditor(eventKey, clip) } catch (e) { fail(e) } finally { setBusy(null) }
  }
  const play = (clip: string) => { runtime.audio(); runtime.testRoute({ clip, at, gain }) }
  const playSample = async (m: SampleMeta) => { try { runtime.testPcm(await samplePcm(m), at, sampleClipGain(m) * gain) } catch (e) { fail(e) } }
  /** A row: the name tries it; the buttons on the right act. */
  const row = (key: string, label: string, onPlay: () => void, actions: ReactNode, opts: { on?: boolean; note?: string } = {}) =>
    <li key={key} className={`scene-chooser-row ${opts.on ? 'on' : ''}`}>
      <button type="button" className="scene-chooser-pick" title={t('scene.chooser.play')} onClick={ev => { ev.currentTarget.blur(); onPlay() }}>
        <span className="scene-chooser-mark" aria-hidden="true">{opts.on ? '★' : '▶'}</span>{label}{opts.note && <span className="scene-dim"> {opts.note}</span>}
      </button>
      {actions}
    </li>
  const btn = (label: string, onClick: () => void, opts: { title?: string; disabled?: boolean; primary?: boolean } = {}) =>
    <button type="button" className={`scene-icon-btn scene-chooser-act ${opts.primary ? 'primary' : ''}`} title={opts.title} disabled={busy !== null || opts.disabled}
      onClick={ev => { ev.currentTarget.blur(); onClick() }}>{label}</button>
  const adjustBtn = (clip: string) => btn(t('scene.chooser.adjust'), () => void adjust(clip), { title: t('scene.chooser.adjustHint') })
  return <div className="scene-chooser" aria-label={t('scene.chooser.title')}>
    <div className="scene-dim">{t('scene.chooser.hint')}</div>
    {error && <div className="scene-dirty">{error}</div>}
    <div className="scene-chooser-head">{t('scene.chooser.used')}</div>
    {shown.length ? <ul className="scene-chooser-list">{shown.map(c => {
      const on = starred.includes(c)
      return row(c, c, () => play(c), <>
        {on ? <span className="scene-chooser-state">{t('scene.chooser.playing')}</span> : btn(t('scene.chooser.use'), () => choose(c), { title: t('scene.chooser.useHint') })}
        {adjustBtn(c)}
        {btn(t('scene.chooser.remove'), () => onRemove(c), { disabled: on && starred.length <= 1, title: t('scene.chooser.removeHint') })}
      </>, { on })
    })}</ul> : <div className="scene-dim">{t('events.hapticNone')}</div>}
    {project.length > 0 && <details open>
      <summary>{t('scene.chooser.project', { count: project.length })}</summary>
      <ul className="scene-chooser-list">{project.map(c => row(c, c, () => play(c), btn(t('scene.chooser.add'), () => choose(c), { primary: true, title: t('scene.chooser.addHint') })))}</ul>
    </details>}
    {!index && !error && <div className="scene-dim">{t('scene.chooser.loading')}</div>}
    {groups.map(g => <details key={g.category}>
      <summary>{t('scene.chooser.library', { category: g.category, count: g.samples.length })}</summary>
      <ul className="scene-chooser-list">{g.samples.map(m => {
        const name = sampleClipName(m), taken = used.includes(name)
        return row(m.id, m.name, () => void playSample(m),
          btn(taken ? t('scene.chooser.added') : t('scene.chooser.add'), () => void chooseSample(m), { primary: !taken, disabled: taken, title: t('scene.chooser.addHint') }),
          { note: `${(m.duration_ms / 1000).toFixed(2)} s` })
      })}</ul>
    </details>)}
  </div>
}
