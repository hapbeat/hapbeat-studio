import type { SceneLib } from './sceneData'
import { isLevelMap, isOutputMap, LEVEL_MAP_RULE, MAP_RANGES, mapRule, type LevelMap } from './levelMap'
import { RAMP_CURVES, type RampCurve } from './rampCurve'
import { SYNC_MAX_MS } from './syncPoint'

/**
 * The project's cue table (`lib.paths.cues`, e.g. Safety Mill
 * `Content/Hapbeat/safety-mill-cues.json`, T-Rex `Content/Hapbeat/trex-cues.json`):
 * per cue one optional sound effect and any number of haptic routes
 * (Kit clip × body position × gain). The format is hapbeat-contracts
 * `specs/cue-table.md` (`schema_version` 1, DEC-095); `validateCueTable` runs its
 * section 6 checks (the same as `hapbeat-helper cues validate`), so a table saved
 * here passes the project's import step.
 *
 * Edits are immutable (each returns a new table); unknown fields are kept.
 *
 * v2 (docs/haptic-authoring-cue-table.md, DEC-083) adds optional fields only:
 * per-cue `variants` (each overrides `sfx` / `haptics` / `variation` as a
 * whole, the rest is inherited from the cue), `variation` (jitter + how a
 * multi-material route / sound is picked), and multi-material `clips` on a
 * route / `sounds` on a sfx (at most one of `clip` / `clips`, `sound` / `sounds`).
 * DEC-088 adds `emit` on a pulse cue (fired by the game while a loop cue runs).
 * DEC-089: only starred materials play — `sound` / `sounds` and a route's `clip` / `clips` (first = representative);
 * `alternates` on a sfx / route holds unstarred candidates (names) that are never played. Omitted when empty.
 * DEC-092: a sfx / route may have nothing starred (only `alternates`): it plays nothing (the last ★ taken off; unlike
 * "none", it is not a decision, and the Events list marks it).
 * DEC-090 adds `levelMap` on a loop cue's sfx / route: the input the game gives the loop (the recorded layer level) mapped to an output multiplier (see levelMap).
 * DEC-113 adds a haptic route's `pan` (left/right balance) and `rate` (playback rate), and on a loop cue's route
 * `panMap` / `rateMap` from the same input (not on the sfx).
 */

/**
 * A route plays `clip`, or one of `clips` per firing (picked by `variation.pick`); `alternates`: unstarred clips (never played, DEC-089);
 * `levelMap`: a loop cue's input → output (DEC-090; absent = the input).
 * `pan` −1..1 (absent = 0; −1 = left only, +1 = right only; unused on a one-motor Hapbeat) and `rate` 0.25..4 (absent =
 * 1; the clip's frequency and length together), or on a loop cue `panMap` / `rateMap` from the loop input instead (DEC-113).
 */
export interface CueRoute {
  clip?: string; clips?: string[]; alternates?: string[]; at: string; gain: number; levelMap?: LevelMap
  pan?: number; rate?: number; panMap?: LevelMap; rateMap?: LevelMap
  [key: string]: unknown
}
/** The ranges of a route's fixed pan and rate (contracts cue-table §4.4). */
export const PAN_RANGE = MAP_RANGES.pan
export const RATE_RANGE = MAP_RANGES.rate
/** A route's pan as played: its `pan` in −1..1 (absent / not a number = 0). */
export const routePan = (r: Pick<CueRoute, 'pan'>) => typeof r.pan === 'number' && Number.isFinite(r.pan) ? Math.max(-1, Math.min(1, r.pan)) : 0
/** A route's rate as played: its `rate` in 0.25..4 (absent / not a number = 1). */
export const routeRate = (r: Pick<CueRoute, 'rate'>) => typeof r.rate === 'number' && Number.isFinite(r.rate) ? Math.max(0.25, Math.min(4, r.rate)) : 1
/** A rate product (a firing's jitter × the route's, a recorded rate × the route's) kept in 0.25..4 (cue-table §5.4 / §5.6). */
export const clampRate = (rate: number) => Number.isFinite(rate) ? Math.max(0.25, Math.min(4, rate)) : 1
/** A cue sound: `sound`, or one of `sounds` per firing; `alternates`: unstarred sounds (never played, DEC-089); `levelMap` as a route's. */
export interface CueSfx { sound?: string; sounds?: string[]; alternates?: string[]; volume: number; levelMap?: LevelMap; [key: string]: unknown }
export const PICK_MODES = ['random', 'roundRobin'] as const
export type PickMode = typeof PICK_MODES[number]
/** `paired`: the clip with the picked sound's index is played on every route (sounds and each route's clips line up). */
export interface CueVariation { gainJitterDb?: number; pitchJitterSt?: number; rateJitterPct?: number; pick?: PickMode; paired?: boolean; [key: string]: unknown }
/** Whether an assigned sound / haptic is still tentative or approved by the user (missing = tentative). */
export const REVIEW_STATES = ['tentative', 'approved'] as const
export type ReviewState = typeof REVIEW_STATES[number]
export interface CueReview { sfx?: ReviewState; haptics?: ReviewState }
/** A field left out (undefined) is inherited from the cue; `sfx: null` overrides with "no sound". */
export interface CueVariant {
  description?: string; sfx?: CueSfx | null; haptics?: CueRoute[]; variation?: CueVariation; review?: CueReview
  /** A variant that inherits the materials (no own sfx / haptics): scene multipliers on the inherited sfx volume / every route gain (0..2). */
  sfxVolume?: number; hapticsGain?: number
  /** Over a run of firings the multipliers go from sfxVolume / hapticsGain (default 1) to this (0..2), shaped by `rampCurve`. */
  rampTo?: number
  /** The shape of the ramp (default linear; needs rampTo). */
  rampCurve?: RampCurve
  /** One multiplier per firing of a run (1–64, 0..2; past the end the last one) — instead of rampTo / rampCurve. */
  rampSteps?: number[]
  /** Scene multiplier by distance (own; null = none here; absent = the cue's). */
  distanceFalloff?: DistanceFalloff | null
  [key: string]: unknown
}
/**
 * Scene multiplier by the distance to the player, on sound and haptics: 1 + (farGain − 1) × curve(t),
 * t = clamp((distance − nearCm) / (farCm − nearCm)). The game uses the live distance; Studio the recorded `dist`.
 */
export interface DistanceFalloff { nearCm: number; farCm: number; farGain: number; curve?: RampCurve }
/**
 * Emitted cue (DEC-088, pulse cues only): while the loop cue `during` runs, the game fires this cue by itself every
 * intervalSec × (1 ± jitterPct %) seconds (see sceneEmit). The Scene tab makes these firings from the recorded layer.
 */
export interface CueEmit { during: string; intervalSec: number; jitterPct?: number; [key: string]: unknown }
/**
 * Undecided vs none: a cue without the `sfx` / `haptics` key has not been decided yet;
 * `sfx: null` = no sound and `haptics: []` = no haptic (both decided). The game plays neither.
 */
export interface CueEntry {
  /** A loop cue: started and stopped by the game, which keeps giving it an input level (cue-table section 5.6). */
  loop?: boolean
  description?: string
  /** The display name (cue-table section 4; any characters, DEC-119): what a person called the event. */
  label?: string
  sfx?: CueSfx | null; haptics?: CueRoute[]
  /** Scene multiplier by distance (null / absent = none). */
  distanceFalloff?: DistanceFalloff | null
  variants?: Record<string, CueVariant>; variation?: CueVariation
  /** Fired by the game while a loop cue runs (DEC-088; saved before `review`). */
  emit?: CueEmit
  review?: CueReview
  [key: string]: unknown
}

/** The cue table format this Studio reads and writes (cue-table `schema_version`). */
export const CUE_TABLE_VERSION = 1
/** Names (cue-table section 3). */
export const CUE_NAME = /^[a-z][a-z0-9_]*$/
/** Variant names (`<cue>:<variant>` in the game and in viewer-data events). */
export const VARIANT_NAME = /^[a-z][a-z0-9_]*$/
export const CLIP_NAME = /^[a-z][a-z0-9_-]*$/
export const SOUND_NAME = /^[A-Za-z][A-Za-z0-9_]*$/
export const KIT_NAME = /^[a-z][a-z0-9-]*$/
/** Every route position (cue-table section 4.5): the default of the lib's `at` / `loop_at`. */
export const AT_VALUES: readonly string[] = [
  'hand', 'both', 'pos_neck', 'pos_chest', 'pos_abd', 'pos_l_arm', 'pos_r_arm', 'pos_l_wrist', 'pos_r_wrist',
  'pos_hip', 'pos_l_thigh', 'pos_r_thigh', 'pos_l_ankle', 'pos_r_ankle',
]

/** A Scene file of another format version (not `schema_version` 1): it is migrated, never read as it is. */
export class SceneFormatError extends Error {
  constructor(readonly file: string) {
    super(`${file}: schema_version must be ${CUE_TABLE_VERSION} (an older format): migrate it with hapbeat-haptic-authoring tools/migrate_scene_v1.py`)
  }
}
/**
 * The script that renames the strength key once (DEC-103: intensity → clip_gain), named when a file still has the old
 * key. Its path in the development workspace (not shipped with Studio), so no local absolute path is named.
 */
export const CLIP_GAIN_RENAME_SCRIPT = 'tools/dec103_rename_local_data.py'
/**
 * A file (cue table, Kit manifest, kits-meta.json) whose entries still carry the strength under its name before DEC-103
 * (`intensity`) and no clip_gain: never read, as it would play (and be saved back) at 1. Converted with
 * CLIP_GAIN_RENAME_SCRIPT. No compatibility reading (pre-release).
 */
export class StaleClipGainKeyError extends Error {
  constructor(readonly file: string, readonly entries: readonly string[]) {
    super(`${file}: ${entries.join(', ')} still carry the key intensity (before DEC-103) and no clip_gain: not read. Convert it with the DEC-103 conversion script (python ${CLIP_GAIN_RENAME_SCRIPT} <folder> --write in the development workspace), then open it again`)
  }
}
/** The names in `entries` whose value (or its `parameters` with `inParameters`) has `old` and no `current`. */
export function staleKeyEntries(entries: unknown, old: string, current: string, inParameters = false): string[] {
  if (!entries || typeof entries !== 'object') return []
  return Object.entries(entries as Record<string, unknown>).filter(([, entry]) => {
    const at = inParameters ? (entry as { parameters?: unknown } | null)?.parameters : entry
    return !!at && typeof at === 'object' && old in at && !(current in at)
  }).map(([name]) => name)
}
/** Ranges of the numeric `variation` fields. */
export const VARIATION_RANGES = { gainJitterDb: [0, 12], pitchJitterSt: [0, 12], rateJitterPct: [0, 50] } as const
export type VariationNumberKey = keyof typeof VARIATION_RANGES

/** The clips a route may play (one for `clip`). */
export const routeClips = (route: CueRoute): string[] => Array.isArray(route.clips) ? route.clips : typeof route.clip === 'string' ? [route.clip] : []
/** The sounds a sfx may play (one for `sound`). */
export const sfxSounds = (sfx: CueSfx | null | undefined): string[] => !sfx ? [] : Array.isArray(sfx.sounds) ? sfx.sounds : typeof sfx.sound === 'string' ? [sfx.sound] : []
/** A route's unstarred clips (DEC-089: kept for quick swaps, never played). */
export const routeAlternates = (route: CueRoute | null | undefined): string[] => Array.isArray(route?.alternates) ? route.alternates : []
/** A sfx's unstarred sounds (DEC-089: kept for quick swaps, never played). */
export const sfxAlternates = (sfx: CueSfx | null | undefined): string[] => Array.isArray(sfx?.alternates) ? sfx.alternates : []
/** `syncMs` (clips and sounds, DEC-093): the material's sync point, ms from the file start (absent = 0 in the game; see syncPoint). */
export interface ClipEntry { clip_gain: number; loop: boolean; description?: string; syncMs?: number; [key: string]: unknown }
/** A sound's base level (DEC-086): the WAV holds the shape at full scale, `clip_gain` how strong it is (0..1; absent = 1). */
export interface SoundEntry { clip_gain: number; syncMs?: number; [key: string]: unknown }
export interface CueTable { schema_version?: number; kit?: string; clips: Record<string, ClipEntry>; sounds?: Record<string, SoundEntry>; cues: Record<string, CueEntry>; [key: string]: unknown }

/** WAV peak the materials are written at (−0.5 dBFS, DEC-086). */
export const MATERIAL_PEAK = 10 ** (-0.5 / 20)
/** The base level of a sound (its `sounds` entry; 1 when it has none). */
export const soundClipGain = (table: CueTable, sound: string) => table.sounds?.[sound]?.clip_gain ?? 1
/**
 * The clip gains of a project's Kit for one output (contracts cue-table §9.1): clip → `parameters.clip_gain` of the Kit
 * manifest's event `<kit>.<clip>`, for the clips the Kit has (sceneKit.kitClipGains). Null: the project has no Kit.
 */
export type KitClipGains = Readonly<Record<string, number>>
/**
 * A Kit's clip gains per output: `fire` = the `events` value (the Kit installed on the device), `clip` = the
 * `stream_events` value (PCM streamed); an Event ID in only one bucket has that value in both (§9.1).
 */
export interface KitBucketGains { fire: KitClipGains; clip: KitClipGains }
/** The clip gains the output `output` plays (FIRE / CLIP); null without a Kit. */
export const kitGainsFor = (kit: KitBucketGains | null | undefined, output: 'fire' | 'clip'): KitClipGains | null => kit ? kit[output] : null
/**
 * A haptic clip's material strength (clip_gain, DEC-103): with a Kit, the Kit's value for a clip the Kit has (the cue
 * table holds a copy), else the cue table's (absent = 1). FIRE, CLIP and the timeline all resolve it here.
 */
export const clipGainOf = (table: CueTable, clip: string, kit?: KitClipGains | null) =>
  kit && kitHolds(kit, clip) ? kit[clip] : table.clips[clip]?.clip_gain ?? 1
/** Whether the Kit has `clip` (its clip_gain is then the Kit's: the editors show it read only). */
export const kitHolds = (kit: KitClipGains | null | undefined, clip: string) => !!kit && Object.prototype.hasOwnProperty.call(kit, clip)
/** The base level of a material: a clip's clip_gain (clipGainOf), or a sound's (always the cue table's). */
export const materialClipGain = (table: CueTable, target: 'sound' | 'haptic', name: string, kit?: KitClipGains | null) =>
  target === 'haptic' ? clipGainOf(table, name, kit) : soundClipGain(table, name)
/** The one value the copy can hold for `clip`: the Kit's when both outputs play it at the same clip_gain, else null. */
const copyValue = (kit: KitBucketGains, clip: string): number | null => kitHolds(kit.fire, clip) && kit.fire[clip] === kit.clip[clip] ? kit.fire[clip] : null
/** The cue table's clips whose clip_gain (the copy) differs from the Kit's one value, in the table's order. */
export const kitCopyDiffers = (table: CueTable, kit: KitBucketGains | null): string[] =>
  kit ? Object.keys(table.clips).filter(c => { const v = copyValue(kit, c); return v !== null && table.clips[c].clip_gain !== v }) : []
/** The cue table's clips the Kit plays at another clip_gain in FIRE (`events`) than in CLIP (`stream_events`): never aligned. */
export const kitBucketsDiffer = (table: CueTable, kit: KitBucketGains | null): string[] =>
  kit ? Object.keys(table.clips).filter(c => kitHolds(kit.fire, c) && kit.fire[c] !== kit.clip[c]) : []
/**
 * The table with the copy aligned: every clip the Kit has with one value gets it (a clip whose two buckets differ keeps
 * its copy, kitBucketsDiffer); the same object when nothing differs.
 */
export function alignClipGains(table: CueTable, kit: KitBucketGains | null): CueTable {
  const differs = kitCopyDiffers(table, kit)
  if (!kit || !differs.length) return table
  return { ...table, clips: { ...table.clips, ...Object.fromEntries(differs.map(c => [c, { ...table.clips[c], clip_gain: copyValue(kit, c) ?? table.clips[c].clip_gain }])) } }
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

/**
 * Structural parse; value ranges are checked by `validateCueTable`. Another `schema_version` throws SceneFormatError, a
 * clip or sound still carrying `intensity` (no clip_gain) StaleClipGainKeyError.
 */
export function parseCueTable(text: string): CueTable {
  let v: unknown
  try { v = JSON.parse(text) } catch (error) { throw new Error(`cue table: ${error instanceof Error ? error.message : String(error)}`) }
  if (isRecord(v) && v.schema_version !== CUE_TABLE_VERSION) throw new SceneFormatError('cue table')
  if (!isRecord(v) || !isRecord(v.clips) || !isRecord(v.cues)) throw new Error('cue table: clips and cues must be objects')
  const stale = [...staleKeyEntries(v.clips, 'intensity', 'clip_gain').map(n => `clips.${n}`), ...staleKeyEntries(v.sounds, 'intensity', 'clip_gain').map(n => `sounds.${n}`)]
  if (stale.length) throw new StaleClipGainKeyError('cue table', stale)
  for (const [name, clip] of Object.entries(v.clips)) if (!isRecord(clip)) throw new Error(`cue table: clip ${name} must be an object`)
  for (const [name, cue] of Object.entries(v.cues)) {
    if (!isRecord(cue)) throw new Error(`cue table: cue ${name} must be an object`)
    if (cue.haptics !== undefined && !(Array.isArray(cue.haptics) && cue.haptics.every(isRecord))) throw new Error(`cue table: ${name}.haptics must be a list`)
    if (cue.sfx !== undefined && cue.sfx !== null && !isRecord(cue.sfx)) throw new Error(`cue table: ${name}.sfx must be an object or null`)
    if (cue.variation !== undefined && !isRecord(cue.variation)) throw new Error(`cue table: ${name}.variation must be an object`)
    if (cue.distanceFalloff !== undefined && cue.distanceFalloff !== null && !isRecord(cue.distanceFalloff)) throw new Error(`cue table: ${name}.distanceFalloff must be an object or null`)
    if (cue.variants !== undefined) {
      if (!isRecord(cue.variants)) throw new Error(`cue table: ${name}.variants must be an object`)
      for (const [vn, variant] of Object.entries(cue.variants)) {
        const at = `${name}.variants.${vn}`
        if (!isRecord(variant)) throw new Error(`cue table: ${at} must be an object`)
        if (variant.haptics !== undefined && !(Array.isArray(variant.haptics) && variant.haptics.every(isRecord))) throw new Error(`cue table: ${at}.haptics must be a list`)
        if (variant.sfx !== undefined && variant.sfx !== null && !isRecord(variant.sfx)) throw new Error(`cue table: ${at}.sfx must be an object or null`)
        if (variant.variation !== undefined && !isRecord(variant.variation)) throw new Error(`cue table: ${at}.variation must be an object`)
        for (const k of ['sfxVolume', 'hapticsGain', 'rampTo'] as const) if (variant[k] !== undefined && typeof variant[k] !== 'number') throw new Error(`cue table: ${at}.${k} must be a number`)
        if (variant.distanceFalloff !== undefined && variant.distanceFalloff !== null && !isRecord(variant.distanceFalloff)) throw new Error(`cue table: ${at}.distanceFalloff must be an object or null`)
        if (variant.rampCurve !== undefined && typeof variant.rampCurve !== 'string') throw new Error(`cue table: ${at}.rampCurve must be a string`)
        if (variant.rampSteps !== undefined && !(Array.isArray(variant.rampSteps) && variant.rampSteps.every(x => typeof x === 'number'))) throw new Error(`cue table: ${at}.rampSteps must be a list of numbers`)
      }
    }
  }
  const table = v as unknown as CueTable
  // A missing `sfx` / `haptics` stays missing: it means "not decided yet" (see CueEntry).
  return table
}

/** Written exactly like the standalone viewer: 2-space JSON plus a trailing newline. */
export const serializeCueTable = (table: CueTable) => JSON.stringify(table, null, 2) + '\n'

/** A loop cue: `loop: true` in the cue table (cue-table section 5.6). */
export const isLoopCue = (table: Pick<CueTable, 'cues'> | null | undefined, name: string) => table?.cues[name]?.loop === true
/** The loop cues of a table (the lib's `loop_cues` once the table is read). */
export const loopCuesOf = (table: Pick<CueTable, 'cues'>) => Object.keys(table.cues).filter(name => isLoopCue(table, name))

/** Positions the screen offers for a cue's routes: lib.at, narrowed by lib.loop_at for loop cues. */
export const positionsForCue = (lib: SceneLib, table: Pick<CueTable, 'cues'> | null | undefined, name: string) =>
  isLoopCue(table, name) ? lib.at.filter(a => lib.loop_at.includes(a)) : lib.at

/** Clips a cue may use: loop clips for loop cues, one-shots otherwise. */
export const clipsForCue = (table: CueTable, name: string) =>
  Object.keys(table.clips).filter(c => table.clips[c].loop === isLoopCue(table, name)).sort()

/**
 * A new cue table for a project that has none ("Create the cue table"): every cue the recording fires (`:variant`
 * left out), not decided yet, and the recording's layer cues as loop cues; no clips or sounds yet.
 */
export function newCueTable(lib: Pick<SceneLib, 'project_name' | 'layers'>, events: readonly { name: string }[]): CueTable {
  const loops = new Set(lib.layers.map(l => l.cue))
  const names = [...new Set([...events.map(e => e.name.split(':')[0]), ...loops])].filter(n => CUE_NAME.test(n)).sort()
  const cues: Record<string, CueEntry> = Object.fromEntries(names.map(n => [n, loops.has(n) ? { loop: true } : {}]))
  return { schema_version: CUE_TABLE_VERSION, kit: `${lib.project_name}-kit`, clips: {}, sounds: {}, cues }
}

export interface CueTableContext {
  lib: SceneLib
  /** `kit` and cue names of the table as loaded: the scene tab never changes them. */
  kit: string | undefined
  cueNames: string[]
  /** Base names of the WAVs in lib.paths.clips / lib.paths.sounds (including ones written by this save). */
  clipFiles: Set<string>
  soundFiles: Set<string>
}

const EMIT_KEYS = ['during', 'intervalSec', 'jitterPct']
const inRange = (value: unknown, lo: number, hi: number) => typeof value === 'number' && Number.isFinite(value) && value >= lo && value <= hi

/**
 * cue-table section 6 (the checks of `hapbeat-helper cues validate`) with the WAVs of the lib's folders, plus Studio's
 * own: the kit and the cue set stay as loaded. Returns every problem (empty = savable). Shared by the Scene tab save
 * and the editor's "decide".
 */
export function validateCueTable(table: CueTable, ctx: CueTableContext): string[] {
  const err: string[] = []
  const { lib } = ctx
  if (table.schema_version !== CUE_TABLE_VERSION) err.push(`schema_version must be ${CUE_TABLE_VERSION}`)
  if (typeof table.kit !== 'string' || !KIT_NAME.test(table.kit)) err.push(`kit must be a Kit name matching ${KIT_NAME.source}`)
  else if (table.kit !== ctx.kit) err.push(`kit must be ${ctx.kit}`)
  const clips = table.clips
  for (const [name, c] of Object.entries(clips)) {
    if (!CLIP_NAME.test(name)) err.push(`clip name ${name} must match ${CLIP_NAME.source}`)
    if (!inRange(c.clip_gain, 0, 1)) err.push(`clip ${name}: clip_gain must be 0..1`)
    if (typeof c.loop !== 'boolean') err.push(`clip ${name}: loop must be true/false`)
    if (c.syncMs !== undefined && !inRange(c.syncMs, 0, SYNC_MAX_MS)) err.push(`clip ${name}: syncMs must be a number of ms ≥ 0`)
    if (!ctx.clipFiles.has(name)) err.push(`clip ${name}: ${lib.paths.clips}/${name}.wav missing`)
  }
  const sounds = table.sounds as unknown
  if (sounds !== undefined) {
    if (!isRecord(sounds)) err.push('sounds must be an object')
    else {
      for (const [name, entry] of Object.entries(sounds)) {
        if (!SOUND_NAME.test(name)) err.push(`sound name ${name} must match ${SOUND_NAME.source}`)
        if (!isRecord(entry) || !inRange(entry.clip_gain, 0, 1)) err.push(`sound ${name}: clip_gain must be 0..1`)
        else if (entry.syncMs !== undefined && !inRange(entry.syncMs, 0, SYNC_MAX_MS)) err.push(`sound ${name}: syncMs must be a number of ms ≥ 0`)
        if (!ctx.soundFiles.has(name)) err.push(`sound ${name}: ${lib.paths.sounds}/${name}.wav missing`)
      }
    }
  }
  const names = Object.keys(table.cues)
  if (names.length !== ctx.cueNames.length || names.some(n => !ctx.cueNames.includes(n))) err.push(`cues must be exactly ${ctx.cueNames.join(', ')}`)
  for (const [name, cue] of Object.entries(table.cues)) {
    if (!CUE_NAME.test(name)) err.push(`cue name ${name} must match ${CUE_NAME.source}`)
    if (cue.loop !== undefined && typeof cue.loop !== 'boolean') err.push(`${name}: loop must be true/false`)
    validateCueFields(err, table, ctx, name, name, cue)
    // emit (DEC-088): a pulse cue the game fires by itself while a continuous cue runs.
    const emit = cue.emit as unknown
    if (emit !== undefined && (isLoopCue(table, name) || !isRecord(emit) || Object.keys(emit).some(k => !EMIT_KEYS.includes(k))
      || typeof emit.during !== 'string' || !isLoopCue(table, emit.during) || !inRange(emit.intervalSec, 0.05, 30) || !inRange(emit.jitterPct ?? 0, 0, 100)))
      err.push(`${name}: emit must be {during: <loop cue>, intervalSec: 0.05..30, jitterPct?: 0..100} on a pulse cue`)
    for (const [vn, variant] of Object.entries(cue.variants ?? {})) {
      if (!VARIANT_NAME.test(vn)) err.push(`${name}: variant name ${vn} must match ${VARIANT_NAME.source}`)
      for (const key of ['loop', 'emit', 'variants']) if (variant[key] !== undefined) err.push(`${name}:${vn}: a variant cannot have ${key} (it belongs to the cue)`)
      validateCueFields(err, table, ctx, name, `${name}:${vn}`, variant)
      validateVariantScale(err, `${name}:${vn}`, variant)
    }
  }
  return err
}

/** A variant's scene multipliers: 0..2, only on what it inherits (with its own sfx / haptics they cannot be used). */
function validateVariantScale(err: string[], label: string, v: CueVariant): void {
  for (const k of ['sfxVolume', 'hapticsGain', 'rampTo'] as const) if (v[k] !== undefined && !inRange(v[k], 0, 2)) err.push(`${label}: ${k} must be 0..2`)
  if (v.sfxVolume !== undefined && v.sfx !== undefined) err.push(`${label}: sfxVolume is for an inherited sfx (this variant has its own sfx)`)
  if (v.hapticsGain !== undefined && v.haptics !== undefined) err.push(`${label}: hapticsGain is for inherited haptics (this variant has its own haptics)`)
  if (v.rampTo !== undefined && v.sfx !== undefined && v.haptics !== undefined) err.push(`${label}: rampTo needs an inherited sfx or haptics`)
  if (v.rampCurve !== undefined) {
    if (!(RAMP_CURVES as readonly string[]).includes(v.rampCurve)) err.push(`${label}: rampCurve must be one of ${RAMP_CURVES.join(', ')}`)
    if (v.rampTo === undefined) err.push(`${label}: rampCurve needs rampTo`)
  }
  if (v.rampSteps !== undefined) {
    if (v.rampSteps.length < 1 || v.rampSteps.length > 64 || v.rampSteps.some(x => !inRange(x, 0, 2))) err.push(`${label}: rampSteps must be 1-64 numbers 0..2`)
    if (v.rampTo !== undefined || v.rampCurve !== undefined) err.push(`${label}: rampSteps replaces rampTo / rampCurve (not both)`)
    if (v.sfx !== undefined && v.haptics !== undefined) err.push(`${label}: rampSteps needs an inherited sfx or haptics`)
  }
}

/**
 * The checks of one cue or variant (`label` names it in messages; `cue` is the
 * cue whose loop kind / positions apply). Fields a variant leaves out are inherited, so they are not checked twice.
 * In a loop cue only `variation.gainJitterDb` takes effect; the other variation fields are allowed but ignored.
 */
function validateCueFields(err: string[], table: CueTable, ctx: CueTableContext, cue: string, label: string, entry: CueVariant): void {
  const { lib } = ctx, clips = table.clips, loop = isLoopCue(table, cue)
  const sfx = entry.sfx
  if (sfx) {
    const hasOne = sfx.sound !== undefined, hasMany = sfx.sounds !== undefined
    if (hasOne && hasMany) err.push(`${label}: sfx needs one of sound / sounds, not both`)
    // DEC-092: nothing starred is allowed while alternates remain (it plays nothing).
    else if (!hasOne && !hasMany && !nonEmptyList(sfx.alternates)) err.push(`${label}: sfx needs sound / sounds, or alternates when nothing is starred`)
    else if (hasMany && !nonEmptyList(sfx.sounds)) err.push(`${label}: sfx.sounds must be a non-empty list`)
    else for (const sound of hasMany ? sfx.sounds! : hasOne ? [sfx.sound] : []) {
      if (typeof sound !== 'string' || !SOUND_NAME.test(sound)) err.push(`${label}: bad sound ${String(sound)}`)
      else if (!ctx.soundFiles.has(sound)) err.push(`${label}: ${lib.paths.sounds}/${sound}.wav missing`)
    }
    // DEC-089: alternates = unstarred candidates (kept for quick swaps, never played).
    const alts = sfx.alternates as unknown
    if (alts !== undefined) {
      if (!Array.isArray(alts) || alts.some(x => typeof x !== 'string' || !SOUND_NAME.test(x))) err.push(`${label}: sfx alternates must be a list of sound names`)
      else {
        for (const x of alts as string[]) if (!ctx.soundFiles.has(x)) err.push(`${label}: ${lib.paths.sounds}/${x}.wav missing`)
        alternatesProblems(err, label, 'sfx', alts as string[], sfxSounds(sfx))
      }
    }
    if (!inRange(sfx.volume, 0, 2)) err.push(`${label}: sfx volume must be 0..2`)
    levelMapProblems(err, loop, label, 'sfx', sfx.levelMap)
  }
  for (const r of entry.haptics ?? []) {
    const hasOne = r.clip !== undefined, hasMany = r.clips !== undefined
    if (hasOne && hasMany) err.push(`${label}: a route needs one of clip / clips, not both`)
    else if (!hasOne && !hasMany && !nonEmptyList(r.alternates)) err.push(`${label}: a route needs clip / clips, or alternates when nothing is starred`)
    else if (hasMany && !nonEmptyList(r.clips)) err.push(`${label}: route clips must be a non-empty list`)
    else for (const clip of hasMany ? r.clips! : hasOne ? [r.clip] : []) {
      if (typeof clip !== 'string' || !Object.prototype.hasOwnProperty.call(clips, clip)) err.push(`${label}: unknown clip ${String(clip)}`)
      else if (clips[clip].loop !== loop) err.push(`${label}: clip ${clip} loop=${clips[clip].loop} does not fit this cue`)
    }
    const alts = r.alternates as unknown
    if (alts !== undefined) {
      if (!Array.isArray(alts) || alts.some(x => typeof x !== 'string' || !Object.prototype.hasOwnProperty.call(clips, x))) err.push(`${label}: route alternates must be clip names of this table`)
      else alternatesProblems(err, label, 'route', alts as string[], routeClips(r))
    }
    if (!AT_VALUES.includes(r.at)) err.push(`${label}: at must be one of ${AT_VALUES.join(', ')}`)
    if (!inRange(r.gain, 0, 2)) err.push(`${label}: gain must be 0..2`)
    levelMapProblems(err, loop, label, 'route', r.levelMap)
    // DEC-113: pan / rate fixed, or from the loop input (panMap / rateMap), not both.
    if (r.pan !== undefined && !inRange(r.pan, -1, 1)) err.push(`${label}: pan must be -1..1`)
    if (r.rate !== undefined && !inRange(r.rate, 0.25, 4)) err.push(`${label}: rate must be 0.25..4`)
    for (const [kind, key, fixed] of [['pan', 'panMap', 'pan'], ['rate', 'rateMap', 'rate']] as const) {
      const map = r[key]
      if (map === undefined) continue
      if (!loop) err.push(`${label}: route ${key} is for loop cues`)
      else if (!isOutputMap(map, kind)) err.push(`${label}: route ${key} must be ${mapRule(kind)}`)
      if (r[fixed] !== undefined) err.push(`${label}: a route has ${fixed} or ${key}, not both`)
    }
  }
  const df = entry.distanceFalloff
  if (df) {
    if (!inRange(df.nearCm, 0, 1e6) || !inRange(df.farCm, 0, 1e6) || !(df.farCm > df.nearCm)) err.push(`${label}: distanceFalloff needs 0 <= nearCm < farCm`)
    if (!inRange(df.farGain, 0, 2)) err.push(`${label}: distanceFalloff.farGain must be 0..2`)
    if (df.curve !== undefined && !(RAMP_CURVES as readonly string[]).includes(df.curve)) err.push(`${label}: distanceFalloff.curve must be one of ${RAMP_CURVES.join(', ')}`)
  }
  const review = entry.review as unknown
  if (review !== undefined) {
    if (!review || typeof review !== 'object' || Array.isArray(review)) err.push(`${label}: review must be an object`)
    else for (const [key, state] of Object.entries(review)) {
      if (key !== 'sfx' && key !== 'haptics') err.push(`${label}: review.${key} is not a field (sfx / haptics)`)
      else if (!(REVIEW_STATES as readonly unknown[]).includes(state)) err.push(`${label}: review.${key} must be ${REVIEW_STATES.join(' or ')}`)
    }
  }
  // `preview` (Studio's repeated preview) was removed (DEC-085): repetition is heard with "×5" and the recording's real firings.
  if (entry.preview !== undefined) err.push(`${label}: preview is not a field (removed; use the recording or ×5 in Studio)`)
  const v = entry.variation
  if (v !== undefined) {
    for (const [key, [lo, hi]] of Object.entries(VARIATION_RANGES)) if (v[key] !== undefined && !inRange(v[key], lo, hi)) err.push(`${label}: variation.${key} must be ${lo}..${hi}`)
    if (v.pick !== undefined && !(PICK_MODES as readonly unknown[]).includes(v.pick)) err.push(`${label}: variation.pick must be ${PICK_MODES.join(' or ')}`)
    if (v.paired !== undefined && typeof v.paired !== 'boolean') err.push(`${label}: variation.paired must be true/false`)
  }
  // Paired: as many clips on every route as sounds (checked on what this entry plays, inherited fields included).
  const effective = { ...(table.cues[cue] ?? {}), ...entry } as CueVariant
  if (effective.variation?.paired === true) {
    const problem = pairedProblem(effective.sfx ?? null, effective.haptics ?? [])
    if (problem) err.push(`${label}: variation.paired: ${problem}`)
  }
}

/** levelMap (DEC-090): only on a loop cue's sfx / route, in shape (see levelMap). */
function levelMapProblems(err: string[], loop: boolean, label: string, kind: 'sfx' | 'route', map: unknown): void {
  if (map === undefined) return
  if (!loop) err.push(`${label}: ${kind} levelMap is for loop cues`)
  else if (isRecord(map) && map.curve === 'smooth') err.push(`${label}: ${kind} levelMap curve "smooth" was removed (DEC-090 revision): use easeInOut`)
  else if (!isLevelMap(map)) err.push(`${label}: ${kind} levelMap must be ${LEVEL_MAP_RULE}`)
}

const nonEmptyList = (v: unknown): boolean => Array.isArray(v) && v.length > 0

/** Studio's own checks on alternates (the demos accept them): no name twice, none that is also starred. */
function alternatesProblems(err: string[], label: string, kind: 'sfx' | 'route', alts: readonly string[], starred: readonly string[]): void {
  const twice = alts.filter((x, i) => alts.indexOf(x) !== i), both = alts.filter(x => starred.includes(x))
  if (twice.length) err.push(`${label}: ${kind} alternates list ${[...new Set(twice)].join(', ')} twice`)
  if (both.length) err.push(`${label}: ${kind} alternates ${both.join(', ')} are also starred (${kind === 'sfx' ? 'sound / sounds' : 'clip / clips'})`)
}

/**
 * Why sounds and clips cannot be paired (null when they line up): every route needs as many clips as there are sounds.
 * A sound or route with nothing starred (only alternates, DEC-092) plays nothing and pairs with nothing: it is left out
 * (with no starred sound, each route picks on its own, as in playback).
 */
export function pairedProblem(sfx: CueSfx | null, routes: readonly CueRoute[]): string | null {
  const n = sfxSounds(sfx).length
  if (!n) return sfxAlternates(sfx).length ? null : 'there is no sound to pair'
  const bad = routes.map((r, i) => ({ i, count: routeClips(r).length })).filter(r => r.count !== n && r.count > 0)
  return bad.length ? bad.map(r => `route ${r.i + 1} has ${r.count} clip(s) for ${n} sound(s)`).join('; ') : null
}

// ── Edits ──

export const clampNumber = (value: number, lo: number, hi: number) => Number.isFinite(value) ? Math.max(lo, Math.min(hi, value)) : lo

/** Sets a sound's base level (adds its `sounds` entry). */
// Clip gain setters share every untouched part (cues stay the same object): a strength change re-resolves nothing that reads only the cues.
export function setSoundClipGain(table: CueTable, sound: string, clipGain: number): CueTable {
  return { ...table, sounds: { ...(table.sounds ?? {}), [sound]: { ...(table.sounds?.[sound] ?? {}), clip_gain: clampNumber(clipGain, 0, 1) } } }
}
/** Sets every material of `names` to `clipGain` ("match the other ★"); clips the table does not have are skipped. */
export function matchClipGain(table: CueTable, target: 'sound' | 'haptic', names: readonly string[], clipGain: number): CueTable {
  return names.reduce((t, name) => target === 'sound' ? setSoundClipGain(t, name, clipGain) : t.clips[name] ? setClipGain(t, name, clipGain) : t, table)
}
export function setClipGain(table: CueTable, clip: string, clipGain: number): CueTable {
  return { ...table, clips: { ...table.clips, [clip]: { ...table.clips[clip], clip_gain: clampNumber(clipGain, 0, 1) } } }
}

/** Interleaved float samples → PCM16 WAV (the viewer's writer: clips 16 kHz mono, sounds 48 kHz). */
export function encodePcm16Wav(samples: Float32Array, rate: number, channels: number): ArrayBuffer {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true)
  dv.setUint16(20, 1, true); dv.setUint16(22, channels, true); dv.setUint32(24, rate, true)
  dv.setUint32(28, rate * channels * 2, true); dv.setUint16(32, channels * 2, true); dv.setUint16(34, 16, true)
  str(36, 'data'); dv.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true)
  return buf
}
