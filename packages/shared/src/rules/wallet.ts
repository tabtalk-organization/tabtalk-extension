import { NEW_ACCOUNT_MS } from './accounts.ts';
import { MINUTE_MS, DAY_MS, HOUR_MS } from '../units.ts';
/** Chain IDs; admits wallet bindings and deployed payment networks. */
export const SUPPORTED_CHAINS = [56, 31337, 97] as const;
/** Whole TABS; defaults the operator tip settings (three quick amounts, the middle one preselected, and the custom maximum). */
export const TIP_DEFAULTS = { options: ['500000', '2000000', '5000000'], max: '400000000' } as const;
/** Whole TABS; caps the operator custom tip maximum. */
export const TIP_MAX_CAP = '4000000000';
/** Chain IDs; restricts production deployment choices to BNB Chain and its testnet. */
export const PRODUCTION_CHAINS = [SUPPORTED_CHAINS[0], SUPPORTED_CHAINS[2]] as const;
/** Milliseconds; hides prices and warns operators when the chain head is stale. */
export const CHAIN_PRICE_MAX_AGE_MS = 5 * MINUTE_MS;
/** Whole TABS per payment and UTC day; defaults operator quick-pay settings. */
export const QUICK_PAY_DEFAULTS = { single: '10000000', daily: '40000000' } as const;
/** Whole TABS per payment and UTC day; caps operator quick-pay settings, ten times the defaults for price moves. */
export const QUICK_PAY_LIMITS = { single: '100000000', daily: '400000000' } as const;
/** Claims per transaction; bounds automatic packet settlement. */
export const SETTLE_BATCH = 20;
/** Counts and milliseconds; bounds payment orders, packet eligibility and sponsorship. */
export const CHAIN_RULES = Object.freeze({
  /** Whole TABS; the smallest transfer or tip, matching the escrow minimum share so dust payments cannot spend sponsored gas. */
  minPayment: 1,
  /** Milliseconds; expires unsigned payment orders. */
  orderLifetimeMs: 5 * MINUTE_MS,
  /** Milliseconds present; qualifies room packet claims. */
  roomStayMs: 30_000,
  /** Milliseconds of account age; qualifies room packet claims. */
  accountAgeMs: NEW_ACCOUNT_MS,
  /** Milliseconds; groups tips to the same message. */
  tipGroupMs: 30_000,
  /** Graphemes; limits a packet blessing. */
  blessingLength: 24,
  /** Active packets per token; caps simultaneous room packets. */
  maxRoomPackets: 5,
  /** Shares per packet; mirrors the escrow maximum count. */
  maxPacketCount: 100,
  /** Signed packet orders per account per hour; limits packet creation. */
  packetsPerHour: 10,
  /** Claims per account per UTC day; limits room packet grabs. */
  roomClaimsPerDay: 20,
  /** Transactions per account per UTC day; defaults operator sponsorship settings. */
  dailySponsoredLimit: 50,
});
/** Milliseconds by packet kind; closes grabbing before escrow settlement. */
export const PACKET_LIFETIMES = { team: DAY_MS, room: HOUR_MS } as const;
/** Milliseconds; allows assigned shares to settle before escrow refunds. */
export const PACKET_SETTLEMENT_MS = 2 * HOUR_MS;
/** Transactions per account per UTC day; bounds operator sponsorship settings. */
export const SPONSORED_DAILY_LIMIT = { min: 0, max: 10_000 } as const;
/** WBNB in wei; defaults the operator minimum market depth for displaying prices. */
export const CHAIN_MINIMUM_LIQUIDITY = '0';
