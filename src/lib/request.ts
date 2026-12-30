import { BlockList, isIP } from "node:net";

const privateNetworks = new BlockList();
privateNetworks.addSubnet("10.0.0.0", 8, "ipv4");
privateNetworks.addSubnet("172.16.0.0", 12, "ipv4");
privateNetworks.addSubnet("192.168.0.0", 16, "ipv4");
privateNetworks.addSubnet("127.0.0.0", 8, "ipv4");
privateNetworks.addSubnet("fc00::", 7, "ipv6");
privateNetworks.addSubnet("fe80::", 10, "ipv6");
privateNetworks.addAddress("::1", "ipv6");

function isPrivateIp(value: string) {
  const version = isIP(value);
  return version !== 0 && privateNetworks.check(value, version === 6 ? "ipv6" : "ipv4");
}

/**
 * Address used as the rate limit key. Clients can send CF-Connecting-IP themselves, so it
 * only counts when the operator opts in and the last hop is private, as with a Cloudflare Tunnel.
 */
export function getClientIp(request: Request) {
  if (process.env.TRUST_CF_CONNECTING_IP !== "true") {
    return getForwardedIp(request);
  }

  const cloudflareIp = request.headers.get("cf-connecting-ip")?.trim();
  const lastHop = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();

  if (cloudflareIp && isIP(cloudflareIp) && lastHop && isPrivateIp(lastHop)) {
    return cloudflareIp;
  }

  return getForwardedIp(request);
}

export function getForwardedIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const [firstIp] = forwardedFor.split(",");
    if (firstIp?.trim()) {
      return firstIp.trim();
    }
  }

  const fallbackHeaders = [
    "cf-connecting-ip",
    "x-real-ip",
    "x-client-ip",
    "x-forwarded",
    "forwarded",
  ];

  for (const header of fallbackHeaders) {
    const value = request.headers.get(header)?.trim();
    if (value) {
      return value;
    }
  }

  return "unknown";
}
