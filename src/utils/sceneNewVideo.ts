import { VIEWER_DIR } from './sceneData'
import { writeProjectFile } from './sceneProject'

/**
 * A new video project from a video file (contracts scene-recording section 3.7 item 6, DEC-119): the minimal files,
 * the video copied into Saved/HapticViewer/, no firings and no events yet.
 */

export const NEW_PATHS = { cues: 'haptics/cues.json', clips: 'haptics/clips', sounds: 'haptics/sounds' } as const
/** The waveform editor's work folder of a new project (not in the contracts). */
export const NEW_EDITOR_DIR = 'haptics/editor'
/** The frame rate when the video's cannot be read. */
export const DEFAULT_FPS = 30

const stamp = (now: Date) => `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`

/** The project name from the video's file name: lower case, runs of other characters than a-z 0-9 as '-'; video-<date-time> when that does not start with a letter. */
export function projectNameFrom(fileName: string, now: Date): string {
  const base = fileName.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return /^[a-z]/.test(base) ? base : `video-${stamp(now)}`
}

/** The video's title (its file name without the extension). */
export const titleFrom = (fileName: string) => fileName.replace(/\.[^.]*$/, '') || fileName

export interface NewVideoFiles { lib: object; data: object; table: object }
/** The three JSON files of a new project for a video of `duration` s at `fps`. */
export function newVideoFiles(fileName: string, duration: number, fps: number, now: Date): NewVideoFiles {
  const project = projectNameFrom(fileName, now)
  return {
    lib: { schema_version: 1, title: titleFrom(fileName), project_name: project, paths: { ...NEW_PATHS }, kind: 'video', families: [] },
    data: { schema_version: 1, fps, frames: Math.max(1, Math.round(duration * fps)), video: fileName, events: [] },
    table: { schema_version: 1, kit: `${project}-kit`, clips: {}, sounds: {}, cues: {} },
  }
}

const json = (v: object) => `${JSON.stringify(v, null, 2)}\n`

/** A name in `parent` not taken yet: `name`, `name-2`, … */
async function freeFolder(parent: FileSystemDirectoryHandle, name: string): Promise<string> {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${name}-${n}`
    try { await parent.getDirectoryHandle(candidate); continue } catch (error) { if (error instanceof DOMException && error.name === 'NotFoundError') return candidate; throw error }
  }
}

/**
 * Makes the project folder (named after the project, never over an existing folder) in `parent`, writes its files and
 * copies the video; the folder.
 */
export async function createVideoProject(parent: FileSystemDirectoryHandle, video: File, duration: number, fps: number, now = new Date()): Promise<FileSystemDirectoryHandle> {
  const files = newVideoFiles(video.name, duration, fps, now)
  const root = await parent.getDirectoryHandle(await freeFolder(parent, projectNameFrom(video.name, now)), { create: true })
  await writeProjectFile(root, `${VIEWER_DIR}/${video.name}`, video)
  for (const dir of [NEW_PATHS.clips, NEW_PATHS.sounds, NEW_EDITOR_DIR]) {
    let d = root
    for (const part of dir.split('/')) d = await d.getDirectoryHandle(part, { create: true })
  }
  await writeProjectFile(root, NEW_PATHS.cues, json(files.table))
  await writeProjectFile(root, `${VIEWER_DIR}/viewer-data.json`, json(files.data))
  // The lib last: a folder with it is a project (an interrupted copy leaves none).
  await writeProjectFile(root, `${VIEWER_DIR}/viewer-lib.json`, json(files.lib))
  return root
}

const RATES = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 120]
/** A measured frame rate as the nearest usual rate within 1 %, else rounded to a whole number. */
export function snapFps(measured: number): number {
  const near = RATES.filter(r => Math.abs(measured - r) / r < 0.01).sort((a, b) => Math.abs(measured - a) - Math.abs(measured - b))[0]
  return near ?? Math.max(1, Math.round(measured))
}

/**
 * The video's length (s) and frame rate: the rate from the frames the browser shows while it plays muted for a moment
 * (DEFAULT_FPS when it cannot tell within `timeoutMs`).
 */
export function readVideoInfo(file: File, timeoutMs = 2500): Promise<{ duration: number; fps: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), v = document.createElement('video')
    v.muted = true; v.playsInline = true; v.preload = 'auto'
    let done = false
    const finish = (fps: number) => { if (done) return; done = true; const duration = v.duration; v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); resolve({ duration, fps }) }
    v.onerror = () => { if (done) return; done = true; URL.revokeObjectURL(url); reject(new Error(`${file.name}: not a video the browser can play`)) }
    v.onloadedmetadata = () => {
      if (!Number.isFinite(v.duration) || v.duration <= 0) { v.onerror?.(new Event('error')); return }
      const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (now: number, m: { mediaTime: number; presentedFrames: number }) => void) => number }).requestVideoFrameCallback
      if (!rvfc) { finish(DEFAULT_FPS); return }
      const times: number[] = []
      const step = (_now: number, m: { mediaTime: number }) => {
        times.push(m.mediaTime)
        if (times.length >= 12) {
          const gaps = times.slice(1).map((t, i) => t - times[i]).filter(g => g > 1e-4)
          const gap = gaps.length ? Math.min(...gaps) : 0
          finish(gap > 0 ? snapFps(1 / gap) : DEFAULT_FPS)
          return
        }
        rvfc.call(v, step)
      }
      rvfc.call(v, step)
      void v.play().catch(() => finish(DEFAULT_FPS))
      setTimeout(() => finish(DEFAULT_FPS), timeoutMs)
    }
    v.src = url
  })
}
