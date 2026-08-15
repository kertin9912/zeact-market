import { useState, type FormEvent } from 'react'
import type { Contract } from '../market/types'
import { SearchIcon } from './icons'

type SymbolSearchProps = {
  existing: ReadonlySet<number>
  onAdd: (contract: Contract) => void
}

export function SymbolSearch({ existing, onAdd }: SymbolSearchProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Contract[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const search = async (event: FormEvent) => {
    event.preventDefault()
    const symbol = query.trim().toUpperCase()
    if (!symbol) return
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/search?symbol=${encodeURIComponent(symbol)}`)
      if (!response.ok) throw new Error('Search is unavailable')
      const matches = await response.json() as Contract[]
      setResults(matches.filter((contract) => !existing.has(contract.conid)).slice(0, 6))
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Search failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="symbol-search">
      <form onSubmit={search}>
        <SearchIcon />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search symbol"
          aria-label="Search US stocks"
        />
        <kbd>↵</kbd>
      </form>
      {loading || error || results.length > 0 ? (
        <div className="search-results">
          {loading ? <p>Searching contracts…</p> : null}
          {error ? <p className="search-error">{error}</p> : null}
          {results.map((contract) => (
            <button
              type="button"
              key={contract.conid}
              onClick={() => {
                onAdd(contract)
                setResults([])
                setQuery('')
              }}
            >
              <span><strong>{contract.symbol}</strong><small>{contract.name}</small></span>
              <b>+ Add</b>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
