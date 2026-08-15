# Zeact Market

> A real-time US equity dashboard powered by Interactive Brokers market data and [Zeact](https://github.com/Jiupeidun/Zeact).

Zeact Market is an engineering reference for high-frequency React interfaces. It keeps IBKR authentication in a local Node gateway, normalizes Client Portal Web API messages, and pushes quote updates into Zeact's symbol-scoped external store and bounded Canvas time series.

The project starts in a zero-credential simulated mode, so the complete UI and streaming path work immediately. Switch one environment variable to connect an authenticated IBKR Client Portal Gateway.

## Highlights

- Live last, bid, ask, sizes, day change, range, and volume
- Symbol-scoped React subscriptions through `@kertin/zeact/trade`
- Frame-coalesced quote publication and bounded real-time chart history
- Search and contract resolution through IBKR `/iserver/secdef/search`
- IBKR `smd` WebSocket subscription renewal before the current 10-minute limit
- Local gateway boundary: IBKR cookies and session state never enter the browser
- Responsive dark trading interface with a built-in mock feed

## Architecture

```mermaid
flowchart LR
    IBKR["IBKR Client Portal Gateway"] -->|"smd WebSocket"| GW["Node market gateway"]
    MOCK["Simulated feed"] --> GW
    GW -->|"Normalized quotes"| WS["Browser WebSocket"]
    WS --> STORE["Zeact quote store"]
    STORE --> ROWS["Symbol-scoped rows"]
    STORE --> SERIES["Bounded time series"]
    SERIES --> CANVAS["RealtimeLineChart canvas"]
```

The transport cadence and React render cadence are deliberately separate. The gateway may receive frequent partial IBKR messages, while Zeact merges symbol patches and publishes at most once per animation frame.

## Quick start

Requirements: Node.js 20.18.1 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The default `mock` mode produces a continuous multi-symbol stream without an IBKR account.

Run the full validation suite:

```bash
npm run check
```

## Connect Interactive Brokers

IBKR requires an active, funded IBKR Pro account and the appropriate market-data subscriptions for real-time data. Paper accounts can be used for API testing, but market-data entitlements still follow the associated account and username.

1. Download and start the IBKR Client Portal Gateway.
2. Open `https://localhost:5000` and complete login plus two-factor authentication.
3. Copy the example environment file:

   ```bash
   cp .env.example .env
   ```

4. Set `MARKET_DATA_MODE=ibkr` in `.env`.
5. Start the app with `npm run dev`.

Default IBKR endpoints:

```text
REST       https://localhost:5000/v1/api
WebSocket  wss://localhost:5000/v1/api/ws
```

The gateway calls `/tickle` to validate and retain the session, performs the required `/iserver/accounts` preflight, resolves watchlist symbols to contract IDs, and subscribes with messages shaped like:

```text
smd+265598+{"fields":["31","55","70","71","82","83","84","85","86","87","88","6509"]}
```

Relevant IBKR field mapping:

| Field | Meaning |
| --- | --- |
| `31` | Last price |
| `70` / `71` | Day high / low |
| `82` / `83` | Change / change percent |
| `84` / `86` | Bid / ask price |
| `88` / `85` | Bid / ask size |
| `87` | Daily volume |
| `6509` | Market-data availability |

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MARKET_DATA_MODE` | `mock` | Select `mock` or `ibkr` |
| `PORT` | `8787` | Local Node gateway port |
| `IBKR_BASE_URL` | `https://localhost:5000/v1/api` | Client Portal REST base |
| `IBKR_WS_URL` | `wss://localhost:5000/v1/api/ws` | Client Portal WebSocket |
| `IBKR_WATCHLIST` | `AAPL,MSFT,NVDA,TSLA,AMZN,META` | Initial symbols resolved after login |
| `IBKR_ALLOW_SELF_SIGNED` | `true` | Accept the local gateway's default certificate |

Set `IBKR_ALLOW_SELF_SIGNED=false` when the gateway is behind a trusted certificate.

## Performance design

The implementation follows the Vercel React performance guidance requested for this project:

- The heavy chart path is split with `React.lazy` and `Suspense`.
- Quote rows are module-level memoized components, never inline component definitions.
- Each row uses Zeact's `useSyncExternalStore`-based symbol subscription.
- Tick counters stay in refs and update the visible counter once per second.
- Non-urgent catalog and status updates use React transitions.
- Formatting objects and chart selectors are hoisted out of render paths.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run the gateway and Vite app together |
| `npm run dev:gateway` | Run only the Node market gateway |
| `npm run dev:web` | Run only the Vite client |
| `npm test` | Run IBKR normalization tests |
| `npm run lint` | Run Oxlint over client and server |
| `npm run build` | Type-check and create a production client build |
| `npm run check` | Lint, test, and build |

## Important limitations

- This is a market-data dashboard, not an order-entry system.
- Client Portal Gateway allows one active brokerage session per username across IBKR services.
- Live quotes require the appropriate IBKR market-data subscription; otherwise IBKR may return delayed, frozen, or unavailable status.
- IBKR maintenance windows and session expiry require reconnect handling in a production deployment.
- Market data may be delayed. Nothing in this repository is investment advice.

## References

- [IBKR Client Portal Web API v1.0](https://ibkrcampus.com/campus/ibkr-api-page/cpapi-v1/)
- [IBKR Web API changelog](https://ibkrcampus.com/campus/ibkr-api-page/web-api-changelog/)
- [IBKR market-data subscriptions](https://ibkrcampus.com/campus/ibkr-api-page/market-data-subscriptions/)
- [Zeact source and documentation](https://github.com/Jiupeidun/Zeact)
- [Vercel React Best Practices skill](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices)

## License

MIT
