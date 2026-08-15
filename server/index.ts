import 'dotenv/config'
import express from 'express'
import { createServer } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import { IbkrFeed } from './ibkr-feed.js'
import { MockFeed } from './mock-feed.js'
import type { Contract, FeedEvent, FeedMode, MarketFeed } from './types.js'

const port = Number(process.env.PORT || 8787)
const mode: FeedMode = process.env.MARKET_DATA_MODE === 'ibkr' ? 'ibkr' : 'mock'
const initialSymbols = (process.env.IBKR_WATCHLIST || 'AAPL,MSFT,NVDA,TSLA,AMZN,META')
  .split(',')
  .map((symbol) => symbol.trim().toUpperCase())
  .filter(Boolean)

const feed: MarketFeed = mode === 'ibkr'
  ? new IbkrFeed(
      process.env.IBKR_BASE_URL || 'https://localhost:5000/v1/api',
      process.env.IBKR_WS_URL || 'wss://localhost:5000/v1/api/ws',
      process.env.IBKR_ALLOW_SELF_SIGNED !== 'false',
      initialSymbols,
    )
  : new MockFeed()

const app = express()
app.use(express.json())

app.get('/api/status', (_request, response) => {
  response.json(feed.status())
})

app.get('/api/catalog', async (_request, response, next) => {
  try {
    response.json(await feed.catalog())
  } catch (error) {
    next(error)
  }
})

app.get('/api/search', async (request, response, next) => {
  try {
    const symbol = String(request.query.symbol || '').slice(0, 16)
    response.json(await feed.search(symbol))
  } catch (error) {
    next(error)
  }
})

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  const message = error instanceof Error ? error.message : 'Unexpected gateway error'
  response.status(502).json({ error: message })
})

const server = createServer(app)
const clients = new Set<WebSocket>()
const stream = new WebSocketServer({ server, path: '/stream' })

function send(client: WebSocket, event: FeedEvent) {
  if (client.readyState === client.OPEN) client.send(JSON.stringify(event))
}

feed.onEvent((event) => {
  clients.forEach((client) => send(client, event))
})

stream.on('connection', async (client) => {
  clients.add(client)
  send(client, { type: 'status', status: feed.status() })
  send(client, { type: 'catalog', contracts: await feed.catalog() })

  client.on('message', (raw) => {
    try {
      const message = JSON.parse(String(raw)) as {
        type?: string
        contracts?: Contract[]
        conids?: number[]
      }
      if (message.type === 'subscribe' && message.contracts) void feed.subscribe(message.contracts)
      if (message.type === 'unsubscribe' && message.conids) void feed.unsubscribe(message.conids)
    } catch {
      send(client, {
        type: 'status',
        status: { mode, state: 'degraded', message: 'Ignored an invalid client message' },
      })
    }
  })
  client.on('close', () => clients.delete(client))
})

async function shutdown() {
  await feed.stop()
  server.close()
}

process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())

feed.start()
  .then(() => {
    server.listen(port, () => {
      console.log(`Zeact Market gateway listening on http://localhost:${port} (${mode})`)
    })
  })
  .catch((error: unknown) => {
    console.error('Unable to start market feed', error)
    server.listen(port, () => {
      console.log(`Zeact Market gateway listening in degraded mode on http://localhost:${port}`)
    })
  })
