import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { isFullHexColor, parseHexColor, rgbToHex, type Rgb } from '@/utils/colorHex'
import './ColorHexInput.css'

interface ColorHexInputProps {
  value: Rgb
  onChange: (rgb: Rgb) => void
  disabled?: boolean
  /** 値がまだ設定に無い仮の色 (例: ルールの無い装着位置の既定の色)。薄く出す */
  tentative?: boolean
  /** 色の選択 (input[type=color]) に付ける class */
  pickerClassName?: string
  title?: string
}

/**
 * 色の選択 + カラーコードの文字の欄。
 *
 * - 文字の欄は `#rrggbb` / `rrggbb` / `#rgb` を受ける。6 桁を打ち終えた時点で反映し、
 *   3 桁は Enter・フォーカスが外れた時に反映する。
 * - 不正な値は反映せず、枠の色だけで示す (文言を出して並びの高さを動かさない)。
 *   フォーカスが外れたら今の値の表示に戻す。
 * - Enter と、打ち替えた後のフォーカスの外れは、値が同じでも必ず onChange を呼ぶ
 *   (仮の色と同じ色をそのまま確定して、設定を作れるようにする)。
 */
export function ColorHexInput({ value, onChange, disabled, tentative, pickerClassName, title }: ColorHexInputProps) {
  const { t } = useI18n()
  // null = 打ち替えていない (value を表示)
  const [draft, setDraft] = useState<string | null>(null)
  const hex = rgbToHex(value)
  const text = draft ?? hex
  const invalid = draft !== null && parseHexColor(draft) === null

  const commit = (force: boolean) => {
    if (draft === null && !force) return
    const rgb = parseHexColor(text)
    if (rgb) onChange(rgb)
    setDraft(null)
  }

  return (
    <span className="color-hex-input">
      <input
        type="color"
        value={hex}
        disabled={disabled}
        onChange={(e) => {
          const rgb = parseHexColor(e.target.value)
          if (rgb) onChange(rgb)
          setDraft(null)
        }}
        className={`${pickerClassName ?? ''} ${tentative ? 'is-none' : ''}`}
        title={title}
      />
      <input
        type="text"
        value={text}
        disabled={disabled}
        spellCheck={false}
        maxLength={7}
        aria-invalid={invalid}
        title={title ?? t('color.hexTitle')}
        placeholder="#rrggbb"
        className={`color-hex-text ${invalid ? 'is-invalid' : ''} ${tentative && draft === null ? 'is-tentative' : ''}`}
        onChange={(e) => {
          const next = e.target.value
          setDraft(next)
          if (isFullHexColor(next)) {
            const rgb = parseHexColor(next)
            if (rgb) onChange(rgb)
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(true) }
          else if (e.key === 'Escape') { setDraft(null) }
        }}
        onBlur={() => commit(false)}
      />
    </span>
  )
}
