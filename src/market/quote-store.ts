import { createQuoteStore } from '@kertin/zeact/trade'
import type { Quote } from './types'

export const quoteStore = createQuoteStore<Quote>()
