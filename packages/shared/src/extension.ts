/**
 * The Chrome Web Store rejects a manifest `key`, so store builds carry none; the store item keeps the ID of the key
 * uploaded with its first package. Local and unpacked builds set this public key to share that ID.
 */
export const EXTENSION_PUBLIC_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAyL6HPZMvbBbe7gLfOs62CGWPG6302Wlw17BOrYEwXnupNj8cfMAARXwtZDzMavLP4xPbGf1bv9QMInz5VvwAmpJ1RLdAyXDMqfIezZMPN/DhyoTDCxCsBFlXRJEHTMTd3ZmiEGaE7KAds4miHjLh00GNMxnX7hUA8HPjdkK1GfdnJoaYVEFdkvclrl8z8wion0shSsv+0ckUTdI2VmiRGIOVwObIjjinYtg3gC6fNdih4IeW/Myohp9rvbd6fd3U/qDRnTzdQEhGkDVDNeLZplMQSS4jNHqoij6eNDPezr1Hm4f7AGhgs0Upz/8ppc04Gd6enzqe0wT5fiZaWPjFtwIDAQAB';
export const EXTENSION_ID = 'nhmckoohbangbecejlpoebhneikgebap';
export const EXTENSION_ORIGIN = `chrome-extension://${EXTENSION_ID}`;

/** Store builds talk only to these public origins; both are fixed at build time. */
export const RELEASE_WEBSITE_ORIGIN = 'https://tabtalk.xyz';
export const RELEASE_API_ORIGIN = 'https://api.tabtalk.xyz';

/** The extension version each request to the service names: an HTTP header, and the live socket's `auth` message. */
export const EXTENSION_VERSION_HEADER = 'x-tabtalk-version';
/** A Chrome extension version: one to four dot-separated integers. */
export const EXTENSION_VERSION = /^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){0,3}$/;
/** Whether `version` is older than `minimum`. A missing or malformed version is older: it comes from a build before versions were sent. */
export function versionBelow(version: string | undefined, minimum: string) {
  if (!version || !EXTENSION_VERSION.test(version)) return true;
  const a = version.split('.').map(Number), b = minimum.split('.').map(Number);
  for (let i = 0; i < 4; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
}
