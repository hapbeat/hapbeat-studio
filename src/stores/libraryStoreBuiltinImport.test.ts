import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BuiltinClipMeta, LibraryClip } from '@/types/library'

const mocks = vi.hoisted(() => ({
  writeClipFile: vi.fn(),
  writeMetadataJson: vi.fn(),
  readMetadataJson: vi.fn(),
  listClipFiles: vi.fn(),
}))

vi.mock('@/utils/localDirectory', async () => {
  const actual = await vi.importActual<typeof import('@/utils/localDirectory')>('@/utils/localDirectory')
  return {
    ...actual,
    writeClipFile: mocks.writeClipFile,
    writeMetadataJson: mocks.writeMetadataJson,
    readMetadataJson: mocks.readMetadataJson,
    listClipFiles: mocks.listClipFiles,
  }
})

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

const setUp = (workDirHandle: FileSystemDirectoryHandle | null = null) => {
  // The cached blobs mean nothing is fetched.
  useLibraryStore.setState({
    clips: [],
    builtinIndex: index,
    builtinAudioCache: new Map(index.map((m) => [m.id, new Blob([new Uint8Array(4)], { type: 'audio/wav' })])),
    workDirHandle,
  })
}

const byBuiltinId = () => new Map(useLibraryStore.getState().clips.map((c) => [c.builtinId, c]))

afterEach(() => {
  mocks.writeClipFile.mockReset()
  mocks.writeMetadataJson.mockReset()
  mocks.readMetadataJson.mockReset()
  mocks.listClipFiles.mockReset()
  vi.unstubAllGlobals()
  useLibraryStore.setState({
    clips: [],
    builtinIndex: null,
    builtinAudioCache: new Map(),
    workDirHandle: null,
    filter: { ...useLibraryStore.getState().filter, searchQuery: '' },
  })
})

describe('built-in import — note and description', () => {
  it('importBuiltinToLocal keeps the filename in note and puts the description in description', async () => {
    setUp()
    await useLibraryStore.getState().importBuiltinToLocal('builtin/impact.damage')
    await useLibraryStore.getState().importBuiltinToLocal('builtin/impact.landing')
    const clips = byBuiltinId()
    expect(clips.get('builtin/impact.damage')?.note).toBe('impact/damage.wav')
    expect(clips.get('builtin/impact.damage')?.description).toBe('FPS: hit on the body (neck)')
    expect(clips.get('builtin/impact.landing')?.note).toBe('impact/landing.wav')
    expect(clips.get('builtin/impact.landing')?.description).toBeUndefined()
  })

  it('importAllBuiltinClips does the same', async () => {
    setUp()
    await useLibraryStore.getState().importAllBuiltinClips()
    const clips = byBuiltinId()
    expect(clips.get('builtin/impact.damage')?.note).toBe('impact/damage.wav')
    expect(clips.get('builtin/impact.damage')?.description).toBe('FPS: hit on the body (neck)')
    expect(clips.get('builtin/impact.landing')?.note).toBe('impact/landing.wav')
    expect(clips.get('builtin/impact.landing')?.description).toBeUndefined()
  })
})

describe('filteredClips — search', () => {
  it('finds a clip by its description', async () => {
    setUp()
    await useLibraryStore.getState().importAllBuiltinClips()
    useLibraryStore.setState({ filter: { ...useLibraryStore.getState().filter, searchQuery: 'ON THE BODY' } })
    expect(useLibraryStore.getState().filteredClips().map((c) => c.builtinId)).toEqual(['builtin/impact.damage'])
  })
})

describe('clips-meta.json — description', () => {
  it('is written with the clip and read back by syncClipsFromDir', async () => {
    const root = { name: 'work' } as FileSystemDirectoryHandle
    setUp(root)
    await useLibraryStore.getState().importAllBuiltinClips()
    const written = mocks.writeMetadataJson.mock.calls.find(([, file]) => file === 'clips-meta.json')?.[2] as LibraryClip[]
    expect(written).toBeDefined()
    // As on disk: through JSON.
    const onDisk = JSON.parse(JSON.stringify(written)) as LibraryClip[]
    expect(onDisk.find((c) => c.builtinId === 'builtin/impact.damage')?.description).toBe('FPS: hit on the body (neck)')

    useLibraryStore.setState({ clips: [], importKitsFromOutputDir: async () => 0 })
    vi.stubGlobal('AudioContext', class { decodeAudioData() { return Promise.reject(new Error('not used')) } })
    mocks.readMetadataJson.mockImplementation(async (_root: unknown, file: string) => file === 'clips-meta.json' ? onDisk : null)
    mocks.listClipFiles.mockResolvedValue(onDisk.map((c) => ({ name: c.sourceFilename, file: new Blob() })))
    await useLibraryStore.getState().syncClipsFromDir()
    expect(byBuiltinId().get('builtin/impact.damage')?.description).toBe('FPS: hit on the body (neck)')
  })
})
