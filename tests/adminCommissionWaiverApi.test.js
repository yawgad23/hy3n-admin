import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const identity = vi.hoisted(() => ({ currentUser: { getIdToken: vi.fn(async () => "fixture-admin-token") } }));
vi.mock("@/api/firebaseClient", () => ({ auth: identity }));
import { adminApi } from "../src/api/adminApi";
beforeEach(() => {
  identity.currentUser = { getIdToken: vi.fn(async () => "fixture-admin-token") };
  vi.stubGlobal("sessionStorage", { getItem: vi.fn(() => "fixture-proof"), removeItem: vi.fn() });
  vi.stubGlobal("window", { dispatchEvent: vi.fn() });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ success: true }) })));
});
afterEach(() => vi.unstubAllGlobals());
describe("protected commission waiver HTTP contract", () => {
  it("grants with no client-controlled expiry or duration", async () => {
    await adminApi.setDriverCommissionWaiver("driver/a", true, "Driver recruitment");
    const [path, options] = fetch.mock.calls[0];
    expect(path).toContain("/api/admin/drivers/driver%2Fa/commission-waiver");
    expect(options.method).toBe("PATCH");
    expect(options.cache).toBe("no-store");
    expect(options.headers.Authorization).toBe("Bearer fixture-admin-token");
    expect(options.headers["X-HY3N-Admin-Access"]).toBe("fixture-proof");
    expect(JSON.parse(options.body)).toEqual({ enabled: true, reason: "Driver recruitment" });
  });
  it("revokes separately from the same-day bypass", async () => {
    await adminApi.setDriverCommissionWaiver("driver", false);
    expect(fetch.mock.calls[0][0]).toContain("/commission-waiver");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ enabled: false, reason: "" });
  });
  it("does not automatically retry an already-active grant", async () => {
    fetch.mockResolvedValue({ ok: false, status: 409, json: async () => ({ code: "COMMISSION_WAIVER_ALREADY_ACTIVE", error: "Waiver already active" }) });
    await expect(adminApi.setDriverCommissionWaiver("driver", true, "Recruitment")).rejects.toMatchObject({ status: 409 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("does not issue a request without administrator sign-in", async () => {
    identity.currentUser = null;
    await expect(adminApi.setDriverCommissionWaiver("driver", true, "Recruitment")).rejects.toThrow("Sign in");
    expect(fetch).not.toHaveBeenCalled();
  });
});
