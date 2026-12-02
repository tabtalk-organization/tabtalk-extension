const EXPLORERS: Readonly<Record<number, string>> = { 56: 'https://bscscan.com', 97: 'https://testnet.bscscan.com' };
/** The public block explorer page for an address or transaction; undefined for a chain without one (local 31337) or a malformed value. */
export function explorerLink(chainId: number, kind: 'address' | 'tx', value: string) {
  const origin = Object.hasOwn(EXPLORERS, chainId) ? EXPLORERS[chainId] : undefined;
  if (!origin || !(kind === 'address' ? /^0x[0-9a-fA-F]{40}$/ : /^0x[0-9a-fA-F]{64}$/).test(value)) return undefined;
  return `${origin}/${kind}/${value}`;
}
