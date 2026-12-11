/** Accept a pasted web address, including a domain without its scheme. */
export function webAddress(input: string): URL | null {
  const value = input.trim();
  if (!value || /[\s\\]/.test(value)) return null;
  const explicit = /^https?:\/\//i.test(value);
  if (!explicit && !/^(?:[^/:?#]+\.[^/:?#]+|localhost|\[[\da-f:]+\])(?::\d+)?(?:[/?#]|$)/i.test(value)) return null;
  try {
    const url = new URL(explicit ? value : `https://${value}`);
    return url.hostname && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

/** Local addresses can be opened and excerpted by hand without giving them to a reader service. */
export function canUsePageReader(url: URL): boolean {
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('[')) return /^\[[23][\da-f]{3}:/.test(host);
  if (!host.includes('.') || /\.(?:localhost|local|lan|internal|home\.arpa)$/.test(host)) return false;
  const ip = host.split('.').map(Number);
  if (ip.length !== 4 || ip.some(Number.isNaN)) return true;
  return !(ip[0] === 0 || ip[0] === 10 || ip[0] === 127 || ip[0] >= 224 ||
    (ip[0] === 100 && ip[1] >= 64 && ip[1] <= 127) || (ip[0] === 169 && ip[1] === 254) ||
    (ip[0] === 172 && ip[1] >= 16 && ip[1] <= 31) || (ip[0] === 192 && ip[1] === 168) ||
    (ip[0] === 198 && (ip[1] === 18 || ip[1] === 19)));
}
