import { describe, it, expect } from 'vitest'
import { INITIAL_LED_CONFIG, migrateSavedLedConfig } from './templates'
import { toFirmwareFormat, type DisplaySavedState } from './displayLayoutIO'
import { DEFAULT_SIM_STATE } from './displayPreview'
import {
  type DisplayLayout,
  LED_CONDITION_METAS,
  LED_MAX_RULES,
  makePositionLedRule,
  addPositionLedRule,
  findPositionLedRule,
  removePositionLedRule,
  setPositionLedColor,
  defaultPositionLedColor,
  isPositionLedCondition,
  positionLedRules,
  setPositionLedBrightness,
  setPositionLedsEnabled,
  DEFAULT_LED_RULES,
  DEFAULT_VOLUME_CONFIG,
  DEFAULT_UI_SETTINGS,
} from '@/types/display'
import { POSITION_NAMES } from '@/components/devices/positions'

describe('LED の装着位置の条件 (pos_<position>)', () => {
  it('12 種の位置すべてが条件のメタにあり、表示名は「装着位置: ○○」', () => {
    const positionMetas = LED_CONDITION_METAS.filter((m) => m.group === 'position')
    expect(positionMetas.map((m) => m.condition)).toEqual([...POSITION_NAMES])
    expect(positionMetas.find((m) => m.condition === 'pos_r_wrist')?.label).toBe('装着位置: 右手首')
    expect(positionMetas.find((m) => m.condition === 'pos_l_wrist')?.label).toBe('装着位置: 左手首')
  })

  it('Studio の初期値: 右手首 = ロゴの左端 #e22d3f・左手首 = 右端 #00516d、常時点灯、警告より下で接続状態より上', () => {
    const rules = INITIAL_LED_CONFIG.rules
    const r = rules.find((x) => x.condition === 'pos_r_wrist')!
    const l = rules.find((x) => x.condition === 'pos_l_wrist')!
    expect(r).toMatchObject({ enabled: true, color: [0xe2, 0x2d, 0x3f], blink_sec: 0, fade: false })
    expect(l).toMatchObject({ enabled: true, color: [0x00, 0x51, 0x6d], blink_sec: 0, fade: false })
    // 値の出どころは defaultPositionLedColor ひとつ
    expect(r.color).toEqual(defaultPositionLedColor('pos_r_wrist'))
    expect(l.color).toEqual(defaultPositionLedColor('pos_l_wrist'))
    // 全体の明るさ (5) では見分けられないので、個別の明るさを持つ
    expect(r.brightness).toBe(35)
    expect(l.brightness).toBe(35)
    const prio = (c: string) => rules.find((x) => x.condition === c)!.priority
    for (const warn of ['battery_critical', 'battery_low', 'wifi_disconnected', 'volume_mute']) {
      expect(prio(warn)).toBeLessThan(r.priority)
    }
    expect(r.priority).toBeLessThan(prio('app_connected'))
    expect(r.priority).toBeLessThan(prio('idle_wifi'))
    expect(rules.length).toBeLessThanOrEqual(LED_MAX_RULES)
  })

  it('保存済みの設定の読み込みで未知の条件として捨てられない', () => {
    // DisplayEditor の移行処理と同じ判定 (LED_CONDITION_METAS にある条件だけ残す)
    const validConditions = new Set(LED_CONDITION_METAS.map((m) => m.condition))
    for (const pos of POSITION_NAMES) expect(validConditions.has(pos)).toBe(true)
  })

  it('足した位置のルールが機器への UI 設定にそのまま出る', () => {
    const neck = { ...makePositionLedRule('pos_neck'), color: [0, 255, 0] as [number, number, number] }
    const layout: DisplayLayout = { grid: [16, 2], pages: [{ name: 'main', elements: [] }], buttons: { short_press: 'next_page', long_press: 'none' } }
    const state: DisplaySavedState = {
      layoutByModel: { duo_wl: layout, band_wl: layout },
      deviceModel: 'band_wl',
      orientationByModel: { duo_wl: 'normal', band_wl: 'normal' },
      perButtonActions: {},
      simState: DEFAULT_SIM_STATE,
      ledConfig: { ...INITIAL_LED_CONFIG, rules: [...INITIAL_LED_CONFIG.rules, neck] },
      volumeConfig: { ...DEFAULT_VOLUME_CONFIG },
      uiSettings: { ...DEFAULT_UI_SETTINGS },
    }
    const fwRules = toFirmwareFormat(state).led.rules
    expect(fwRules.find((x) => x.condition === 'pos_r_wrist')).toMatchObject({ color: [0xe2, 0x2d, 0x3f], brightness: 35, priority: 5 })
    expect(fwRules.find((x) => x.condition === 'pos_neck')).toMatchObject({ color: [0, 255, 0], brightness: 35, priority: 5 })
  })
})

describe('装着位置の LED の色の共有の処理 (LED 設定と UI 設定の並びが同じルールを使う)', () => {
  const base = { globalBrightness: 5, rules: INITIAL_LED_CONFIG.rules }

  it('ルールが無い位置に色を付けると、既定 (明るさ 35・優先度 5・常灯) で作る', () => {
    const next = setPositionLedColor(base, 'pos_chest', [0, 255, 0])
    expect(findPositionLedRule(next, 'pos_chest')).toEqual({ ...makePositionLedRule('pos_chest'), color: [0, 255, 0] })
    expect(next.rules.length).toBe(base.rules.length + 1)
  })

  it('ある位置の色を変えると、そのルールの色だけが変わる (ルールは増えない)', () => {
    const next = setPositionLedColor(base, 'pos_r_wrist', [255, 128, 0])
    expect(findPositionLedRule(next, 'pos_r_wrist')).toMatchObject({ color: [255, 128, 0], brightness: 35, priority: 5 })
    expect(next.rules.length).toBe(base.rules.length)
    expect(findPositionLedRule(next, 'pos_l_wrist')?.color).toEqual([0x00, 0x51, 0x6d])
  })

  it('「なし」(null) でルールを消す。無い位置では何も変えない', () => {
    const next = setPositionLedColor(base, 'pos_l_wrist', null)
    expect(findPositionLedRule(next, 'pos_l_wrist')).toBeUndefined()
    expect(next.rules.length).toBe(base.rules.length - 1)
    expect(removePositionLedRule(base, 'pos_neck')).toBe(base)
  })

  it('上限 (LED_MAX_RULES) に達していると新しい位置のルールは作らない', () => {
    let full = base
    for (const pos of POSITION_NAMES) full = addPositionLedRule(full, pos)
    expect(full.rules.length).toBe(LED_MAX_RULES)
    const missing = POSITION_NAMES.find((p) => !findPositionLedRule(full, p))!
    expect(setPositionLedColor(full, missing, [0, 255, 0])).toBe(full)
  })

  it('既にある位置を足しても重ならない', () => {
    expect(addPositionLedRule(base, 'pos_r_wrist')).toBe(base)
  })

  it('新しく作る位置のルールの既定の色: 右手首 = ロゴの左端 #e22d3f、左手首 = 右端 #00516d、ほかは白', () => {
    expect(makePositionLedRule('pos_r_wrist').color).toEqual([0xe2, 0x2d, 0x3f])
    expect(makePositionLedRule('pos_l_wrist').color).toEqual([0x00, 0x51, 0x6d])
    expect(makePositionLedRule('pos_neck').color).toEqual([255, 255, 255])
    const noWrists = { globalBrightness: 5, rules: base.rules.filter((r) => r.condition !== 'pos_r_wrist' && r.condition !== 'pos_l_wrist') }
    expect(findPositionLedRule(addPositionLedRule(noWrists, 'pos_l_wrist'), 'pos_l_wrist')?.color).toEqual([0x00, 0x51, 0x6d])
  })

  it('既定の色は呼ぶたびに別の配列 (ルールの色を書き換えても既定は変わらない)', () => {
    const a = defaultPositionLedColor('pos_r_wrist')
    a[0] = 0
    expect(defaultPositionLedColor('pos_r_wrist')).toEqual([0xe2, 0x2d, 0x3f])
  })

  it('仮の色と同じ色で確定しても、ルールが無い位置にはルールができる', () => {
    const noLeft = { globalBrightness: 5, rules: base.rules.filter((r) => r.condition !== 'pos_l_wrist') }
    const next = setPositionLedColor(noLeft, 'pos_l_wrist', defaultPositionLedColor('pos_l_wrist'))
    expect(findPositionLedRule(next, 'pos_l_wrist')).toEqual(makePositionLedRule('pos_l_wrist'))
  })
})

describe('LED 設定の「装着位置」: 表示のオン・オフと明るさ (全部の位置で共通)', () => {
  const base = { globalBrightness: 5, rules: INITIAL_LED_CONFIG.rules }

  it('positionLedRules は装着位置のルールだけを返す', () => {
    expect(positionLedRules(base).map((r) => r.condition)).toEqual(['pos_r_wrist', 'pos_l_wrist'])
    expect(isPositionLedCondition('pos_neck')).toBe(true)
    expect(isPositionLedCondition('app_connected')).toBe(false)
  })

  it('オフにすると全部の装着位置のルールが無効になり、色は残る。ほかのルールは変わらない', () => {
    const off = setPositionLedsEnabled(base, false)
    expect(positionLedRules(off).every((r) => !r.enabled)).toBe(true)
    expect(positionLedRules(off).map((r) => r.color)).toEqual(positionLedRules(base).map((r) => r.color))
    expect(off.rules.filter((r) => !isPositionLedCondition(r.condition))).toEqual(
      base.rules.filter((r) => !isPositionLedCondition(r.condition)))
    expect(positionLedRules(setPositionLedsEnabled(off, true)).every((r) => r.enabled)).toBe(true)
  })

  it('明るさは全部の装着位置のルールにそろえて入り、ほかのルールは変わらない', () => {
    const next = setPositionLedBrightness(base, 80)
    expect(positionLedRules(next).map((r) => r.brightness)).toEqual([80, 80])
    expect(next.rules.find((r) => r.condition === 'app_connected')).toEqual(
      base.rules.find((r) => r.condition === 'app_connected'))
  })

  it('UI 設定で新しく色を付けた位置は、今のオン・オフと明るさに合わせる', () => {
    const offDim = setPositionLedBrightness(setPositionLedsEnabled(base, false), 80)
    const added = findPositionLedRule(setPositionLedColor(offDim, 'pos_neck', [0, 255, 0]), 'pos_neck')
    expect(added).toMatchObject({ enabled: false, brightness: 80, color: [0, 255, 0], priority: 5 })
  })

  it('装着位置のルールが 1 つも無いときに足すと、既定 (オン・明るさ 35)', () => {
    const none = { globalBrightness: 5, rules: base.rules.filter((r) => !isPositionLedCondition(r.condition)) }
    expect(findPositionLedRule(addPositionLedRule(none, 'pos_neck'), 'pos_neck')).toEqual(makePositionLedRule('pos_neck'))
  })
})

describe('DEFAULT_LED_RULES の装着位置のルール', () => {
  it('右手首 = #e22d3f・左手首 = #00516d を makePositionLedRule の既定で持つ', () => {
    expect(DEFAULT_LED_RULES.find((r) => r.condition === 'pos_r_wrist')).toEqual(makePositionLedRule('pos_r_wrist'))
    expect(DEFAULT_LED_RULES.find((r) => r.condition === 'pos_l_wrist')).toEqual(makePositionLedRule('pos_l_wrist'))
  })

  it('優先度は警告より下、待機・アプリ接続の表示より上。数は上限以内、id は重ならない', () => {
    const prio = (c: string) => DEFAULT_LED_RULES.find((x) => x.condition === c)!.priority
    for (const pos of ['pos_r_wrist', 'pos_l_wrist']) {
      for (const warn of ['battery_critical', 'battery_low', 'wifi_disconnected', 'volume_mute']) {
        expect(prio(warn)).toBeLessThan(prio(pos))
      }
      expect(prio(pos)).toBeLessThan(prio('idle_wifi'))
      expect(prio(pos)).toBeLessThan(prio('app_connected'))
    }
    expect(DEFAULT_LED_RULES.length).toBeLessThanOrEqual(LED_MAX_RULES)
    expect(new Set(DEFAULT_LED_RULES.map((r) => r.id)).size).toBe(DEFAULT_LED_RULES.length)
  })
})

describe('保存済みの LED 設定の移行 (migrateSavedLedConfig)', () => {
  const full = { globalBrightness: 5, rules: INITIAL_LED_CONFIG.rules.map((r) => ({ ...r })) }

  it('「なし」で消した装着位置のルールは、開き直しても足し直さない', () => {
    const saved = setPositionLedColor(setPositionLedColor(full, 'pos_r_wrist', null), 'pos_l_wrist', null)
    const migrated = migrateSavedLedConfig(saved)
    expect(findPositionLedRule(migrated, 'pos_r_wrist')).toBeUndefined()
    expect(findPositionLedRule(migrated, 'pos_l_wrist')).toBeUndefined()
    expect(migrated.rules.length).toBe(saved.rules.length)
  })

  it('装着位置以外で保存に無い条件は、初期値で足し直す', () => {
    const saved = { ...full, rules: full.rules.filter((r) => r.condition !== 'volume_mute' && r.condition !== 'idle_wifi') }
    const migrated = migrateSavedLedConfig(saved)
    for (const c of ['volume_mute', 'idle_wifi']) {
      expect(migrated.rules.find((r) => r.condition === c)).toEqual(INITIAL_LED_CONFIG.rules.find((r) => r.condition === c))
    }
  })

  it('今の条件に無いルールは捨て、保存済みの装着位置のルール (色を変えたもの) は残す', () => {
    const recoloured = setPositionLedColor(full, 'pos_neck', [0, 255, 0])
    const saved = { ...recoloured, rules: [...recoloured.rules, { ...recoloured.rules[0], id: 'idle_espnow', condition: 'idle_espnow' as never }] }
    const migrated = migrateSavedLedConfig(saved)
    expect(migrated.rules.some((r) => r.id === 'idle_espnow')).toBe(false)
    expect(findPositionLedRule(migrated, 'pos_neck')?.color).toEqual([0, 255, 0])
    expect(migrated.globalBrightness).toBe(5)
  })
})
