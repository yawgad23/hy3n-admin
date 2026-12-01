import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const identity = vi.hoisted(() => ({ currentUser: { getIdToken: vi.fn(async () => "fixture-admin-token") } }));
vi.mock("@/api/firebaseClient", () => ({ auth: identity }));
import { adminApi } from "../src/api/adminApi";
beforeEach(() => {
  identity.currentUser = { getIdToken: vi.fn(async () => "fixture-admin-token") };
  vi.stubGlobal("sessionStorage", { getItem: vi.fn(() => "fixture-proof"), removeItem: vi.fn() });
  vi.stubGlobal("window", { dispatchEvent: vi.fn() });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ success: true, changed: true, globalDriverCommissionWaiver: null }) })));
});
afterEach(() => vi.unstubAllGlobals());

describe("protected global commission waiver HTTP contract", () => {
  it("sends only enabled and reason to the separate global endpoint with admin headers", async () => {
    await adminApi.setAllDriversCommissionWaiver(true, "Driver recruitment", { scope: "unapproved", expiresAt: "fake" });
    const [path, options] = fetch.mock.calls[0];
    expect(path).toMatch(/\/api\/admin\/settings\/driver-commission-waiver$/);
    expect(options.method).toBe("PATCH");
    expect(options.cache).toBe("no-store");
    expect(options.headers).toEqual({ Authorization: "Bearer fixture-admin-token", "X-HY3N-Admin-Access": "fixture-proof", "Content-Type": "application/json" });
    expect(JSON.parse(options.body)).toEqual({ enabled: true, reason: "Driver recruitment" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("removes without a reason and never routes through a Driver or daily bypass endpoint", async () => {
    await adminApi.setAllDriversCommissionWaiver(false);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ enabled: false, reason: "" });
    expect(fetch.mock.calls[0][0]).not.toContain("/drivers/");
    expect(fetch.mock.calls[0][0]).not.toContain("driver-fee-bypass");
  });
  it("reads settings fresh with authentication for status and ambiguous-success recovery", async () => {
    await adminApi.settings();
    const [path, options] = fetch.mock.calls[0];
    expect(path).toMatch(/\/api\/admin\/settings$/);
    expect(options.cache).toBe("no-store");
    expect(options.headers.Authorization).toBe("Bearer fixture-admin-token");
    expect(options.headers["X-HY3N-Admin-Access"]).toBe("fixture-proof");
    expect(options.body).toBeUndefined();
  });
  it.each([401, 403, 409, 500])("surfaces HTTP %i without automatically retrying", async (status) => {
    fetch.mockResolvedValue({ ok: false, status, json: async () => ({ code: "GLOBAL_COMMISSION_WAIVER_ERROR", error: "Fixture server error" }) });
    await expect(adminApi.setAllDriversCommissionWaiver(true, "Recruitment")).rejects.toMatchObject({ status, code: "GLOBAL_COMMISSION_WAIVER_ERROR", message: "Fixture server error" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("never retries a network error", async () => {
    fetch.mockRejectedValue(new Error("Lost response"));
    await expect(adminApi.setAllDriversCommissionWaiver(true, "Recruitment")).rejects.toThrow("Lost response");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("does not issue a request without administrator sign-in", async () => {
    identity.currentUser = null;
    await expect(adminApi.setAllDriversCommissionWaiver(true, "Recruitment")).rejects.toThrow("Sign in");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("preserves administrator access-proof invalidation", async () => {
    fetch.mockResolvedValue({ ok: false, status: 403, json: async () => ({ code: "ADMIN_ACCESS_CODE_REQUIRED", error: "Access proof required" }) });
    await expect(adminApi.setAllDriversCommissionWaiver(false)).rejects.toMatchObject({ status: 403 });
    expect(sessionStorage.removeItem).toHaveBeenCalledWith("hy3n_admin_access_proof");
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
