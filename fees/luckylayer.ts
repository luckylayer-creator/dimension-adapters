import { FetchOptions, SimpleAdapter } from "../adapters/types";
import { CHAINS, chainTotals, fetchDay, START } from "../aggregators/luckylayer/api";

// Source: aggregators/luckylayer/api.ts. LuckyLayer's fee is a coin flip: 0.5% of the input, refunded in full from
// LuckyLayer's wallet with a 50% chance; swaps without the flip pay a flat 0.25%. All of it is the fee users pay;
// refunds go back to the traders who paid it (supply side); the rest is kept by LuckyLayer.
const SWAP_FEES = "Swap Fees";
const REFUNDS = "Swap Fees Refunded To Traders";
const KEPT = "Swap Fees To LuckyLayer";

const fetch = async (options: FetchOptions) => {
  const { feesUsd, refundsUsd, revenueUsd } = chainTotals(options);
  const dailyFees = options.createBalances();
  const dailySupplySideRevenue = options.createBalances();
  const dailyRevenue = options.createBalances();
  dailyFees.addUSDValue(feesUsd, SWAP_FEES);
  dailySupplySideRevenue.addUSDValue(refundsUsd, REFUNDS);
  dailyRevenue.addUSDValue(revenueUsd, KEPT);
  return {
    dailyFees,
    dailyUserFees: dailyFees,
    dailySupplySideRevenue,
    dailyRevenue,
    dailyProtocolRevenue: dailyRevenue,
  };
};

const FEES =
  "LuckyLayer's fee on every swap made on luckylayer.io, taken by the router (Jupiter, DFlow or KyberSwap) in the input token in the same transaction: 0.5% with a coin flip, or a flat 0.25% for swaps without it (e.g. under $5); 1% and 0.5% before 2026-11-18. The amount is what LuckyLayer's fee account received on chain, valued at the swap input's USD price. EVM swaps at the flat fee are not recorded yet and not counted. Excludes the fees of the routers and the underlying DEXs.";
const REFUNDS_TEXT =
  "Fees paid back to traders from LuckyLayer's wallet, in the same token, counted on the swap's day once the flip decided them: the whole fee for a won flip, part of it (capped) under bad-luck protection, twice the fee for a won 'double it', the whole fee for an EVM swap that landed after its hour closed, half the fee for an EVM swap on a flip quote that can't flip (e.g. a repeat).";
const KEPT_TEXT = "Fees minus refunds: what LuckyLayer kept.";

const adapter: SimpleAdapter = {
  version: 1,
  fetch,
  prefetch: fetchDay as any,
  chains: Object.keys(CHAINS),
  start: START,
  // A won "double it" refunds twice the fee, so on a quiet day refunds can exceed fees and revenue is below zero.
  allowNegativeValue: true,
  methodology: {
    Fees: FEES,
    UserFees: FEES,
    SupplySideRevenue: REFUNDS_TEXT,
    Revenue: KEPT_TEXT,
    ProtocolRevenue: KEPT_TEXT,
  },
  breakdownMethodology: {
    Fees: { [SWAP_FEES]: FEES },
    UserFees: { [SWAP_FEES]: FEES },
    SupplySideRevenue: { [REFUNDS]: REFUNDS_TEXT },
    Revenue: { [KEPT]: KEPT_TEXT },
    ProtocolRevenue: { [KEPT]: KEPT_TEXT },
  },
};

export default adapter;
