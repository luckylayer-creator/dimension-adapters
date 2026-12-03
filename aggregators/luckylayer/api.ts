import { FetchOptions } from "../../adapters/types";
import { CHAIN } from "../../helpers/chains";
import { httpGet } from "../../utils/fetchURL";

// LuckyLayer (https://luckylayer.io, https://x.com/LuckyLayerIO): a non-custodial swap front-end. On Solana it compares
// Jupiter and DFlow routes; on six EVM chains it routes through KyberSwap. Its fee is taken by the router in the input
// token in the swap transaction: 0.5% with a coin flip that refunds the whole fee with a 50% chance, or a flat 0.25%
// for swaps without the flip, e.g. under $5 (1% and 0.5% before 2026-11-18). Refunds are paid back from LuckyLayer's
// wallet. Every flip is verifiable on https://luckylayer.io/verify.
//
// Refunds are plain transfers from a hot wallet, so the split between fees kept and fees refunded can't be read from
// the swap itself. LuckyLayer publishes its own daily rollup per chain, from its swap and refund records:
// https://api.luckylayer.io/metrics/daily?date=YYYY-MM-DD (UTC day, per chain; methodology in fees/luckylayer.ts).
// A chain's day is served with `complete: true` only once it can't change any more (every swap of it recorded and
// every flip decided); until then its numbers are null and the adapter throws.
export const METRICS_API = "https://api.luckylayer.io/metrics/daily";
export const START = "2026-11-20";

// DefiLlama chain -> the chain's key in the metrics response.
export const CHAINS: Record<string, string> = {
  [CHAIN.SOLANA]: "solana",
  [CHAIN.ETHEREUM]: "ethereum",
  [CHAIN.BASE]: "base",
  [CHAIN.BSC]: "bsc",
  [CHAIN.ARBITRUM]: "arbitrum",
  [CHAIN.POLYGON]: "polygon",
  [CHAIN.AVAX]: "avalanche",
};

type ChainDay = {
  complete: boolean;
  swaps: number | null;
  unpriced_swaps: number | null;
  volume_usd: string | null;
  fees_usd: string | null;
  refunds_usd: string | null;
  revenue_usd: string | null;
};
type Day = { date: string; complete: boolean; chains: Record<string, ChainDay> };

export type ChainTotals = { volumeUsd: number; feesUsd: number; refundsUsd: number; revenueUsd: number };

const KNOWN = new Set(Object.values(CHAINS));

// One request per day, shared by every chain (prefetch). Throws on a malformed answer and on activity on a chain
// that is not listed above, so no volume is dropped silently.
export const fetchDay = async (options: FetchOptions): Promise<Day> => {
  const day: Day = await httpGet(`${METRICS_API}?date=${options.dateString}`);
  if (!day || day.date !== options.dateString || typeof day.chains !== "object" || day.chains === null)
    throw new Error("luckylayer: unexpected metrics response");
  for (const [key, row] of Object.entries(day.chains)) {
    if (!KNOWN.has(key) && !(row?.complete === true && row.swaps === 0))
      throw new Error(`luckylayer: activity or an open day on unlisted chain ${key}`);
  }
  return day;
};

const usd = (value: string | null, what: string): number => {
  const parsed = Number(value);
  if (value === null || !Number.isFinite(parsed)) throw new Error(`luckylayer: bad ${what} ${value}`);
  return parsed;
};

// The day's totals on this DefiLlama chain. Throws while the chain's day is not complete.
export const chainTotals = (options: FetchOptions): ChainTotals => {
  const day = options.preFetchedResults as Day;
  const row = day.chains[CHAINS[options.chain]];
  if (!row) throw new Error(`luckylayer: no ${options.chain} row for ${options.dateString}`);
  if (row.complete !== true) throw new Error(`luckylayer: ${options.chain} ${options.dateString} is not complete yet`);
  const totals = {
    volumeUsd: usd(row.volume_usd, "volume"),
    feesUsd: usd(row.fees_usd, "fees"),
    refundsUsd: usd(row.refunds_usd, "refunds"),
    revenueUsd: usd(row.revenue_usd, "revenue"),
  };
  if (totals.volumeUsd < 0 || totals.feesUsd < 0 || totals.refundsUsd < 0)
    throw new Error(`luckylayer: negative totals ${JSON.stringify(row)}`);
  if (Math.abs(totals.feesUsd - totals.refundsUsd - totals.revenueUsd) > 1e-5)
    throw new Error(`luckylayer: revenue is not fees minus refunds ${JSON.stringify(row)}`);
  return totals;
};
