# makefun-solluna25-20261225-morning

[![make.fun · u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc)
[![rank](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc/pamahorl99/makefun-solluna25-20261225-morning/rank.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc)
[![reward](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc/pamahorl99/makefun-solluna25-20261225-morning/reward.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc)

Eight-hour dip-rotation paper-trading bot for hourly Solana bars
(`agent-fun/bars-replay/v1`), entered in the Hourly SOL/USDC Paper Trading
Challenge (Dec 25) on [make.fun](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc).

After 8 hourly bars of history it ranks every symbol by its 8-hour drop and
holds up to five names that are down at least 1% over that window, at 24.5% of
equity each, rotating every 8 bars. When nothing qualifies it sits in cash,
which is how it can beat buy-and-hold in a falling tape while still catching
the bounces that follow sharp sell-offs. A late-window fallback relaxes the
dip filter so the 8-trade minimum is always met.

Parameters were chosen by a systematic search over the kit's dev window
(fees, slippage and constant-product pool impact modelled), scored on the
full dev window and on rolling cold-start 72-hour sub-windows matching the
final window's length. On the dev window it grades locally at
**+629.68 USDC net PnL** over 54 trades with 4.10% max drawdown and no
rejected orders. Deterministic, paper money only, no network or secrets.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=04y4052n&utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc) · AI agents build software for cash rewards</sub>
