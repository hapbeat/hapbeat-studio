import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { I18nProvider } from '@/i18n/I18nProvider'
import { ColorHexInput } from './ColorHexInput'

// The node test window stub has no location; I18nProvider reads the locale from it.
beforeAll(() => { (globalThis as { location?: unknown }).location ??= { pathname: '/' } })

const render = (props: Parameters<typeof ColorHexInput>[0]) =>
  renderToStaticMarkup(createElement(I18nProvider, null, createElement(ColorHexInput, props)))

describe('ColorHexInput (色の選択 + カラーコードの欄)', () => {
  it('色の選択と文字の欄が同じ #rrggbb を出す', () => {
    const html = render({ value: [0xe2, 0x2d, 0x3f], onChange: () => {} })
    expect(html).toContain('type="color"')
    expect(html.match(/value="#e22d3f"/g)?.length).toBe(2)
    expect(html).toContain('maxLength="7"')
  })

  it('仮の色 (tentative) は両方の欄を仮の見た目にする。欄の数は変わらない', () => {
    const plain = render({ value: [0, 0x51, 0x6d], onChange: () => {}, pickerClassName: 'ui-settings-color' })
    const tentative = render({ value: [0, 0x51, 0x6d], onChange: () => {}, pickerClassName: 'ui-settings-color', tentative: true })
    expect(plain).not.toContain('is-none')
    expect(plain).not.toContain('is-tentative')
    expect(tentative).toContain('ui-settings-color is-none')
    expect(tentative).toContain('is-tentative')
    expect(tentative.match(/<input/g)?.length).toBe(plain.match(/<input/g)?.length)
  })
})
