# ZERO

Zero added platform fees. Non-custodial Solana swap UI powered by Jupiter Metis.

[Deploy to Netlify](https://app.netlify.com/start/deploy?repository=https://github.com/onasoidwqe/zero)

Set `JUPITER_API_KEY` and `SOLANA_RPC_URL` in Netlify Functions environment. Leave `ENABLE_MAINNET_SWAPS=false` until tested privately. Set true and redeploy for mainnet testing. Never publish API keys or wallet secrets. Pool fees, network fees and token-account rent may apply. This is a single-router MVP, not an independently audited aggregator. Run `npm test` and `npm run build` before deployment.
