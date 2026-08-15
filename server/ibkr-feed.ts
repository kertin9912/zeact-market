import { Agent, request } from 'undici'
import WebSocket from 'ws'
import { IBKR_MARKET_FIELDS, normalizeIbkrQuote } from './market-fields.js'
import type { Contract, FeedEvent, FeedStatus, MarketFeed, Quote } from './types.js'

type TickleResponse = {
  session?: string
  iserver?: {
    authStatus?: {
      authenticated?: boolean
      connected?: boolean
      competing?: boolean
      message?: string
    }
  }
}

type SearchResult = {
  conid?: number
  symbol?: string
  companyName?: string
  description?: string
  sections?: Array<{ secType?: string; exchange?: string }>
}

const SUBSCRIPTION_RENEWAL_MS = 9 * 60 * 1_000
const KEEPALIVE_MS = 50_000

export class IbkrFeed implements MarketFeed {
  readonly mode = 'ibkr' as const
  private readonly listeners = new Set<(event: FeedEvent) => void>()
  private readonly contracts = new Map<number, Contract>()
  private readonly quotes = new Map<string, Quote>()
  private readonly dispatcher: Agent
  private socket?: WebSocket
  private session?: string
  private keepaliveTimer?: ReturnType<typeof setInterval>
  private renewalTimer?: ReturnType<typeof setInterval>
  private feedStatus: FeedStatus = {
    mode: 'ibkr',
    state: 'offline',
    message: 'IBKR gateway has not started',
  }

  constructor(
    private readonly baseUrl: string,
    private readonly wsUrl: string,
    private readonly allowSelfSigned: boolean,
    private readonly initialSymbols: string[],
  ) {
    this.dispatcher = new Agent({ connect: { rejectUnauthorized: !allowSelfSigned } })
  }

  async start() {
    this.setStatus('connecting', 'Checking the Client Portal Gateway session')
    const tickle = await this.tickle()
    const auth = tickle.iserver?.authStatus
    if (!tickle.session || !auth?.authenticated || !auth.connected) {
      this.setStatus(
        'degraded',
        auth?.message || 'Authenticate at https://localhost:5000 before using IBKR mode',
      )
      return
    }

    this.session = tickle.session
    await this.getJson('/iserver/accounts')
    const resolved = await Promise.all(this.initialSymbols.map((symbol) => this.search(symbol)))
    const contracts = resolved.flatMap((matches) => matches.slice(0, 1))
    contracts.forEach((contract) => this.contracts.set(contract.conid, contract))
    this.emit({ type: 'catalog', contracts })
    await this.openSocket()
    await this.subscribe(contracts)
    this.keepaliveTimer = setInterval(() => void this.tickle(), KEEPALIVE_MS)
    this.renewalTimer = setInterval(() => this.sendSubscriptions(), SUBSCRIPTION_RENEWAL_MS)
  }

  async stop() {
    if (this.keepaliveTimer) clearInterval(this.keepaliveTimer)
    if (this.renewalTimer) clearInterval(this.renewalTimer)
    this.socket?.close()
    await this.dispatcher.close()
  }

  async catalog() {
    return [...this.contracts.values()]
  }

  async search(symbol: string) {
    const query = symbol.trim().toUpperCase()
    if (!query) return []
    const results = await this.getJson<SearchResult[]>(
      `/iserver/secdef/search?symbol=${encodeURIComponent(query)}&secType=STK&name=false`,
    )
    return results
      .filter((item) => item.conid && item.symbol)
      .map((item) => ({
        conid: Number(item.conid),
        symbol: String(item.symbol).toUpperCase(),
        name: item.companyName || item.description || String(item.symbol),
        exchange: item.sections?.find((section) => section.secType === 'STK')?.exchange || 'SMART',
      }))
  }

  async subscribe(contracts: Contract[]) {
    contracts.forEach((contract) => this.contracts.set(contract.conid, contract))
    this.sendSubscriptions(contracts)
  }

  async unsubscribe(conids: number[]) {
    conids.forEach((conid) => {
      this.socket?.send(`umd+${conid}+{}`)
      this.contracts.delete(conid)
    })
  }

  onEvent(listener: (event: FeedEvent) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  status() {
    return this.feedStatus
  }

  private async tickle() {
    const response = await this.getJson<TickleResponse>('/tickle')
    if (response.session) this.session = response.session
    return response
  }

  private async openSocket() {
    if (!this.session) throw new Error('IBKR session cookie is unavailable')
    this.socket = new WebSocket(this.wsUrl, {
      headers: {
        Cookie: `api=${this.session}`,
        Origin: 'https://localhost:5000',
      },
      rejectUnauthorized: !this.allowSelfSigned,
    })

    await new Promise<void>((resolve, reject) => {
      const socket = this.socket
      if (!socket) return reject(new Error('WebSocket was not created'))
      socket.once('open', () => {
        this.setStatus('live', 'Streaming IBKR top-of-book market data')
        resolve()
      })
      socket.once('error', reject)
    })

    this.socket.on('message', (data) => this.handleMessage(String(data)))
    this.socket.on('close', () => {
      this.setStatus('degraded', 'IBKR stream disconnected; restart after checking the session')
    })
    this.socket.on('error', (error) => {
      this.setStatus('degraded', error.message)
    })
  }

  private sendSubscriptions(contracts = [...this.contracts.values()]) {
    if (this.socket?.readyState !== WebSocket.OPEN) return
    const fields = JSON.stringify({ fields: [...IBKR_MARKET_FIELDS] })
    contracts.forEach((contract) => this.socket?.send(`smd+${contract.conid}+${fields}`))
  }

  private handleMessage(raw: string) {
    let messages: Array<Record<string, unknown>>
    try {
      const parsed: unknown = JSON.parse(raw)
      messages = Array.isArray(parsed) ? parsed : [parsed as Record<string, unknown>]
    } catch {
      return
    }

    const symbolByConid = new Map(
      [...this.contracts.values()].map((contract) => [contract.conid, contract.symbol] as const),
    )
    messages.forEach((message) => {
      if (!String(message.topic ?? '').startsWith('smd+') && !message.conid) return
      const conid = Number(message.conid ?? String(message.topic).split('+')[1])
      const symbol = symbolByConid.get(conid)
      const quote = normalizeIbkrQuote(message, symbolByConid, symbol ? this.quotes.get(symbol) : undefined)
      if (!quote) return
      this.quotes.set(quote.symbol, quote)
      this.emit({ type: 'quote', quote })
    })
  }

  private async getJson<T>(path: string, init?: { method?: string }): Promise<T> {
    const response = await request(`${this.baseUrl}${path}`, {
      method: init?.method ?? 'GET',
      dispatcher: this.dispatcher,
      headers: {
        Accept: 'application/json',
        Connection: 'keep-alive',
        Host: 'api.ibkr.com',
        'User-Agent': 'Zeact-Market/0.1',
      },
    })
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error(`IBKR ${path} returned HTTP ${response.statusCode}`)
    }
    return response.body.json() as Promise<T>
  }

  private setStatus(state: FeedStatus['state'], message: string) {
    this.feedStatus = {
      mode: 'ibkr',
      state,
      message,
      ...(state === 'live' ? { connectedAt: Date.now() } : {}),
    }
    this.emit({ type: 'status', status: this.feedStatus })
  }

  private emit(event: FeedEvent) {
    this.listeners.forEach((listener) => listener(event))
  }
}
