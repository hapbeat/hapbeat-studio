import { CLIP_NAME } from './sceneCueTable'

/**
 * Studio's sample library (public/library/index.json, the Kit tab's built-in clips) as the Scene's 「触覚の選択」 offers
 * it: one-shots by category. A chosen sample is copied into the project's clip folder under a clip name made from its
 * file (sampleClipName), so the same sample chosen twice is one clip.
 */
export interface SampleMeta {
  id: string
  name: string
  category: string
  filename: string
  duration_ms: number
  description?: string
  /** The sample's clip_gain, when the library gives one (absent = 1). */
  clip_gain?: number
}

/** A loop sample (name says so, or 10 s and longer): not offered for a video project's one-shot firings. */
export const sampleIsLoop = (m: Pick<SampleMeta, 'name' | 'duration_ms'>) => /loop/i.test(m.name) || m.duration_ms >= 10000

/** The clip name a sample is copied under: `smp_<category>_<file>`, lowercased, other characters `_` (cue-table CLIP_NAME). */
export function sampleClipName(m: Pick<SampleMeta, 'category' | 'filename'>): string {
  const file = m.filename.slice(m.filename.lastIndexOf('/') + 1).replace(/\.wav$/i, '')
  const name = `smp_${m.category}_${file}`.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/_+/g, '_').replace(/_$/, '')
  if (!CLIP_NAME.test(name)) throw new Error(`sample ${m.filename}: no clip name (${name})`)
  return name
}

/** The one-shot samples by category, in the library's order (categories in first-seen order). */
export function oneShotsByCategory(index: readonly SampleMeta[]): { category: string; samples: SampleMeta[] }[] {
  const out: { category: string; samples: SampleMeta[] }[] = []
  for (const m of index) {
    if (sampleIsLoop(m)) continue
    let group = out.find(g => g.category === m.category)
    if (!group) { group = { category: m.category, samples: [] }; out.push(group) }
    group.samples.push(m)
  }
  return out
}

/** The sample's clip_gain in 0..1 (absent or not a number = 1). */
export const sampleClipGain = (m: Pick<SampleMeta, 'clip_gain'>) => typeof m.clip_gain === 'number' && Number.isFinite(m.clip_gain) ? Math.max(0, Math.min(1, m.clip_gain)) : 1

let index: Promise<SampleMeta[]> | null = null
/** The library index (fetched once per page). */
export function loadSampleIndex(base: string): Promise<SampleMeta[]> {
  if (!index) {
    index = fetch(`${base}library/index.json`).then(r => { if (!r.ok) throw new Error(`library/index.json: HTTP ${r.status}`); return r.json() }).then(d => (d as { clips: SampleMeta[] }).clips)
    index.catch(() => { index = null })
  }
  return index
}
/** One sample's WAV bytes. */
export async function fetchSampleWav(base: string, m: Pick<SampleMeta, 'filename'>): Promise<ArrayBuffer> {
  const r = await fetch(`${base}library/clips/${m.filename}`)
  if (!r.ok) throw new Error(`library/clips/${m.filename}: HTTP ${r.status}`)
  return r.arrayBuffer()
}
