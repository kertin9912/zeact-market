export type Contract = {
  conid: number
  symbol: string
  name: string
  exchange: string
}

export type Quote = {
  symbol: string
  conid: number
  last: number
  bid: number
  ask: number
  bidSize: number
  askSize: number
  change: number
  changePercent: number
  volume: number
  high: number
  low: number
  timestamp: number
  availability: string
}

export type FeedStatus = {
  mode: 'mock' | 'ibkr'
  state: 'connecting' | 'live' | 'degraded' | 'offline'
  message: string
  connectedAt?: number
}

export type FeedEvent =
  | { type: 'quote'; quote: Quote }
  | { type: 'status'; status: FeedStatus }
  | { type: 'catalog'; contracts: Contract[] }
