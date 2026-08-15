import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { useQuote } from '@kertin/zeact/trade'
import './App.css'
import { ArrowIcon, GithubIcon, PulseIcon } from './components/icons'
import { QuoteRow } from './components/quote-row'
import { SymbolSearch } from './components/symbol-search'
import { quoteStore } from './market/quote-store'
import type { Contract } from './market/types'
import { useMarketStream } from './market/use-market-stream'

const MarketChart = lazy(() => import('./components/market-chart'))

const formatInteger = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const formatClock = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

function HeroQuote({ symbol }: { symbol: string }) {
  const quote = useQuote(quoteStore, symbol)
  const positive = (quote?.changePercent ?? 0) >= 0
  return (
    <section className="hero-quote">
      <div>
        <span className="eyebrow">Selected instrument</span>
        <div className="symbol-title">
          <h1>{symbol}</h1>
          <span>US EQUITY</span>
        </div>
        <div className="hero-price">
          <strong>{quote ? `$${quote.last.toFixed(2)}` : '—'}</strong>
          <span data-positive={positive}>
            {quote ? `${positive ? '+' : ''}${quote.change.toFixed(2)} (${positive ? '+' : ''}${quote.changePercent.toFixed(2)}%)` : 'Waiting for first tick'}
          </span>
        </div>
      </div>
      <dl className="quote-metrics">
        <div><dt>Bid</dt><dd>{quote ? `$${quote.bid.toFixed(2)}` : '—'}</dd></div>
        <div><dt>Ask</dt><dd>{quote ? `$${quote.ask.toFixed(2)}` : '—'}</dd></div>
        <div><dt>Day range</dt><dd>{quote ? `${quote.low.toFixed(2)} – ${quote.high.toFixed(2)}` : '—'}</dd></div>
        <div><dt>Volume</dt><dd>{quote ? formatInteger.format(quote.volume) : '—'}</dd></div>
      </dl>
    </section>
  )
}

export default function App() {
  const { catalog, setCatalog, status, subscribe, ticks } = useMarketStream()
  const [selected, setSelected] = useState('AAPL')
  const conids = useMemo(() => new Set(catalog.map((contract) => contract.conid)), [catalog])

  const addContract = useCallback((contract: Contract) => {
    setCatalog((current) => current.some((item) => item.conid === contract.conid) ? current : [...current, contract])
    subscribe([contract])
    setSelected(contract.symbol)
  }, [setCatalog, subscribe])

  return (
    <div className="market-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Zeact Market home">
          <span className="brand-mark"><PulseIcon size={20} /></span>
          <span><strong>ZEACT</strong><small>MARKET</small></span>
        </a>
        <div className="topbar-center">
          <span className="market-session"><i /> US MARKET</span>
          <span>{formatClock.format(new Date())} CST</span>
        </div>
        <a className="source-link" href="https://github.com/kertin9912/zeact-market" target="_blank" rel="noreferrer">
          <GithubIcon /><span>View source</span>
        </a>
      </header>

      <main id="top">
        <section className="dashboard-heading">
          <div>
            <span className="eyebrow">Real-time intelligence</span>
            <h2>Market pulse,<br /><em>without the noise.</em></h2>
          </div>
          <div className="feed-card" data-state={status.state}>
            <span className="feed-pulse" />
            <div><strong>{status.mode === 'ibkr' ? 'IBKR LIVE FEED' : 'SIMULATED FEED'}</strong><small>{status.message}</small></div>
            <b>{ticks.toLocaleString()} ticks</b>
          </div>
        </section>

        <div className="dashboard-grid">
          <aside className="watchlist-panel">
            <div className="panel-heading">
              <div><span className="eyebrow">Watchlist</span><h3>US Equities</h3></div>
              <span>{catalog.length.toString().padStart(2, '0')}</span>
            </div>
            <SymbolSearch existing={conids} onAdd={addContract} />
            <div className="quote-list">
              {catalog.map((contract) => (
                <QuoteRow
                  key={contract.conid}
                  contract={contract}
                  active={contract.symbol === selected}
                  onSelect={setSelected}
                />
              ))}
            </div>
          </aside>

          <section className="chart-panel">
            <HeroQuote symbol={selected} />
            <div className="chart-stage">
              <div className="chart-label"><span>LIVE PRICE</span><i /></div>
              <Suspense fallback={<div className="chart-loading">Loading Zeact canvas…</div>}>
                <MarketChart symbol={selected} />
              </Suspense>
            </div>
            <div className="chart-footer">
              <span><i /> Frame-coalesced by <b>Zeact</b></span>
              <a href="https://github.com/Jiupeidun/Zeact" target="_blank" rel="noreferrer">Explore the engine <ArrowIcon size={15} /></a>
            </div>
          </section>
        </div>

        <section className="principles">
          <span className="eyebrow">Built for velocity</span>
          <div className="principle-grid">
            <article><b>01</b><h3>Narrow subscriptions</h3><p>Each quote row listens only to its own symbol. A tick never invalidates the whole dashboard.</p></article>
            <article><b>02</b><h3>Bounded history</h3><p>Streaming series use fixed memory and animation-frame scheduling for predictable long sessions.</p></article>
            <article><b>03</b><h3>Broker-safe boundary</h3><p>IBKR authentication stays inside the local gateway. The browser receives normalized market data only.</p></article>
          </div>
        </section>
      </main>

      <footer>
        <span>ZEACT MARKET / 2026</span>
        <span>Market data may be delayed. Not investment advice.</span>
      </footer>
    </div>
  )
}
