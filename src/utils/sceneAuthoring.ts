import type { SceneEvent } from './sceneData'
import { matchEdits, roundTime, type FiringEdit, type ViewerEdits } from './sceneEdits'
import type { CueTable } from './sceneCueTable'

/**
 * Making firings and events by hand in a video project (contracts scene-recording section 3.7, DEC-119), pure parts:
 * the recording's firings (viewer-data.json `events`) and the overrides on them (viewer-edits.json) change together,
 * so no override is left without its firing. Times move as before through the overrides' `t` (section 3.5).
 */

export interface Authored { events: SceneEvent[]; edits: ViewerEdits }
/** One authoring change (an undo step): the firings and overrides before / after. */
export interface AuthorStep { before: Authored; after: Authored }
/** How much later a duplicated firing lands (s). */
export const DUPLICATE_DT = 0.2

/** The placeholder event a firing gets when none is picked: 「トン」 with a short click clip of the same name. */
export const TAP_CUE = 'tap'

/** The overrides of the firings `keep` says to keep, the others' entries dropped; `change` rewrites a kept firing's entry. */
function carry(events: readonly SceneEvent[], fps: number, edits: ViewerEdits, keep: (i: number) => boolean,
  change: (i: number, e: FiringEdit) => FiringEdit = (_i, e) => e): FiringEdit[] {
  const { byEvent, orphans } = matchEdits(events, fps, edits.firings)
  const owner = new Map<number, number>()
  for (const [ev, entry] of byEvent) owner.set(entry, ev)
  return edits.firings.flatMap((e, k) => {
    if (orphans.includes(k)) return [e]
    const ev = owner.get(k)
    if (ev === undefined) return [e]
    return keep(ev) ? [change(ev, e)] : []
  })
}

/** The firings in time order (firings at one time keep their order). */
const inOrder = (events: readonly SceneEvent[]) => events.map((ev, i) => [ev, i] as const).sort((a, b) => a[0].t - b[0].t || a[1] - b[1]).map(x => x[0])

/** A firing of `name` at `t` (gain 1, no hand), clamped to [0, end]. `index`: where it is in the result. */
export function addFiring(a: Authored, end: number, t: number, name: string): Authored & { index: number } {
  const ev: SceneEvent = { t: roundTime(Math.max(0, Math.min(end, t))), name, hand: '', gain: 1 }
  const events = inOrder([...a.events, ev])
  return { events, edits: a.edits, index: events.indexOf(ev) }
}

/** A new firing per pick (its time clamped to [0, end], its gain), in time order; the new firings' indices in the result. */
export function duplicateFirings(a: Authored, end: number, picks: readonly { t: number; name: string; gain: number }[]): Authored & { indices: number[] } {
  const added = picks.map(p => ({ t: roundTime(Math.max(0, Math.min(end, p.t))), name: p.name, hand: '', gain: p.gain }))
  const events = inOrder([...a.events, ...added])
  return { events, edits: a.edits, indices: added.map(ev => events.indexOf(ev)) }
}

/** Without the firings `indices` and their overrides. */
export function removeFirings(a: Authored, fps: number, indices: Iterable<number>): Authored {
  const gone = new Set(indices)
  return { events: a.events.filter((_, i) => !gone.has(i)), edits: { schema_version: 1, firings: carry(a.events, fps, a.edits, i => !gone.has(i)) } }
}

/** The firings `indices` made firings of `name`; their overrides follow (`of.name`). */
export function retargetFirings(a: Authored, fps: number, indices: Iterable<number>, name: string): Authored {
  const moved = new Set(indices)
  return {
    events: a.events.map((ev, i) => moved.has(i) ? { ...ev, name } : ev),
    edits: { schema_version: 1, firings: carry(a.events, fps, a.edits, () => true, (i, e) => moved.has(i) ? { ...e, of: { ...e.of, name } } : e) },
  }
}

/**
 * viewer-data.json with `events` in place of its own (time order; every other field as it was), 2-space indent and a
 * trailing newline; a firing without a hand is written without one.
 */
export function viewerDataWithEvents(text: string, events: readonly SceneEvent[]): string {
  const v = JSON.parse(text) as Record<string, unknown>
  const out = inOrder(events).map(ev => ({
    t: roundTime(ev.t), name: ev.name, ...(ev.hand ? { hand: ev.hand } : {}),
    ...(ev.gain !== undefined ? { gain: ev.gain } : {}), ...(ev.dist !== undefined ? { dist: ev.dist } : {}), ...(ev.note !== undefined ? { note: ev.note } : {}),
  }))
  return `${JSON.stringify({ ...v, events: out }, null, 2)}\n`
}

/** The cue's display name (cue-table section 4 `label`), else its name. */
export const cueLabel = (table: CueTable | null | undefined, name: string) => {
  const cue = name.split(':')[0], label = (table?.cues[cue] as { label?: unknown } | undefined)?.label
  return typeof label === 'string' && label ? label : name
}

/** A cue name from a display name: its ASCII letters and digits in lower case joined by '_'; `event` when that does not start with a letter. */
export function cueNameFrom(label: string): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return /^[a-z]/.test(base) ? base : 'event'
}

/** A cue name not in `table` from `base` (tap, tap_2, tap_3, …). */
export function freeCueName(table: CueTable, base: string): string {
  if (!table.cues[base]) return base
  for (let n = 2; ; n++) if (!table.cues[`${base}_${n}`]) return `${base}_${n}`
}

/**
 * The placeholder click (16 kHz mono 16-bit WAV): 60 ms of a 70 Hz sine with a quick decay, strong enough to feel and
 * short enough to sit on one sound.
 */
export function tapWav(rate = 16000): ArrayBuffer {
  const n = Math.round(rate * 0.06), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const s = Math.sin(2 * Math.PI * 70 * i / rate) * Math.exp(-i / (rate * 0.02)) * Math.min(1, i / 16)
    v.setInt16(44 + i * 2, Math.round(s * 0.9 * 32767), true)
  }
  return buf
}
