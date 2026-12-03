import { FetchOptions, SimpleAdapter } from "../../adapters/types";
import { CHAINS, chainTotals, fetchDay, START } from "./api";

// LuckyLayer's swaps on Solana (through Jupiter or DFlow) and six EVM chains (through KyberSwap). Fees and refunds are
// in fees/luckylayer.ts. Source: ./api.ts.
const fetch = async (options: FetchOptions) => {
  const dailyVolume = options.createBalances();
  dailyVolume.addUSDValue(chainTotals(options).volumeUsd);
  return { dailyVolume };
};

const adapter: SimpleAdapter = {
  version: 1,
  fetch,
  prefetch: fetchDay as any,
  chains: Object.keys(CHAINS),
  start: START,
  methodology: {
    Volume: "USD value of the input of every swap made on luckylayer.io, fee included, counted on the UTC day of its block. Solana: every confirmed swap, the input priced with Jupiter's price when LuckyLayer recorded it (else at build time, else the output's value). EVM: every swap LuckyLayer matched to one of its coin-flip swap quotes, priced with KyberSwap's input value; EVM swaps at the flat 0.25% fee are not recorded yet and not counted.",
  },
};

export default adapter;
