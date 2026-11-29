/** RGB (0-255 ×3) ⇄ カラーコード (#rrggbb) の変換。色の選択と文字の欄 (ColorHexInput) が使う。 */

export type Rgb = [number, number, number]

export function rgbToHex(rgb: Rgb): string {
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** `#rrggbb` / `rrggbb` / `#rgb` / `rgb` (大文字小文字どちらも、前後の空白は無視) を読む。
 *  読めなければ null。 */
export function parseHexColor(text: string): Rgb | null {
  const s = text.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(s)) {
    return [0, 1, 2].map((i) => parseInt(s[i] + s[i], 16)) as Rgb
  }
  if (/^[0-9a-f]{6}$/i.test(s)) {
    return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as Rgb
  }
  return null
}

/** 6 桁で書き終えた値か (打っている途中の 3 桁では反映しないため)。 */
export function isFullHexColor(text: string): boolean {
  return /^#?[0-9a-f]{6}$/i.test(text.trim())
}
