# ZERO

Zero added platform fees. A non-custodial Solana swap interface powered by Jupiter Metis. Network fees, underlying pool fees and account rent may apply.

## Deployment
Connect this repository to Netlify (main branch), set `JUPITER_API_KEY` and `SOLANA_RPC_URL` as server-side environment variables, then deploy. `ENABLE_MAINNET_SWAPS=true` enables signing after a private end-to-end test. Leave unset for quote-only mode.

[Deploy to Netlify](https://app.netlify.com/start/deploy?repository=https://github.com/onasoidwqe/zero)

No token address is published until supplied by the owner. Never commit wallet keys or API credentials.
