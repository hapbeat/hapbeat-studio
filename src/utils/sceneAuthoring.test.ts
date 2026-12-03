import { describe, expect, it } from 'vitest'
import { addFiring, cueLabel, cueNameFrom, freeCueName, removeFirings, retargetFirings, tapWav, viewerDataWithEvents, type Authored } from './sceneAuthoring'
import type { SceneEvent } from './sceneData'
import type { CueTable } from './sceneCueTable'

const ev = (t: number, name: string, extra: Partial<SceneEvent> = {}): SceneEvent => ({ t, name, hand: '', gain: 1, ...extra })
const base = (): Authored => ({
  events: [ev(1, 'hit'), ev(2, 'toss'), ev(3, 'hit')],
  edits: { schema_version: 1, firings: [
    { of: { name: 'hit', t: 1 }, gain: 0.5 },
    { of: { name: 'toss', t: 2 }, t: 2.1 },
    { of: { name: 'gone', t: 9 }, gain: 2 },   // an orphan (a re-recording): kept as it is
  ] },
})

describe('firings made by hand (DEC-119)', () => {
  it('adds a firing in time order, clamped to the video', () => {
    const a = addFiring(base(), 10, 2.5, 'tap')
    expect(a.events.map(e => e.name)).toEqual(['hit', 'toss', 'tap', 'hit'])
    expect(a.index).toBe(2)
    expect(a.events[2]).toEqual({ t: 2.5, name: 'tap', hand: '', gain: 1 })
    expect(addFiring(base(), 10, 12, 'tap').events.slice(-1)[0].t).toBe(10)
    expect(a.edits).toEqual(base().edits)
  })
  it('removes firings with their overrides; an orphan override stays', () => {
    const a = removeFirings(base(), 30, [0, 1])
    expect(a.events).toEqual([ev(3, 'hit')])
    expect(a.edits.firings).toEqual([{ of: { name: 'gone', t: 9 }, gain: 2 }])
  })
  it('moves firings to another event, their overrides following', () => {
    const a = retargetFirings(base(), 30, [1], 'hit')
    expect(a.events.map(e => e.name)).toEqual(['hit', 'hit', 'hit'])
    expect(a.edits.firings[1]).toEqual({ of: { name: 'hit', t: 2 }, t: 2.1 })
    expect(a.edits.firings[0]).toEqual({ of: { name: 'hit', t: 1 }, gain: 0.5 })
  })
  it('writes viewer-data.json with the events in time order and every other field kept', () => {
    const text = JSON.stringify({ schema_version: 1, fps: 60, frames: 600, video: 'v.mp4', events: [], chapters: [{ start: 0, end: 10, label: 'x' }] })
    const out = viewerDataWithEvents(text, [ev(2, 'b'), ev(1, 'a', { hand: 'left', note: 'n' })])
    expect(out.endsWith('}\n')).toBe(true)
    const v = JSON.parse(out)
    expect(v.events).toEqual([{ t: 1, name: 'a', hand: 'left', gain: 1, note: 'n' }, { t: 2, name: 'b', gain: 1 }])
    expect(v.chapters).toEqual([{ start: 0, end: 10, label: 'x' }])
    expect(Object.keys(v)).toEqual(['schema_version', 'fps', 'frames', 'video', 'events', 'chapters'])
  })
  it('names events by their label', () => {
    const table = { clips: {}, cues: { tap: { label: 'トン' }, hit: {} } } as CueTable
    expect(cueLabel(table, 'tap')).toBe('トン')
    expect(cueLabel(table, 'hit')).toBe('hit')
    expect(freeCueName(table, 'tap')).toBe('tap_2')
    expect(freeCueName(table, 'new')).toBe('new')
  })
  it('makes a cue name from a display name', () => {
    expect(cueNameFrom('Ball Bounce!')).toBe('ball_bounce')
    expect(cueNameFrom('ボールの跳ね返り')).toBe('event')
    expect(cueNameFrom('2nd hit')).toBe('event')
  })
  it('makes a 60 ms mono 16 kHz click', () => {
    const v = new DataView(tapWav())
    expect([v.getUint16(22, true), v.getUint32(24, true), v.getUint32(40, true)]).toEqual([1, 16000, 960 * 2])
  })
})
