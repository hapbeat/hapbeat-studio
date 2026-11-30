import { createPortal } from 'react-dom'
import type { LedConfig, LedConditionGroup, LedConditionMeta, LedRule } from '@/types/display'
import { LED_CONDITION_METAS, positionLedRules, setPositionLedBrightness, setPositionLedsEnabled } from '@/types/display'
import type { MessageId } from '@/i18n/messages'
import { BRIGHTNESS_STEPS, rawToStep, stepToRaw } from '@/utils/ledBrightness'
import { ColorHexInput } from '@/components/common/ColorHexInput'
import { rgbToHex } from '@/utils/colorHex'
import './LedConfigModal.css'
import { useI18n } from '@/i18n/I18nProvider'

const GROUP_ORDER: LedConditionGroup[] = ['warning', 'position', 'state']

interface LedConfigModalProps {
  ledConfig: LedConfig
  onLedChange: (config: LedConfig) => void
  /** 装着位置の色を決める UI 設定を開く (この画面は閉じる) */
  onOpenUiSettings?: () => void
  onClose: () => void
}

// brightness 0-255 ⇄ 10 段階 step の変換は `@/utils/ledBrightness` に集約
// (UI 設定モーダルの「変化色の明るさ」スライダと同じ感覚で輝度を選べる)。

export function LedConfigModal({ ledConfig, onLedChange, onOpenUiSettings, onClose }: LedConfigModalProps) {
  const { t } = useI18n()
  const globalBrightness = ledConfig.globalBrightness ?? 255

  const updateRule = (id: string, patch: Partial<LedRule>) => {
    onLedChange({
      ...ledConfig,
      rules: ledConfig.rules.map((r) => r.id === id ? { ...r, ...patch } : r),
    })
  }

  // 装着位置: 位置ごとの色は UI 設定の「装着位置の切り替え」で決める。
  // ここは表示のオン・オフと明るさ (全部の位置で共通) だけ。
  const posRules = positionLedRules(ledConfig)
  const posEnabled = posRules.some((r) => r.enabled)
  const posStep = rawToStep(posRules[0]?.brightness ?? globalBrightness)

  const setGlobalBrightness = (raw: number) => {
    onLedChange({ ...ledConfig, globalBrightness: raw })
  }

  const globalStep = rawToStep(globalBrightness)

  return createPortal(
    <>
      <div className="modal-overlay" onClick={onClose} />
      <div className="led-config-modal is-narrow">
        <div className="modal-header">
          <h3>{t('led.modal.title')}</h3>
          <button className="modal-close" onClick={onClose}>x</button>
        </div>

        <div className="modal-body">
          {/* Global Brightness */}
          <div className="led-global-brightness">
            <div className="led-global-brightness-header">
              <span className="led-global-brightness-label">{t('led.globalBrightness')}</span>
              <span className="led-global-brightness-value">{globalStep} / {BRIGHTNESS_STEPS}</span>
            </div>
            <input
              type="range"
              min={0} max={BRIGHTNESS_STEPS} step={1}
              value={globalStep}
              onChange={(e) => setGlobalBrightness(stepToRaw(parseInt(e.target.value, 10)))}
              className="led-brightness-slider"
            />
            <span className="led-setting-hint">
              {t('led.globalHint')}
            </span>
          </div>

          <div className="led-rules">
            {GROUP_ORDER.map((group) => {
              const label = group === 'warning' ? t('led.warning') : group === 'position' ? t('led.position') : t('led.state')
              const note = group === 'warning' ? t('led.warningNote') : group === 'position' ? t('led.positionNote') : t('led.stateNote')
              const groupMetas = LED_CONDITION_METAS.filter((m) => m.group === group)
              if (groupMetas.length === 0) return null
              return (
                <div key={group}>
                  <div className="led-group-heading">{label}</div>
                  {note && <div className="led-group-note">{note}</div>}

                  {/* state グループには遷移図を出して双方向に行き来することを示す */}
                  {group === 'state' && (
                    <div className="led-state-flow">
                      <b>{t('led.idle')}</b><span className="arrow" aria-label={t('led.flowAria')}>⇄</span><b>{t('led.connected')}</b>
                    </div>
                  )}

                  {group === 'position' ? (
                    <div className="led-rule-grid">
                      <div className={`led-rule ${posEnabled ? '' : 'disabled'}`}>
                        <div className="led-rule-header">
                          <label className="led-rule-toggle">
                            <input
                              type="checkbox"
                              checked={posEnabled}
                              disabled={posRules.length === 0}
                              onChange={(e) => onLedChange(setPositionLedsEnabled(ledConfig, e.target.checked))}
                            />
                            <span className="led-rule-name">{t('led.positionShow')}</span>
                          </label>
                        </div>
                        <div className="led-position-colors">
                          {posRules.length === 0 ? (
                            <span className="led-setting-hint">{t('led.positionEmpty')}</span>
                          ) : posRules.map((r) => (
                            <span key={r.id} className="led-position-color" title={`${r.condition} ${rgbToHex(r.color)}`}>
                              <span className="led-position-swatch" style={{ background: rgbToHex(r.color) }} />
                              {t(`position.${r.condition}` as MessageId)}
                            </span>
                          ))}
                        </div>
                        {posEnabled && (
                          <div className="led-rule-settings">
                            <div className="led-setting led-setting-brightness">
                              <span>{t('led.brightness')}</span>
                              <input
                                type="range"
                                min={0} max={BRIGHTNESS_STEPS} step={1}
                                value={posStep}
                                onChange={(e) => onLedChange(setPositionLedBrightness(ledConfig, stepToRaw(parseInt(e.target.value, 10))))}
                                className="led-brightness-slider small"
                              />
                              <span className="led-brightness-num">{posStep}</span>
                            </div>
                          </div>
                        )}
                        <div className="led-position-where">
                          <span className="led-setting-hint">{t('led.positionWhere')}</span>
                          {onOpenUiSettings && (
                            <button type="button" className="btn btn-sm" onClick={onOpenUiSettings}>
                              {t('led.openUiSettings')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                  <div className="led-rule-grid">
                  {groupMetas.map((meta: LedConditionMeta) => {
                    const rule = ledConfig.rules.find((r) => r.condition === meta.condition)
                    if (!rule) return null
                    const hasOverride = rule.brightness !== undefined
                    const effectiveRaw = hasOverride ? rule.brightness! : globalBrightness
                    const effectiveStep = rawToStep(effectiveRaw)
                    return (
                      <div key={rule.id} className={`led-rule ${rule.enabled ? '' : 'disabled'}`}>
                        <div className="led-rule-header">
                          <label className="led-rule-toggle">
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                            />
                            <span className="led-rule-priority" title={t('led.priority', { priority: rule.priority })}>
                              #{rule.priority}
                            </span>
                            <span className="led-rule-name">{meta.label}</span>
                          </label>
                          <span className="led-rule-desc">{meta.description}</span>
                        </div>
                        {rule.enabled && (
                          <div className="led-rule-settings">
                            <label className="led-setting led-setting-color">
                              <span>{t('led.color')}</span>
                              <ColorHexInput
                                value={rule.color}
                                onChange={(color) => updateRule(rule.id, { color })}
                              />
                            </label>
                            <div className="led-setting led-setting-brightness">
                              <span>{t('led.brightness')}</span><label className="led-brightness-override-toggle" title={t('led.enableOverride')}>
                                <input
                                  type="checkbox"
                                  checked={hasOverride}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      updateRule(rule.id, { brightness: globalBrightness })
                                    } else {
                                      updateRule(rule.id, { brightness: undefined })
                                    }
                                  }}
                                />
                                <span className="led-setting-hint">{t('led.individual')}</span>
                              </label>
                              <input
                                type="range"
                                min={0} max={BRIGHTNESS_STEPS} step={1}
                                value={effectiveStep}
                                disabled={!hasOverride}
                                onChange={(e) => updateRule(rule.id, { brightness: stepToRaw(parseInt(e.target.value, 10)) })}
                                className="led-brightness-slider small"
                              />
                              <span className="led-brightness-num">{effectiveStep}</span>
                            </div>
                            <label className="led-setting">
                              <span>{t('led.blink')}</span>
                              <input
                                type="number"
                                min={0} max={10} step={0.1}
                                value={rule.blink_sec}
                                onChange={(e) => updateRule(rule.id, { blink_sec: parseFloat(e.target.value) || 0 })}
                              />
                              <span className="led-setting-hint">{rule.blink_sec === 0 ? t('led.steady') : `${rule.blink_sec}s`}</span>
                            </label>
                            <label className="led-setting">
                              <span>{t('led.fade')}</span>
                              <input
                                type="checkbox"
                                checked={rule.fade}
                                onChange={(e) => updateRule(rule.id, { fade: e.target.checked })}
                              />
                              <span className="led-setting-hint">{rule.fade ? t('led.smooth') : t('led.instant')}</span>
                            </label>
                          </div>
                        )}
                      </div>
                    )
                  })}
                  </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>,
    document.body,
  )
}
