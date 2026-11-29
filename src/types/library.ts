/**
 * Library clip: a saved audio clip with metadata.
 * Audio data lives in the selected work folder; browser storage is not authoritative.
 */
export interface LibraryClip {
  id: string
  /** Display name (used as the bare event-id name part inside a kit) */
  name: string
  /** User-assigned tags for filtering */
  tags: string[]
  /** Group/folder name for organization */
  group: string
  /** Duration in seconds */
  duration: number
  /** Number of channels */
  channels: number
  /** Sample rate of the stored WAV */
  sampleRate: number
  /** File size in bytes */
  fileSize: number
  /** Original source filename */
  sourceFilename: string
  /** Created timestamp (ISO 8601) */
  createdAt: string
  /** Last modified timestamp (ISO 8601) */
  updatedAt: string
  /** Set when this clip was imported from built-in library */
  builtinId?: string
  /** Library 側のプレビュー amp (0-1)。Kit 追加時のデフォルト値にもなる。 */
  libraryClipGain?: number
  /**
   * Optional free-form annotation by the user. Surfaced as a tooltip on
   * the clip name in cards and as a multi-line note field in
   * ClipEditModal. Persisted in clipsMeta.json.
   */
  note?: string
  /**
   * Description of a built-in clip (from the built-in index), set at
   * import. Separate from the user's `note` and not carried into Kits.
   * Persisted in clipsMeta.json.
   */
  description?: string
}

/** Library amp preset - clipId → clip gain のマップ */
export interface ClipAmpPreset {
  name: string
  /** 保存した日時 (ISO 8601) */
  createdAt: string
  /** clipId → clip gain (0.0–1.0) */
  values: Record<string, number>
}

/**
 * Metadata for a built-in library clip (loaded from static index.json).
 * Audio data is fetched on-demand from the server.
 */
export interface BuiltinClipMeta {
  /** Stable ID, e.g. "builtin/impact.hit-soft" */
  id: string
  /** Display name, e.g. "Hit Soft" */
  name: string
  /** Category (directory name), e.g. "impact" */
  category: string
  /** Tags for filtering */
  tags: string[]
  /** Default Event ID, e.g. "impact.hit-soft" */
  event_id: string
  /** Description */
  description: string
  /** Relative path from clips/, e.g. "impact/hit-soft.wav" */
  filename: string
  /** Duration in milliseconds */
  duration_ms: number
  /** Sample rate in Hz */
  sample_rate: number
  /** Number of channels */
  channels: number
  /** File size in bytes */
  filesize_bytes: number
}

/**
 * Built-in library index loaded from /library/index.json
 */
export interface BuiltinLibraryIndex {
  schema_version: string
  generated_at: string
  clips: BuiltinClipMeta[]
}

/**
 * Kit definition: a collection of event-clip mappings ready for device deployment.
 */
/**
 * Kit author tuning context — written into manifest.target_device.
 * Every field is optional; the kit can deploy without this metadata
 * but losing it means players can't reproduce the author's setup.
 */
export interface KitTargetDevice {
  /** Lowest firmware major the Kit needs, as `<major>.0.0` (`0.1.0` for 0.x;
   *  versioning.md §11). The exporter rounds a typed value to its major. */
  firmware_version_min?: string
  /** Board identifier the author tuned on (e.g. "duo_wl_v3") */
  board?: string
  /** Author's device volume level when tuning */
  volume_level?: number
  /** Author's MCP4018 wiper value (0-127) */
  volume_wiper?: number
  /** Author device's volume step count */
  volume_steps?: number
}

/**
 * Kit definition: a collection of event-clip mappings ready for device deployment.
 */
export interface KitDefinition {
  id: string
  /** Kit display name */
  name: string
  /** Kit version (semver) */
  version: string
  /** Description */
  description: string
  /** Event ID -> clip ID mapping */
  events: KitEvent[]
  /** Created timestamp */
  createdAt: string
  /** Last modified timestamp */
  updatedAt: string
  /**
   * Author-tuning context — copied into manifest.target_device on
   * export. Optional; older kits won't have it.
   */
  targetDevice?: KitTargetDevice
}

/**
 * Playback mode for a Kit event (hapbeat-contracts DEC-031, schema 2.0.0).
 *
 * - command: Device plays the WAV clip from flash. Manifest entry lives in
 *   `events` (command-only since schema 2.0.0). Wire eventId on PLAY/STOP.
 * - stream_clip: SDK streams the WAV over UDP. Manifest entry lives in
 *   `stream_events`. Device does not see the eventId (STREAM_BEGIN has no
 *   eventId field).
 *
 * 旧 `stream_source` mode は DEC-031 (schema 2.0.0) で廃止。
 */
export type KitEventMode = 'command' | 'stream_clip'

export interface KitEvent {
  /** Stable per-kit id, generated on add. Used as the React key and the handle
   *  for update/remove. Audio is not keyed by this id in browser storage; it
   *  lives under the Kit's `source/` folder. Distinct from the public eventId. */
  id: string
  /**
   * Public Event ID in hapbeat-contracts format. It must be unique across
   * distinct rows in one Kit. One row may use BOTH mode: the same eventId is
   * then emitted once into `events` and once into `stream_events`, which is
   * valid schema 2.0.0 and requires no suffix.
   */
  eventId: string
  /**
   * Display name of this kit event's clip. **Owned by the kit event** —
   * copied from the source LibraryClip at add-time and never updated when
   * the library renames the original. Kit-side renames mutate this field
   * directly. Used for the card title and for composing `eventId`
   * (`<kitName>.<clipName>`).
   */
  clipName: string
  /**
   * Relative filename of the original authoring audio under `<kit>/source/`
   * (e.g. `impact/gunshot_01.wav`). Generated 16 kHz output filenames are
   * resolved independently for `install-clips/` / `stream-clips/`. Owned by
   * the kit event; library renames don't propagate.
   */
  clipSourceFilename: string
  /** Generated filename last observed in each manifest bucket. Used only to
   * recover pre-source/ kits whose manifest deduplicated several events onto
   * one WAV. New authoring always reads `clipSourceFilename` from source/. */
  clipOutputFilenames?: Partial<Record<KitEventMode, string>>
  /** Clip duration in seconds. Snapshot at add-time; not refreshed. */
  clipDuration: number
  /** Clip channel count (1 or 2). Snapshot at add-time. */
  clipChannels: number
  /** Clip sample rate (Hz) of the SOURCE audio. The exporter resamples
   *  to 16 kHz for device playback, but we keep the original so the
   *  card can show meaningful metadata. */
  clipSampleRate: number
  /** Clip file size in bytes of the source blob (pre-resample). */
  clipFileSize: number
  /**
   * Selected playback modes. Length ≥ 1 (UI enforces). When length === 1 the
   * kit exporter emits one manifest entry into either `events` (command) or
   * `stream_events`. When length === 2 (BOTH mode) it emits two entries —
   * one in each bucket — under the same base eventId (schema 2.0.0 bucket
   * separation, DEC-031).
   *
   * clipGain / loop / deviceWiper are shared across modes (the kit exporter
   * applies them per-bucket where relevant; device_wiper is dropped from
   * stream_events as it has no SDK meaning).
   */
  modes: KitEventMode[]
  /** Loop playback */
  loop: boolean
  /**
   * Clip gain (manifest `parameters.clip_gain`, DEC-103): the material strength (0.0–1.0).
   * Sent = clamp(clip_gain × app_gain, 0, 1): app gain 1.0 plays at this clip gain, 1.5 plays 50% stronger.
   * Default: 1.0 (WAV at full amplitude).
   */
  clipGain: number
  /**
   * MCP4018 wiper value (0–127) of the Hapbeat device when this event was tuned.
   * Allows exact reproduction of the author's experience.
   * null if not captured.
   */
  deviceWiper: number | null
  /**
   * Author-only free-form note shown on hover (card tooltip). Mirrors
   * `LibraryClip.note`, but kit-side notes are independent of the
   * source library clip — they describe the event's role inside *this*
   * kit (e.g. "softer pre-roll for the chorus"). Optional.
   */
  note?: string
}

/** Library view layout mode */
/**
 * Kit Manager layout:
 * - 'side'    : clips on the left, kit editor on the right (default)
 * - 'stacked' : clips on the top, kit editor full width at the bottom
 *
 * Built-in and user clips are no longer split into separate panels — they
 * live in the same unified list and the user can freely edit any of them.
 */
export type LibraryViewMode = 'side' | 'stacked'

/** Filter/sort options for library view */
export interface LibraryFilter {
  searchQuery: string
  selectedTags: string[]
  selectedGroup: string | null
  sortBy: 'name' | 'date' | 'duration'
  sortOrder: 'asc' | 'desc'
}
