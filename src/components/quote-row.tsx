import { memo, useEffect, useRef } from 'react'
import { useQuote } from '@kertin/zeact/trade'
import { quoteStore } from '../market/quote-store'
import type { Contract } from '../market/types'

type QuoteRowProps = {
  contract: Contract
  active: boolean
  onSelect: (symbol: string) => void
}

const compactNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

export const QuoteRow = memo(function QuoteRow({ contract, active, onSelect }: QuoteRowProps) {
  const quote = useQuote(quoteStore, contract.symbol)
  const previousRef = useRef(quote?.last)
  const direction = quote && previousRef.current !== undefined
    ? quote.last > previousRef.current ? 'up' : quote.last < previousRef.current ? 'down' : 'flat'
    : 'flat'

  useEffect(() => {
    previousRef.current = quote?.last
  }, [quote?.last])

  const positive = (quote?.changePercent ?? 0) >= 0
  return (
    <button
      type="button"
      className="quote-row"
      data-active={active}
      data-direction={direction}
      onClick={() => onSelect(contract.symbol)}
    >
      <span className="quote-identity">
        <strong>{contract.symbol}</strong>
        <small>{contract.exchange}</small>
      </span>
      <span className="quote-price">{quote ? `$${quote.last.toFixed(2)}` : '—'}</span>
      <span className="quote-spread">
        <small>Bid / Ask</small>
        {quote ? `${quote.bid.toFixed(2)} / ${quote.ask.toFixed(2)}` : 'Waiting'}
      </span>
      <span className="quote-volume">
        <small>Volume</small>
        {quote ? compactNumber.format(quote.volume) : '—'}
      </span>
      <span className="quote-change" data-positive={positive}>
        {quote ? `${positive ? '+' : ''}${quote.changePercent.toFixed(2)}%` : '—'}
      </span>
    </button>
  )
})
