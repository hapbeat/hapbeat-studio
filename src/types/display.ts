import type { DeviceModel } from './device'
import { POSITION_NAMES, type PositionKey } from '@/components/devices/positions'
import { messages } from '@/i18n/messages'

export interface DisplayElement {
  id: string
  type: DisplayElementType
  pos: [number, number]  // [col, row]
  variant?: 'standard' | 'compact' | 'bar' | 'wide' | 'medium'
  font_scale?: 1 | 2
  /** Static label content — only for type 'custom_text'. */
  text?: string
}

export type DisplayElementType =
  | 'volume'
  | 'volume_mode'
  | 'battery'
  | 'wifi_status'
  | 'wifi_ssid'
  | 'connection_status'
  | 'ip_address'
  | 'firmware_version'
  | 'device_name'
  | 'app_name'
  | 'player_number'
  | 'position'
  | 'page_indicator'
  | 'group_id'
  | 'address'
  | 'custom_text'
  | 'alert_limit_mode'
  | 'mqtt_status'
  | 'pwm_bias_state'
  | 'pwm_bias_value'
  | 'average_power'
  | 'estimated_runtime'

export interface DisplayPage {
  name: string
  elements: DisplayElement[]
}

export type ButtonActionType =
  | 'none'
  | 'next_page'
  | 'prev_page'
  | 'toggle_page'
  | 'vib_mode'
  | 'display_toggle'
  | 'led_toggle'
  | 'player_inc'
  | 'player_dec'
  | 'group_inc'
  | 'group_dec'
  | 'volume_up'
  | 'volume_down'
  | 'wifi_select'
  | 'limit_toggle'
  | 'eq_preset_toggle'
  | 'hp_vol_up'
  | 'hp_vol_down'
  /** BandWL v4 MCU-PWM experiment: enable/disable the saved DC profiles. */
  | 'pwm_bias_toggle'
  /** BandWL v4 MCU-PWM experiment: apply the playback bias while held. */
  | 'pwm_bias_hold'
  /** 装着位置を UiSettings.position_cycle の次へ切り替える (DEC-100)。 */
  | 'position_cycle'

/** Hold 動作モード: momentary=離したら戻す, latch=1回押しと同じ */
export type HoldMode = 'momentary' | 'latch'

/**
 * 1 ボタン分の action 設定。
 *
 * Hold 系は **Tmp / Exec で独立に保持** する設計 (2026-05-09):
 *   - `hold_tmp`   …… `hold_mode='momentary'` (Tmp) のときに有効な action
 *   - `hold_latch` …… `hold_mode='latch'`     (Exec) のときに有効な action
 *   - `hold`       …… firmware に渡す runtime-active な値 (= 上記どちらかを
 *                      `hold_mode` で選んだコピー)。Studio 上では UI 表示も
 *                      含めて hold_tmp / hold_latch を真として扱い、`hold`
 *                      は `displayLayoutIO.ts` の serialize 時に派生される。
 *
 * Tmp と Exec を別フィールドにすることで、mode 切替時に他方の値が消えず、
 * かつ UI の "selected" ハイライトが片方の menu にしか出ない (= ユーザの
 * 「両方選択されているように見える」混乱を構造的に解消)。
 */
export interface SingleButtonAction {
  short_press: ButtonActionType
  long_press: ButtonActionType
  /** runtime-active hold action (= hold_tmp or hold_latch picked by hold_mode).
   *  Studio 上では使わず、firmware への serialize 時にだけ生成する。 */
  hold?: ButtonActionType
  /** Tmp (momentary) モード時の hold action */
  hold_tmp?: ButtonActionType
  /** Exec (latch) モード時の hold action */
  hold_latch?: ButtonActionType
  hold_mode?: HoldMode
}

export type PerButtonActions = Record<string, SingleButtonAction>

export interface ButtonAction {
  short_press: ButtonActionType
  long_press: ButtonActionType
  hold?: ButtonActionType
  hold_tmp?: ButtonActionType
  hold_latch?: ButtonActionType
  hold_mode?: HoldMode
}

export type DisplayOrientation = 'normal' | 'flipped'

export interface DisplayLayout {
  grid: [number, number]
  pages: DisplayPage[]
  buttons: ButtonAction
  deviceModel?: DeviceModel
  perButtonActions?: PerButtonActions
  orientation?: DisplayOrientation
}

export interface DisplayTemplate {
  name: string
  description: string
  layout: DisplayLayout
}

/** 1 ページ分のプリセット。既存レイアウトに追加・差替するための単位。 */
export interface PagePreset {
  name: string
  description: string
  page: DisplayPage
}

export interface DisplayElementMeta {
  type: DisplayElementType
  variant?: 'standard' | 'compact' | 'bar' | 'wide' | 'medium'
  label: string
  description: string
  icon: string
}

// ========================================
// LED 設定
// ========================================

export type LedCondition =
  | 'battery_critical'
  | 'battery_low'
  | 'wifi_disconnected'
  | 'volume_mute'
  | 'app_connected'
  | 'idle_wifi'
  /** 今の装着位置が一致するとき真 (contracts display-layout.md「LED のルールの装着位置の条件」) */
  | PositionKey

/**
 * UI 上のグループ分け。
 * - `warning`: 優先度が高く、他のルールより前に発火する例外状態 (バッテリー / Wi-Fi 切断 / ミュート)
 * - `state`: 通常運用での状態遷移 (待機 ⇄ アプリ接続中)
 * - `position`: 装着位置 (`pos_<position>`)。左右の付け替えを色で見分ける用途。
 *   位置ごとの色は UI 設定の「装着位置の切り替え」の並びで決め、LED 設定では
 *   表示のオン・オフと明るさ (全部の位置で共通) だけを扱う
 *
 * `idle_fix` / `idle_volume` (mode) や `always` (fallback) は 2026-05-08 に
 * 削除した。Wi-Fi 接続中はほぼ表示されない条件のため、Studio 上で扱う
 * 価値が薄かった。ESP-NOW のみで動作させるユースケースが立ち上がった
 * 段階で再導入する想定。
 */
export type LedConditionGroup = 'warning' | 'state' | 'position'

export interface LedRule {
  id: string
  condition: LedCondition
  enabled: boolean
  color: [number, number, number]
  /** Per-rule brightness override (0-255). undefined = use globalBrightness */
  brightness?: number
  blink_sec: number
  fade: boolean
  priority: number
}

export interface LedConfig {
  /** Global brightness applied to all rules (0-255). Per-rule brightness overrides this. */
  globalBrightness: number
  rules: LedRule[]
}

export interface LedConditionMeta {
  condition: LedCondition
  label: string
  description: string
  group: LedConditionGroup
}

export const LED_CONDITION_METAS: LedConditionMeta[] = [
  // 警告 (priority 高、常に最優先で発火)
  { condition: 'battery_critical',  label: 'バッテリー危険',  description: '残量 ≤5%、間もなく停止',         group: 'warning' },
  { condition: 'battery_low',       label: 'バッテリー低下',  description: '残量 ≤15%、充電推奨',             group: 'warning' },
  { condition: 'wifi_disconnected', label: 'Wi-Fi 未接続',    description: '設定済みなのに未接続',           group: 'warning' },
  { condition: 'volume_mute',       label: '音量ミュート',    description: '音量 = 0、振動しない',           group: 'warning' },
  // 状態遷移: 待機 ⇄ アプリ接続中
  { condition: 'idle_wifi',         label: '待機',             description: 'Wi-Fi 接続済み・アプリ非接続',   group: 'state' },
  { condition: 'app_connected',     label: 'アプリ接続中',     description: 'アプリから CONNECT_STATUS 受信中', group: 'state' },
  // 装着位置: 今の position が一致するとき (12 種すべて)
  ...POSITION_NAMES.map((pos): LedConditionMeta => ({
    condition: pos,
    label: `装着位置: ${messages[`position.${pos}`].ja}`,
    description: `position = ${pos}`,
    group: 'position',
  })),
]

/** 機器が読むルールの数の上限 (firmware led_controller.h の MAX_LED_RULES)。
 *  これを超えた分は機器が黙って読み捨てる。 */
export const LED_MAX_RULES = 12

/** 装着位置のルールの既定の色。左右の手首は Hapbeat のロゴのグラデーションの両端
 *  (右手首 = 左端の赤 #e22d3f、左手首 = 右端の青緑 #00516d)。ほかの位置は白。 */
const POSITION_LED_DEFAULT_COLORS: Partial<Record<PositionKey, [number, number, number]>> = {
  pos_r_wrist: [0xe2, 0x2d, 0x3f],
  pos_l_wrist: [0x00, 0x51, 0x6d],
}

/** 装着位置のルールを作るときの色 (ルールが無い位置の仮の表示にも使う)。 */
export function defaultPositionLedColor(condition: PositionKey): [number, number, number] {
  return [...(POSITION_LED_DEFAULT_COLORS[condition] ?? [255, 255, 255])] as [number, number, number]
}

/** 装着位置の条件のルールを足すときの初期値。 */
export function makePositionLedRule(condition: PositionKey): LedRule {
  return { id: condition, condition, enabled: true, color: defaultPositionLedColor(condition), brightness: 35, blink_sec: 0, fade: false, priority: 5 }
}

/** 装着位置の条件 (`pos_<position>`) か。 */
export function isPositionLedCondition(condition: LedCondition): condition is PositionKey {
  return (POSITION_NAMES as readonly string[]).includes(condition)
}

/** 装着位置のルールの一覧 (config の並びのまま)。 */
export function positionLedRules(config: LedConfig): LedRule[] {
  return config.rules.filter((r) => isPositionLedCondition(r.condition))
}

/** 装着位置のルールを返す (無ければ undefined)。 */
export function findPositionLedRule(config: LedConfig, condition: PositionKey): LedRule | undefined {
  return config.rules.find((r) => r.condition === condition)
}

/** 装着位置のルールを足す。既にある・上限 (LED_MAX_RULES) に達しているときは元のまま返す。
 *  表示のオン・オフと明るさは、ほかの装着位置のルールに合わせる
 *  (LED 設定の「装着位置」は全部の位置で 1 つのチェックと 1 つの明るさ)。 */
export function addPositionLedRule(config: LedConfig, condition: PositionKey, color?: [number, number, number]): LedConfig {
  if (findPositionLedRule(config, condition) || config.rules.length >= LED_MAX_RULES) return config
  const sibling = positionLedRules(config)[0]
  const rule: LedRule = {
    ...makePositionLedRule(condition),
    ...(sibling ? { enabled: sibling.enabled, brightness: sibling.brightness } : {}),
    ...(color ? { color } : {}),
  }
  return { ...config, rules: [...config.rules, rule] }
}

/** 装着位置の色の表示のオン・オフ (LED 設定のチェック)。全部の装着位置のルールをそろえる。
 *  色はそのまま残すので、オンに戻すと前の色で点く。 */
export function setPositionLedsEnabled(config: LedConfig, enabled: boolean): LedConfig {
  return { ...config, rules: config.rules.map((r) => isPositionLedCondition(r.condition) ? { ...r, enabled } : r) }
}

/** 装着位置の色の明るさ (0-255)。全部の装着位置のルールで共通。 */
export function setPositionLedBrightness(config: LedConfig, brightness: number): LedConfig {
  return { ...config, rules: config.rules.map((r) => isPositionLedCondition(r.condition) ? { ...r, brightness } : r) }
}

/** 装着位置のルールの色を決める (UI 設定の「装着位置の切り替え」の各行だけが呼ぶ)。
 *  ルールが無ければ既定 (makePositionLedRule) で作る。
 *  `null` は「なし」= ルールを消す (その位置はアプリ接続状態の色に戻る)。 */
export function setPositionLedColor(config: LedConfig, condition: PositionKey, color: [number, number, number] | null): LedConfig {
  if (color === null) return removePositionLedRule(config, condition)
  if (!findPositionLedRule(config, condition)) return addPositionLedRule(config, condition, color)
  return { ...config, rules: config.rules.map((r) => r.condition === condition ? { ...r, color } : r) }
}

/** 装着位置のルールを消す。無ければ元のまま返す。 */
export function removePositionLedRule(config: LedConfig, condition: PositionKey): LedConfig {
  if (!findPositionLedRule(config, condition)) return config
  return { ...config, rules: config.rules.filter((r) => r.condition !== condition) }
}

export const DEFAULT_LED_RULES: LedRule[] = [
  { id: 'battery_critical',  condition: 'battery_critical',  enabled: true, color: [255, 0, 0],   blink_sec: 0.5, fade: false, priority: 1 },
  { id: 'battery_low',       condition: 'battery_low',       enabled: true, color: [255, 120, 0], blink_sec: 2,   fade: true,  priority: 2 },
  { id: 'wifi_disconnected', condition: 'wifi_disconnected', enabled: true, color: [255, 200, 0], blink_sec: 1,   fade: false, priority: 3 },
  { id: 'volume_mute',       condition: 'volume_mute',       enabled: true, color: [180, 0, 255], blink_sec: 0,   fade: false, priority: 4 },
  // 装着位置 (左右の手首): 警告より下、待機・アプリ接続の表示より上 (ファームの既定の並びと同じ)
  makePositionLedRule('pos_r_wrist'),
  makePositionLedRule('pos_l_wrist'),
  { id: 'idle_wifi',         condition: 'idle_wifi',         enabled: true, color: [0, 60, 0],    blink_sec: 0,   fade: false, priority: 6 },
  { id: 'app_connected',     condition: 'app_connected',     enabled: true, color: [0, 0, 80],    blink_sec: 2,   fade: true,  priority: 7 },
]

// ========================================
// Volume 設定
// ========================================

export type VolumeDirection = 'ascending' | 'descending'

export interface VolumeConfig {
  steps: number
  direction: VolumeDirection
  default_level: number
}

export const DEFAULT_VOLUME_CONFIG: VolumeConfig = {
  steps: 24,
  direction: 'ascending',
  default_level: 12,
}

// ========================================
// その他 UI 設定 (OLED 輝度 / Hold 時間)
// ========================================

/**
 * Studio の "UI 設定" モーダルにまとめている本体側 UI パラメータ。
 *
 * Hold タイミングは 3 段階で制御する:
 *
 *   t=0                        press 開始 (LED は通常の rule 色)
 *   t=hold_feedback_start_ms    LED が hold_feedback_color に切替、最大輝度
 *                              (= hold_feedback_brightness) からスタート
 *   t=hold_ms                  線形に 0 まで減衰 → hold アクション発火
 *
 * `hold_feedback_start_ms` < `hold_ms` を必ず満たすこと。
 *
 * 発火予告は **指定色の輝度を線形にフェードアウト** することで表現する。
 *   - 進捗が連続的に分かる (徐々に暗くなる)
 *   - 0 (= 完全消灯) で発火する瞬間に明確な区切りができる
 *   - 色は LED rule とは別系統で固定指定 (hold 中だと一目で分かる)
 *   - 輝度は別軸で調整可能 (LED 設定の global brightness とは独立)
 *
 * - `oled_brightness`: 1=Low / 2=Mid / 3=High。
 * - `hold_ms`: 発火時間 (default 1000)。
 * - `hold_feedback_start_ms`: 色切替 + 輝度減衰開始時刻 (default 300)。
 * - `hold_feedback_color`: 切替時の色 (default `[0, 255, 255]` = 純 cyan)。
 *   raw RGB 値で持つが、実際の出力は brightness で scale される。
 * - `hold_feedback_brightness`: 切替直後の輝度 (raw 0-255、default 30 ≈ 12%)。
 *   LED 設定の global brightness とは独立。デバイスが顔の近くにある前提で
 *   控えめのデフォルトにしてある。
 * - `hold_show_oled_indicator`: hold 待機中 OLED に "Hold..." を出すか
 *   (default false — 短押し時の pos/group 切替表示を遮らないため)。
 * - `position_cycle`: ボタンの動作 `position_cycle` が順に切り替える装着位置
 *   (Position 語彙 `pos_*` の並び、DEC-100)。空なら何もしない。
 */
export interface UiSettings {
  oled_brightness: 1 | 2 | 3
  hold_ms: number
  hold_feedback_start_ms: number
  hold_feedback_color: [number, number, number]
  hold_feedback_brightness: number
  hold_show_oled_indicator: boolean
  position_cycle: string[]
}

export const DEFAULT_UI_SETTINGS: UiSettings = {
  oled_brightness: 2,
  hold_ms: 1000,
  hold_feedback_start_ms: 300,
  hold_feedback_color: [0, 255, 255],   // 純 cyan (brightness で scale される)
  hold_feedback_brightness: 30,         // raw 0-255、default ≈ 12%
  hold_show_oled_indicator: false,
  position_cycle: [],
}

/**
 * 要素の幅 = 文字数（1セル = 1文字 = 8px）
 *
 * OLED: 128x32px, フォント: 8x16px (ASCII)
 * → 16文字/行 × 2行
 * → font_scale=2 → 16x32px → 8文字/行 × 1行
 *
 * [幅, 高さ] = [文字数, 行数]
 * 各要素の幅はプレビュー文字列の文字数と完全一致させること
 */
export const ELEMENT_FIXED_SIZES: Record<DisplayElementType, [number, number]> = {
  volume: [6, 1],            // "vol:05"    6文字
  volume_mode: [3, 1],       // "Fix"/"Var" 3文字
  battery: [4, 1],           // " 85%"      4文字 (数値%表示, standard)
  wifi_status: [5, 1],       // "W:---"     5文字 (standard), compact 同
  wifi_ssid: [8, 1],         // "MySSID__"  標準 8文字 (compact=4, wide=16)
  connection_status: [4, 1], // "[--]"      4文字 (compact), standard "[OK]App_" 8文字
  ip_address: [6, 1],        // ".0.147"   標準 6文字 (compact=4, wide=13)。
                             // 同 LAN は前半オクテットが被るため右から N 文字切出し
                             // (3rd オクテットも被ることが多いので standard は 6 で十分)
  firmware_version: [8, 1],  // " v0.1.0" 標準 8文字 (compact=6)。
                             // device は左 truncate / 右 pad で width に追従。
  device_name: [5, 1],       // "Duo-1"     standard 5文字 (compact=4, wide=16)
  app_name: [8, 1],          // "MyApp__"   標準 8文字 (compact=4, wide=16)
  player_number: [4, 1],     // "P:01"      4文字
  position: [8, 1],          // "pos:neck"  標準 8文字 (compact=4, wide=16)。
                             // 数値ではなく NVS の pos_xxx 名を表示
  page_indicator: [3, 1],    // "1/2"       3文字
  group_id: [5, 1],          // "Gr:01"     5文字 (2 桁ゼロ埋め、player_number と統一)
  address: [8, 1],           // "prefix__"  標準 8文字 (compact=4, wide=16)。
                             // 表示は address の prefix 部分のみ
                             // (player_/pos は別要素として持つため重複させない)
  custom_text: [8, 1],       // 任意の固定テキスト (element.text)。S/M/L = 4/8/16
  alert_limit_mode: [10, 1], // 制限モード/全て再生 (受信機)。standard=10 / compact=4
  mqtt_status: [4, 1],       // "[OK]"/"[NG]" 4文字。ブローカー接続時のみ OK (受信機)
  pwm_bias_state: [8, 1],    // "Bias:OFF" 8文字。compact は "B:--" 4文字 (Band Wireless PWM実験)
  pwm_bias_value: [8, 1],    // "Bias:10%" 8文字。compact は "10%" 4文字 (Band Wireless PWM実験)
  average_power: [8, 1],     // "P~1.2W"。compact は "1.2W" 4文字
  estimated_runtime: [8, 1], // "T~245m"。compact は "245m" 4文字
}

/** Get element size considering variant. Battery "bar" variant is wider. */
export function getElementSize(type: DisplayElementType, variant?: string): [number, number] {
  if (type === 'battery' && variant === 'bar') return [8, 1] // "BAT[||||]" 8文字
  if (type === 'app_name') {
    // app_name は 3 サイズ展開:
    //   compact = 4 文字 (短いプロジェクト名)
    //   standard (default) = 8 文字
    //   wide = 16 文字 (行全体)
    if (variant === 'compact') return [4, 1]
    if (variant === 'wide') return [16, 1]
    return [8, 1]
  }
  if (type === 'address') {
    // address は prefix (player_ より前の部分) のみ表示。3 サイズ展開:
    //   compact = 4 文字 / standard (default) = 8 文字 / wide = 16 文字
    if (variant === 'compact') return [4, 1]
    if (variant === 'wide') return [16, 1]
    return [8, 1]
  }
  if (type === 'wifi_ssid') {
    // SSID は左から N 文字。4/8/16 の 3 サイズ展開。
    if (variant === 'compact') return [4, 1]
    if (variant === 'wide') return [16, 1]
    return [8, 1]
  }
  if (type === 'ip_address') {
    // IP は右から N 文字 (同 LAN は前半オクテットが被るので右側ほど重要)。
    // compact=4 (".147"), standard=6 (".0.147"), wide=13 (フル IP).
    if (variant === 'compact') return [4, 1]
    if (variant === 'wide') return [13, 1]
    return [6, 1]
  }
  if (type === 'position') {
    // pos_xxx 名を表示。標準=8 (e.g. "pos:neck"), compact=4 (名前のみ),
    // wide=16 (フル prefix 付き)。
    if (variant === 'compact') return [4, 1]
    if (variant === 'wide') return [16, 1]
    return [8, 1]
  }
  if (type === 'firmware_version') {
    // 'v0.1.0' (= 6 文字) が基本で 8 文字なら左 pad で右寄せ。
    // wide は不要 (semver 以上の長さは想定しない)。
    if (variant === 'compact') return [6, 1]
    return [8, 1]
  }
  if (type === 'device_name') {
    // ホスト名 (NVS の dev_name)。4 サイズ展開 (4/5/8/16):
    //   compact  = 4 文字  (e.g. "Duo1")
    //   standard = 5 文字  (default。DuoWL 標準レイアウト name col0 + player col6 で衝突しない幅)
    //   medium   = 8 文字  (e.g. "Duo-Neck")
    //   wide     = 16 文字 (1 行全部、e.g. "MyHapbeat-Neck01")
    // firmware は elem.width に合わせて左から N 文字を切出し / 右 pad (variant は不問)。
    if (variant === 'compact') return [4, 1]
    if (variant === 'medium') return [8, 1]
    if (variant === 'wide') return [16, 1]
    return [5, 1]
  }
  if (type === 'custom_text') {
    // 任意の固定テキスト。3 サイズ展開 (他のテキスト要素と統一):
    //   compact = 4 / standard (default) = 8 / wide = 16 文字幅。
    // firmware は width*8px のピクセル境界でクリップ (全角は 2 セル消費)。
    if (variant === 'compact') return [4, 1]
    if (variant === 'wide') return [16, 1]
    return [8, 1]
  }
  if (type === 'alert_limit_mode') {
    // 受信制限モード。compact = 制限/全て (2 全角=4 セル) /
    // standard = 制限モード/全て再生 (最長 5 全角=10 セル)。
    if (variant === 'compact') return [4, 1]
    return [10, 1]
  }
  if (type === 'pwm_bias_state') {
    // 固定バイアスの手動トグル／ホールド状態。compact=4 / standard=8。
    if (variant === 'compact') return [4, 1]
    return [8, 1]
  }
  if (type === 'pwm_bias_value') {
    // 実効バイアス。compact は数値 + % のみ、standard は Bias: 接頭辞付き。
    if (variant === 'compact') return [4, 1]
    return [8, 1]
  }
  if (type === 'average_power') {
    if (variant === 'compact') return [4, 1]
    return [8, 1]
  }
  if (type === 'estimated_runtime') {
    if (variant === 'compact') return [4, 1]
    return [8, 1]
  }
  return ELEMENT_FIXED_SIZES[type]
}
