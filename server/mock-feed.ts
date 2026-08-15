import type { Contract, FeedEvent, FeedStatus, MarketFeed, Quote } from './types.js'

const MOCK_CONTRACTS: Contract[] = [
  { conid: 1, symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ' },
  { conid: 2, symbol: 'MSFT', name: 'Microsoft Corp.', exchange: 'NASDAQ' },
  { conid: 3, symbol: 'NVDA', name: 'NVIDIA Corp.', exchange: 'NASDAQ' },
  { conid: 4, symbol: 'TSLA', name: 'Tesla Inc.', exchange: 'NASDAQ' },
  { conid: 5, symbol: 'AMZN', name: 'Amazon.com Inc.', exchange: 'NASDAQ' },
  { conid: 6, symbol: 'META', name: 'Meta Platforms Inc.', exchange: 'NASDAQ' },
]

const STARTING_PRICES = new Map([
  ['AAPL', 228.18],
  ['MSFT', 521.42],
  ['NVDA', 182.63],
  ['TSLA', 339.11],
  ['AMZN', 231.44],
  ['META', 784.29],
])

export class MockFeed implements MarketFeed {
  readonly mode = 'mock' as const
  private readonly listeners = new Set<(event: FeedEvent) => void>()
  private readonly quotes = new Map<string, Quote>()
  private active = new Set(MOCK_CONTRACTS.map((contract) => contract.symbol))
  private timer?: ReturnType<typeof setInterval>
  private feedStatus: FeedStatus = {
    mode: 'mock',
    state: 'offline',
    message: 'Mock feed stopped',
  }

  async start() {
    MOCK_CONTRACTS.forEach((contract) => {
      const last = STARTING_PRICES.get(contract.symbol) ?? 100
      this.quotes.set(contract.symbol, {
        symbol: contract.symbol,
        conid: contract.conid,
        last,
        bid: last - 0.02,
        ask: last + 0.02,
        bidSize: 200,
        askSize: 180,
        change: 0,
        changePercent: 0,
        volume: 3_000_000 + Math.round(Math.random() * 12_000_000),
        high: last * 1.008,
        low: last * 0.992,
        timestamp: Date.now(),
        availability: 'RpB',
      })
    })
    this.feedStatus = {
      mode: 'mock',
      state: 'live',
      message: 'Deterministic simulated market stream',
      connectedAt: Date.now(),
    }
    this.emit({ type: 'status', status: this.feedStatus })
    this.emit({ type: 'catalog', contracts: MOCK_CONTRACTS })
    this.timer = setInterval(() => this.tick(), 180)
  }

  async stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = undefined
  }

  async catalog() {
    return MOCK_CONTRACTS
  }

  async search(symbol: string) {
    const query = symbol.trim().toUpperCase()
    return MOCK_CONTRACTS.filter((contract) => (
      contract.symbol.includes(query) || contract.name.toUpperCase().includes(query)
    ))
  }

  async subscribe(contracts: Contract[]) {
    contracts.forEach((contract) => this.active.add(contract.symbol))
  }

  async unsubscribe(conids: number[]) {
    const ids = new Set(conids)
    MOCK_CONTRACTS.forEach((contract) => {
      if (ids.has(contract.conid)) this.active.delete(contract.symbol)
    })
  }

  onEvent(listener: (event: FeedEvent) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  status() {
    return this.feedStatus
  }

  private tick() {
    const now = Date.now()
    this.active.forEach((symbol) => {
      const previous = this.quotes.get(symbol)
      if (!previous) return
      const drift = (Math.random() - 0.492) * previous.last * 0.00045
      const last = Math.max(1, previous.last + drift)
      const open = previous.last - previous.change
      const spread = Math.max(0.01, last * 0.00008)
      const quote: Quote = {
        ...previous,
        last,
        bid: last - spread,
        ask: last + spread,
        bidSize: Math.max(1, Math.round(60 + Math.random() * 850)),
        askSize: Math.max(1, Math.round(60 + Math.random() * 850)),
        change: last - open,
        changePercent: ((last - open) / open) * 100,
        volume: previous.volume + Math.round(Math.random() * 2_400),
        high: Math.max(previous.high, last),
        low: Math.min(previous.low, last),
        timestamp: now,
      }
      this.quotes.set(symbol, quote)
      this.emit({ type: 'quote', quote })
    })
  }

  private emit(event: FeedEvent) {
    this.listeners.forEach((listener) => listener(event))
  }
}
