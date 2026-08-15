import { startTransition, useCallback, useEffect, useRef, useState } from 'react'
import { quoteStore } from './quote-store'
import type { Contract, FeedEvent, FeedStatus } from './types'

const INITIAL_STATUS: FeedStatus = {
  mode: 'mock',
  state: 'connecting',
  message: 'Opening market stream',
}

export function useMarketStream() {
  const [status, setStatus] = useState(INITIAL_STATUS)
  const [catalog, setCatalog] = useState<Contract[]>([])
  const [ticks, setTicks] = useState(0)
  const ticksRef = useRef(0)
  const socketRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    let active = true
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const streamUrl = `${protocol}//${window.location.host}/stream`

    const connect = () => {
      if (!active) return
      const socket = new WebSocket(streamUrl)
      socketRef.current = socket

      socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data)) as FeedEvent
        if (message.type === 'quote') {
          quoteStore.push(message.quote)
          ticksRef.current += 1
          return
        }
        startTransition(() => {
          if (message.type === 'status') setStatus(message.status)
          if (message.type === 'catalog') setCatalog(message.contracts)
        })
      })
      socket.addEventListener('close', () => {
        if (!active) return
        setStatus((current) => ({ ...current, state: 'offline', message: 'Reconnecting market stream' }))
        reconnectTimer = setTimeout(connect, 1_500)
      })
    }

    connect()
    const tickCounter = setInterval(() => {
      const nextTicks = ticksRef.current
      startTransition(() => setTicks(nextTicks))
    }, 1_000)

    return () => {
      active = false
      if (reconnectTimer) clearTimeout(reconnectTimer)
      clearInterval(tickCounter)
      socketRef.current?.close()
    }
  }, [])

  const subscribe = useCallback((contracts: Contract[]) => {
    socketRef.current?.send(JSON.stringify({ type: 'subscribe', contracts }))
  }, [])

  return { catalog, setCatalog, status, subscribe, ticks }
}
