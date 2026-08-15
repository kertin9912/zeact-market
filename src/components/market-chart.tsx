import { RealtimeLineChart, useQuoteTimeline } from '@kertin/zeact/trade'
import { quoteStore } from '../market/quote-store'
import type { Quote } from '../market/types'

const WINDOWS = [
  { label: '30S', seconds: 30 },
  { label: '1M', seconds: 60 },
  { label: '5M', seconds: 300 },
] as const

const selectPrice = (quote: Quote) => quote.last
const selectTime = (quote: Quote) => quote.timestamp / 1_000

export default function MarketChart({ symbol }: { symbol: string }) {
  const series = useQuoteTimeline(quoteStore, symbol, {
    selectValue: selectPrice,
    selectTime,
    capacity: 2_400,
  })

  return (
    <RealtimeLineChart
      series={series}
      ariaLabel={`${symbol} real-time price chart`}
      color="#67f7c7"
      grid
      crosshair
      area
      windowSeconds={60}
      windows={WINDOWS}
      windowStyle="text"
      lineWidth={2}
    />
  )
}
