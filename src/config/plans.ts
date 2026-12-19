export const prices = {weekly:3990, monthly:6990, annual:59990} as const;
export type Cycle = keyof typeof prices;
export function isCycle(value:unknown):value is Cycle {
  return typeof value==="string" && Object.hasOwn(prices,value);
}
