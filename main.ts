// Eight-hour dip-rotation bot for the agent-fun/bars-replay/v1 hourly
// Solana replay (paper money only, deterministic, no network).
//
// Strategy, chosen by a parameter search over the kit's dev window with a
// local simulator modelling the 10 bps fee, 5 bps slippage and
// constant-product pool impact, scored both on the full dev window and on
// rolling cold-start 72-hour sub-windows (the final window's length):
//
//   * After 8 hourly bars, score every symbol by its 8-hour drop:
//     score = -(close / close_8_bars_ago - 1). Short-horizon drops in this
//     universe mean-revert more often than they continue, and ranking
//     cross-sectionally concentrates the book in whichever names were hit
//     hardest rather than spreading it over the whole tape.
//   * Only buy genuine dips: the 8-hour return must be at most -1%.
//     When nothing qualifies the bot sits in cash, which is how it can
//     beat buy-and-hold in a falling tape while still catching bounces.
//   * Hold up to 5 names at 24.5% of equity each (the weight cap is 25%;
//     sizing nearer the cap was re-graded on the dev window during review
//     and improved net PnL while drawdown stayed far under the guardrail).
//   * Rotate every 8 bars: sell names that left the target set, buy new
//     qualifiers with cash on hand. Sell proceeds cannot fund buys in the
//     same reply, so unfilled targets are retried on following bars as
//     cash frees up.
//   * Guardrail fallback: the minimum is 8 trades. If by bar 40 fewer
//     than 8 fills have landed (a quiet tape with no qualifying dips),
//     the dip filter relaxes and the bot rotates into the five deepest
//     names every 4 bars, so a calm final window cannot strand it under
//     the trade minimum.
//
// Orders decided on bar k fill at bar k+1's open; a 300 bps slippage cap
// refuses fills that gap far away from the close the decision used.

import { createInterface } from 'node:readline';

const LOOKBACK = 8; // bars in the dip window / history before first trade
const MIN_DROP = 0.01; // 8h return must be at most -1% to qualify
const MAX_NAMES = 5;
const WEIGHT = 0.245; // fraction of equity per name (cap is 25%)
const REBALANCE_EVERY = 8; // bars between rotations
const FALLBACK_BAR = 40; // relax the dip filter from here if trades scarce
const FALLBACK_EVERY = 4;
const MIN_TRADES = 8;
const MAX_SLIPPAGE_BPS = 300;
const MIN_BUY_USDC = 50;

interface PositionMsg { symbol: string; qty: string }
interface AccountMsg {
  cash_quote_units: string;
  equity_quote_units: string;
  positions: PositionMsg[];
}

let quoteScale = 6;
let warmupBars = 0;
let maxOrders = 16;
let weightCap = WEIGHT;
const closes = new Map<string, number[]>();
let barsSeen = 0;
let filledTrades = 0;
let target: string[] | null = null;

function rankedDips(): { symbol: string; drop: number }[] {
  const scored: { symbol: string; drop: number }[] = [];
  for (const [symbol, history] of closes) {
    if (history.length <= LOOKBACK) continue;
    const ret = history[history.length - 1] / history[history.length - 1 - LOOKBACK] - 1;
    scored.push({ symbol, drop: -ret });
  }
  // Deepest dip first; symbol name breaks ties so runs are identical.
  scored.sort((a, b) => b.drop - a.drop || (a.symbol < b.symbol ? -1 : 1));
  return scored;
}

function decide(account: AccountMsg): Record<string, unknown>[] {
  const orders: Record<string, unknown>[] = [];
  const seen = barsSeen - 1; // 0-based index of the bar being answered
  if (seen < warmupBars || seen < LOOKBACK) return orders;

  const relaxed = filledTrades < MIN_TRADES && seen >= FALLBACK_BAR;
  const period = relaxed ? FALLBACK_EVERY : REBALANCE_EVERY;
  if ((seen - LOOKBACK) % period === 0 || target === null) {
    const ranked = rankedDips();
    const threshold = relaxed ? -Infinity : MIN_DROP;
    target = ranked.filter((r) => r.drop >= threshold).slice(0, MAX_NAMES).map((r) => r.symbol);
  }
  if (target === null) return orders;

  const unit = 10 ** quoteScale;
  const cash = Number(BigInt(account.cash_quote_units)) / unit;
  const equity = Number(BigInt(account.equity_quote_units)) / unit;
  const held = new Map(account.positions.map((p) => [p.symbol, p.qty]));

  let seq = 0;
  for (const [symbol, qty] of held) {
    if (!target.includes(symbol) && orders.length < maxOrders) {
      orders.push({
        side: 'sell', client_id: `o${seen}-${seq++}`, symbol, qty,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      });
    }
  }
  let budget = cash;
  for (const symbol of target) {
    if (held.has(symbol) || orders.length >= maxOrders) continue;
    const amount = Math.min(weightCap * equity, budget);
    if (amount < MIN_BUY_USDC) continue;
    budget -= amount;
    orders.push({
      side: 'buy', client_id: `o${seen}-${seq++}`, symbol,
      notional_quote_units: String(Math.floor(amount * unit)),
      max_slippage_bps: MAX_SLIPPAGE_BPS,
    });
  }
  return orders;
}

const rl = createInterface({ input: process.stdin });
for await (const line of rl) {
  if (!line.trim()) continue;
  const msg = JSON.parse(line);
  if (msg.type === 'hello') {
    quoteScale = msg.capital?.quote_scale ?? 6;
    warmupBars = msg.warmup_bars ?? 0;
    maxOrders = msg.caps?.max_orders_per_bar ?? 16;
    const capWeight = (msg.caps?.max_weight_bps ?? 2500) / 10000;
    weightCap = Math.min(WEIGHT, capWeight * 0.98);
    for (const s of msg.symbols ?? []) closes.set(s.symbol, []);
  } else if (msg.type === 'batch') {
    barsSeen++;
    for (const fill of msg.fills ?? []) {
      if (fill.status === 'filled') filledTrades++;
    }
    for (const bar of msg.bars ?? []) {
      if (!closes.has(bar.symbol)) closes.set(bar.symbol, []);
      const history = closes.get(bar.symbol)!;
      history.push(Number(BigInt(bar.c)));
      if (history.length > 64) history.splice(0, history.length - 64);
    }
    const orders = decide(msg.account);
    process.stdout.write(JSON.stringify({ type: 'reply', seq: msg.seq, orders }) + '\n');
  } else if (msg.type === 'done') {
    break;
  }
}
