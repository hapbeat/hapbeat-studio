import { afterEach, describe, expect, it } from 'vitest'
import type { BuiltinClipMeta } from '@/types/library'
import { useLibraryStore } from './libraryStore'

const meta = (name: string, description: string): BuiltinClipMeta => ({
  id: `builtin/impact.${name}`,
  name,
  category: 'impact',
  tags: ['fps'],
  event_id: `impact.${name}`,
  description,
  filename: `impact/${name}.wav`,
  duration_ms: 100,
  sample_rate: 16000,
  channels: 1,
  filesize_bytes: 3244,
})

const index = [meta('damage', 'FPS: hit on the body (neck)'), meta('landing', '')]

const setUp = () => {
  // No work folder: the import stays in memory, and the cached blobs mean
  // nothing is fetched.
  useLibraryStore.setState({
    clips: [],
    builtinIndex: index,
    builtinAudioCache: new Map(index.map((m) => [m.id, new Blob([new Uint8Array(4)], { type: 'audio/wav' })])),
    workDirHandle: null,
  })
}

afterEach(() => {
  useLibraryStore.setState({ clips: [], builtinIndex: null, builtinAudioCache: new Map(), workDirHandle: null })
})

describe('built-in import — note', () => {
  it('importBuiltinToLocal puts the description in note, the filename when there is none', async () => {
    setUp()
    await useLibraryStore.getState().importBuiltinToLocal('builtin/impact.damage')
    await useLibraryStore.getState().importBuiltinToLocal('builtin/impact.landing')
    const byId = new Map(useLibraryStore.getState().clips.map((c) => [c.builtinId, c]))
    expect(byId.get('builtin/impact.damage')?.note).toBe('FPS: hit on the body (neck)')
    expect(byId.get('builtin/impact.damage')?.sourceFilename).toBe('impact/damage.wav')
    expect(byId.get('builtin/impact.landing')?.note).toBe('impact/landing.wav')
  })

  it('importAllBuiltinClips does the same', async () => {
    setUp()
    await useLibraryStore.getState().importAllBuiltinClips()
    const byId = new Map(useLibraryStore.getState().clips.map((c) => [c.builtinId, c]))
    expect(byId.get('builtin/impact.damage')?.note).toBe('FPS: hit on the body (neck)')
    expect(byId.get('builtin/impact.landing')?.note).toBe('impact/landing.wav')
  })
})
