import type { Quote } from './types.js'

export const IBKR_MARKET_FIELDS = [
  '31',
  '55',
  '70',
  '71',
  '82',
  '83',
  '84',
  '85',
  '86',
  '87',
  '88',
  '6509',
] as const

const NUMBER_PATTERN = /-?\d[\d,.]*/

export function parseIbkrNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback
  if (typeof value !== 'string') return fallback
  const match = value.replaceAll(',', '').match(NUMBER_PATTERN)
  if (!match) return fallback
  const parsed = Number(match[0])
  if (!Number.isFinite(parsed)) return fallback
  if (value.endsWith('K')) return parsed * 1_000
  if (value.endsWith('M')) return parsed * 1_000_000
  if (value.endsWith('B')) return parsed * 1_000_000_000
  return parsed
}

export function normalizeIbkrQuote(
  payload: Record<string, unknown>,
  symbolByConid: ReadonlyMap<number, string>,
  previous?: Quote,
): Quote | undefined {
  const conid = Number(payload.conid ?? String(payload.topic ?? '').split('+')[1])
  const symbol = symbolByConid.get(conid) ?? String(payload['55'] ?? previous?.symbol ?? '')
  if (!Number.isFinite(conid) || !symbol) return undefined

  return {
    symbol,
    conid,
    last: parseIbkrNumber(payload['31'], previous?.last),
    bid: parseIbkrNumber(payload['84'], previous?.bid),
    ask: parseIbkrNumber(payload['86'], previous?.ask),
    bidSize: parseIbkrNumber(payload['88'], previous?.bidSize),
    askSize: parseIbkrNumber(payload['85'], previous?.askSize),
    change: parseIbkrNumber(payload['82'], previous?.change),
    changePercent: parseIbkrNumber(payload['83'], previous?.changePercent),
    volume: parseIbkrNumber(payload['87'], previous?.volume),
    high: parseIbkrNumber(payload['70'], previous?.high),
    low: parseIbkrNumber(payload['71'], previous?.low),
    timestamp: parseIbkrNumber(payload._updated, Date.now()),
    availability: String(payload['6509'] ?? previous?.availability ?? 'unknown'),
  }
}
