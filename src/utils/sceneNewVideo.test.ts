import { describe, expect, it } from 'vitest'
import { newVideoFiles, projectNameFrom, snapFps, titleFrom } from './sceneNewVideo'

const now = new Date(2026, 11, 5, 9, 7)

describe('a new video project (DEC-119)', () => {
  it('names the project from the video', () => {
    expect(projectNameFrom('My Tennis_Rally 2.MP4', now)).toBe('my-tennis-rally-2')
    expect(projectNameFrom('テニス.mp4', now)).toBe('video-20261205-0907')
    expect(projectNameFrom('2024 match.mov', now)).toBe('video-20261205-0907')
    expect(titleFrom('テニス.mp4')).toBe('テニス')
  })
  it('writes the minimal files', () => {
    const f = newVideoFiles('rally.mp4', 12.5, 29.97, now)
    expect(f.lib).toEqual({ schema_version: 1, title: 'rally', project_name: 'rally', paths: { cues: 'haptics/cues.json', clips: 'haptics/clips', sounds: 'haptics/sounds' }, kind: 'video', families: [] })
    expect(f.data).toEqual({ schema_version: 1, fps: 29.97, frames: 375, video: 'rally.mp4', events: [] })
    expect(f.table).toEqual({ schema_version: 1, kit: 'rally-kit', clips: {}, sounds: {}, cues: {} })
  })
  it('reads a measured frame rate as the usual one', () => {
    expect(snapFps(59.99)).toBe(60)
    expect(snapFps(29.95)).toBe(29.97)
    expect(snapFps(17.2)).toBe(17)
  })
})
