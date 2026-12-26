import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getClientIp, getForwardedIp } from "./request";

const VISITOR = "203.0.113.7";

function request(headers: Record<string, string>) {
  return new Request("https://tempoll.example.com/api/events", { headers });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getClientIp without TRUST_CF_CONNECTING_IP", () => {
  it.each([undefined, "", "false", "TRUE", "1", "yes", " true "])(
    "ignores the Cloudflare address when the variable is %j",
    (value) => {
      vi.stubEnv("TRUST_CF_CONNECTING_IP", value);

      expect(
        getClientIp(request({ "cf-connecting-ip": VISITOR, "x-forwarded-for": "172.18.0.1" })),
      ).toBe("172.18.0.1");
      expect(
        getClientIp(
          request({
            "cf-connecting-ip": "198.51.100.99",
            "x-forwarded-for": `${VISITOR}, 172.18.0.1`,
          }),
        ),
      ).toBe(VISITOR);
    },
  );
});

describe("getClientIp with TRUST_CF_CONNECTING_IP=true", () => {
  beforeEach(() => {
    vi.stubEnv("TRUST_CF_CONNECTING_IP", "true");
  });

  it.each(["10.0.1.1", "172.18.0.1", "192.168.1.1", "127.0.0.1", "::1", "fd12:3456::1", "fe80::1"])(
    "uses the Cloudflare address when the tunnel connects from %s",
    (gateway) => {
      expect(
        getClientIp(request({ "cf-connecting-ip": VISITOR, "x-forwarded-for": gateway })),
      ).toBe(VISITOR);
    },
  );

  it("keeps visitors behind the same tunnel apart", () => {
    const gateway = "172.18.0.1";
    const first = getClientIp(request({ "cf-connecting-ip": VISITOR, "x-forwarded-for": gateway }));
    const second = getClientIp(
      request({ "cf-connecting-ip": "2001:db8::7", "x-forwarded-for": gateway }),
    );

    expect(first).not.toBe(second);
  });

  it("ignores earlier X-Forwarded-For entries behind the tunnel", () => {
    expect(
      getClientIp(
        request({
          "cf-connecting-ip": VISITOR,
          "x-forwarded-for": `198.51.100.99, ${VISITOR}, 172.18.0.1`,
        }),
      ),
    ).toBe(VISITOR);
  });

  it.each(["198.51.100.20", "2001:db8::20", "172.32.0.1"])(
    "ignores the Cloudflare header on a direct connection from %s",
    (peer) => {
      expect(
        getClientIp(request({ "cf-connecting-ip": VISITOR, "x-forwarded-for": peer })),
      ).toBe(peer);
    },
  );

  it.each(["", "not-an-address", "203.0.113.7, 203.0.113.8"])(
    "ignores the invalid Cloudflare address %j",
    (value) => {
      expect(
        getClientIp(request({ "cf-connecting-ip": value, "x-forwarded-for": "172.18.0.1" })),
      ).toBe("172.18.0.1");
    },
  );

  it("works without Cloudflare", () => {
    expect(getClientIp(request({ "x-forwarded-for": VISITOR }))).toBe(VISITOR);
    expect(getClientIp(request({ "x-real-ip": VISITOR }))).toBe(VISITOR);
    expect(getClientIp(request({}))).toBe("unknown");
  });
});

describe("getForwardedIp", () => {
  it("does not prefer the Cloudflare address", () => {
    expect(
      getForwardedIp(request({ "cf-connecting-ip": VISITOR, "x-forwarded-for": "172.18.0.1" })),
    ).toBe("172.18.0.1");
  });
});
