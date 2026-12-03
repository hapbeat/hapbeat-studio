import { describe, expect, it } from 'vitest'
import { applyHapticDecision, chooseClip } from './cueEvents'
import type { CueTable } from './sceneCueTable'
import { oneShotsByCategory, sampleClipGain, sampleClipName, sampleIsLoop } from './sceneSamples'

const table = (): CueTable => ({
  schema_version: 1, kit: 'tennis-kit',
  clips: { a: { clip_gain: 0.5, loop: false }, b: { clip_gain: 1, loop: false }, c: { clip_gain: 1, loop: false } },
  cues: {
    hit: { haptics: [{ clip: 'a', at: 'pos_neck', gain: 0.8, alternates: ['c'] }] },
    toss: {},
    many: { haptics: [{ clips: ['a', 'b'], at: 'pos_neck', gain: 1 }] },
    shot: { haptics: [{ clip: 'a', at: 'pos_neck', gain: 1 }], variants: { far: { hapticsGain: 0.5 } } },
  },
})

describe('chooseClip (触覚の選択)', () => {
  it('makes the clip the only ★ and moves the former ★ to the front of the alternates', () => {
    const next = chooseClip(table(), { cue: 'hit', variant: null }, 0, 'b', { at: 'pos_neck' })
    expect(next.cues.hit.haptics).toEqual([{ clip: 'b', at: 'pos_neck', gain: 0.8, alternates: ['a', 'c'] }])
    expect(next.cues.hit.review).toEqual({ haptics: 'tentative' })
  })
  it('takes an alternate out of the alternates when it is chosen', () => {
    const next = chooseClip(table(), { cue: 'hit', variant: null }, 0, 'c', { at: 'pos_neck' })
    expect(next.cues.hit.haptics![0]).toEqual({ clip: 'c', at: 'pos_neck', gain: 0.8, alternates: ['a'] })
  })
  it('replaces several ★ by one (both kept as alternates)', () => {
    const next = chooseClip(table(), { cue: 'many', variant: null }, 0, 'c', { at: 'pos_neck' })
    expect(next.cues.many.haptics![0]).toEqual({ clip: 'c', at: 'pos_neck', gain: 1, alternates: ['a', 'b'] })
  })
  it('makes a route at the given position for an event without one, and a clip entry for a new clip', () => {
    const next = chooseClip(table(), { cue: 'toss', variant: null }, 0, 'smp_x', { at: 'pos_neck', clipGain: 0.7 })
    expect(next.cues.toss.haptics).toEqual([{ clip: 'smp_x', at: 'pos_neck', gain: 1 }])
    expect(next.clips.smp_x).toMatchObject({ clip_gain: 0.7, loop: false })
  })
  it('returns the same table when the clip is already the only ★', () => {
    const t = table()
    expect(chooseClip(t, { cue: 'hit', variant: null }, 0, 'a', { at: 'pos_neck' })).toBe(t)
  })
  it('gives an inheriting variant its own haptics (its hapticsGain goes)', () => {
    const next = chooseClip(table(), { cue: 'shot', variant: 'far' }, 0, 'b', { at: 'pos_neck' })
    expect(next.cues.shot.haptics![0].clip).toBe('a')
    expect(next.cues.shot.variants!.far.haptics![0]).toMatchObject({ clip: 'b', alternates: ['a'] })
    expect(next.cues.shot.variants!.far.hapticsGain).toBeUndefined()
  })
  it('is what a replace decision does; add keeps the old behaviour', () => {
    const replaced = applyHapticDecision(table(), { ref: { cue: 'hit', variant: null }, clip: 'b', at: 'pos_neck', gain: 1, mode: 'replace' })
    expect(replaced.cues.hit.haptics![0]).toMatchObject({ clip: 'b', alternates: ['a', 'c'] })
    const added = applyHapticDecision(table(), { ref: { cue: 'hit', variant: null }, clip: 'b', at: 'pos_neck', gain: 1 })
    expect(added.cues.hit.haptics![0]).toMatchObject({ clip: 'a', alternates: ['c', 'b'] })
  })
})

describe('sample library', () => {
  const meta = (category: string, filename: string, name: string, duration_ms: number) => ({ id: `builtin/${filename}`, category, filename, name, duration_ms })
  it('names a sample clip from its category and file', () => {
    expect(sampleClipName(meta('fps-sample', 'fps-sample/footstep_1.wav', 'Footstep 1', 155))).toBe('smp_fps-sample_footstep_1')
    expect(sampleClipName(meta('sine-tones', 'sine-tones/31_5hz.wav', '31.5 Hz', 1000))).toBe('smp_sine-tones_31_5hz')
    expect(sampleClipName(meta('showcase-kit', 'showcase-kit/Z1 Pin Hit.WAV', 'Z1 Pin Hit', 50))).toBe('smp_showcase-kit_z1_pin_hit')
  })
  it('leaves loops out and groups the one-shots by category', () => {
    expect(sampleIsLoop({ name: 'Z3 Hook Loop', duration_ms: 10000 })).toBe(true)
    expect(sampleIsLoop({ name: 'Charge', duration_ms: 3588 })).toBe(false)
    const groups = oneShotsByCategory([meta('a', 'a/x.wav', 'X', 100), meta('b', 'b/l.wav', 'L Loop', 10000), meta('a', 'a/y.wav', 'Y', 50)])
    expect(groups.map(g => [g.category, g.samples.map(s => s.name)])).toEqual([['a', ['X', 'Y']]])
  })
  it('reads the clip_gain in 0..1, 1 when absent', () => {
    expect(sampleClipGain({})).toBe(1)
    expect(sampleClipGain({ clip_gain: 0.4 })).toBe(0.4)
    expect(sampleClipGain({ clip_gain: 3 })).toBe(1)
  })
})
