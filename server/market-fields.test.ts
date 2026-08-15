import { describe, expect, it } from 'vitest'
import { normalizeIbkrQuote, parseIbkrNumber } from './market-fields.js'

describe('parseIbkrNumber', () => {
  it('handles IBKR prefixes, percentages, and abbreviated volume', () => {
    expect(parseIbkrNumber('C 193.18')).toBe(193.18)
    expect(parseIbkrNumber('1.82%')).toBe(1.82)
    expect(parseIbkrNumber('2.4M')).toBe(2_400_000)
  })
})

describe('normalizeIbkrQuote', () => {
  it('maps CPAPI market-data fields into a stable quote', () => {
    const quote = normalizeIbkrQuote({
      topic: 'smd+265598',
      conid: 265598,
      _updated: 1_702_334_859_712,
      '31': '193.18',
      '84': '193.06',
      '85': '120',
      '86': '193.14',
      '88': '80',
      '83': '1.82%',
      '6509': 'RpB',
    }, new Map([[265598, 'AAPL']]))

    expect(quote).toMatchObject({
      symbol: 'AAPL',
      conid: 265598,
      last: 193.18,
      bid: 193.06,
      ask: 193.14,
      bidSize: 80,
      askSize: 120,
      changePercent: 1.82,
      availability: 'RpB',
    })
  })

  it('retains previous values when IBKR sends a partial update', () => {
    const previous = normalizeIbkrQuote({ conid: 1, '31': '100', '84': '99.9' }, new Map([[1, 'TEST']]))
    const next = normalizeIbkrQuote({ conid: 1, '31': '100.5' }, new Map([[1, 'TEST']]), previous)
    expect(next?.last).toBe(100.5)
    expect(next?.bid).toBe(99.9)
  })
})
