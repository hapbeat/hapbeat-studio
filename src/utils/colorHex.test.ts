import { describe, it, expect } from 'vitest'
import { isFullHexColor, parseHexColor, rgbToHex } from './colorHex'

describe('カラーコードの読み書き', () => {
  it('# の有無・大文字小文字・前後の空白を問わず 6 桁を読む', () => {
    expect(parseHexColor('#e22d3f')).toEqual([0xe2, 0x2d, 0x3f])
    expect(parseHexColor('E22D3F')).toEqual([0xe2, 0x2d, 0x3f])
    expect(parseHexColor('  #00516D ')).toEqual([0x00, 0x51, 0x6d])
  })

  it('3 桁は各桁を 2 回並べた値として読む', () => {
    expect(parseHexColor('#f00')).toEqual([255, 0, 0])
    expect(parseHexColor('0aF')).toEqual([0, 0xaa, 0xff])
  })

  it('読めない値は null', () => {
    for (const s of ['', '#', '#ff', '#ffff', '#fffff', '#fffffff', '#gggggg', 'red', '##fff']) {
      expect(parseHexColor(s)).toBeNull()
    }
  })

  it('書き出しは小文字の #rrggbb、読み直すと同じ値', () => {
    expect(rgbToHex([0xe2, 0x2d, 0x3f])).toBe('#e22d3f')
    expect(rgbToHex([0, 0, 0])).toBe('#000000')
    expect(parseHexColor(rgbToHex([1, 128, 255]))).toEqual([1, 128, 255])
  })

  it('打ち終えた 6 桁だけを即時反映の対象にする (3 桁は確定まで待つ)', () => {
    expect(isFullHexColor('#e22d3f')).toBe(true)
    expect(isFullHexColor('e22d3f')).toBe(true)
    expect(isFullHexColor('#f00')).toBe(false)
    expect(isFullHexColor('#e22d3')).toBe(false)
  })
})
