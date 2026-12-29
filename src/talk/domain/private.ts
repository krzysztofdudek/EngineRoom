// The talk between computers goes over private networks alone.

function numbersOf(address: string): readonly number[] | undefined {
  const parts = address.split('.');
  return parts.length === 4 && parts.every((part) => /^(0|[1-9][0-9]{0,2})$/.test(part) && Number(part) <= 255) ? parts.map(Number) : undefined;
}
/** Whether an address belongs to this computer itself or to a private network, the one of a VPN such as Tailscale too. A name is no address. */
export function isPrivate(address: string): boolean {
  const plain = address.toLowerCase().replace(/%.*$/, '');
  const [first = -1, second = -1] = numbersOf(plain.replace(/^::ffff:/, '')) ?? [];
  if (first >= 0) return first === 127 || first === 10 || (first === 172 && second >= 16 && second < 32) || (first === 192 && second === 168) || (first === 100 && second >= 64 && second < 128);
  return plain === '::1' || /^(f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):[0-9a-f:]*$/.test(plain);
}
/** An address that is written with numbers, private or not. */
export const isAddressOfNumbers = (host: string): boolean => numbersOf(host) !== undefined || host.includes(':');
