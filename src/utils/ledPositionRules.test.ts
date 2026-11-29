import { describe, it, expect } from 'vitest'
import { INITIAL_LED_CONFIG } from './templates'
import { toFirmwareFormat, type DisplaySavedState } from './displayLayoutIO'
import { DEFAULT_SIM_STATE } from './displayPreview'
import {
  type DisplayLayout,
  LED_CONDITION_METAS,
  LED_MAX_RULES,
  makePositionLedRule,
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

  it('出荷時の既定: 右手首 = 赤・左手首 = 青、常時点灯、警告より下で接続状態より上', () => {
    const rules = INITIAL_LED_CONFIG.rules
    const r = rules.find((x) => x.condition === 'pos_r_wrist')!
    const l = rules.find((x) => x.condition === 'pos_l_wrist')!
    expect(r).toMatchObject({ enabled: true, color: [255, 0, 0], blink_sec: 0, fade: false })
    expect(l).toMatchObject({ enabled: true, color: [0, 0, 255], blink_sec: 0, fade: false })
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
    expect(fwRules.find((x) => x.condition === 'pos_r_wrist')).toMatchObject({ color: [255, 0, 0], brightness: 35, priority: 5 })
    expect(fwRules.find((x) => x.condition === 'pos_neck')).toMatchObject({ color: [0, 255, 0], brightness: 35, priority: 5 })
  })
})
