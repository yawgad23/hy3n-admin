import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const identity = vi.hoisted(() => ({ currentUser: { getIdToken: vi.fn(async () => "fixture-admin-token") } }));
vi.mock("@/api/firebaseClient", () => ({ auth: identity }));
import { adminApi } from "../src/api/adminApi";
const payload = { name: "Fixture Administrator", email: "Fixture@Example.test", phone: "+233241234567", password: "FixtureOnly42!" };
const administrator = { name: payload.name, email: "fixture@example.test", phone: payload.phone, role: "admin", isActive: true, userId: "fixture-only" };
beforeEach(() => {
  identity.currentUser = { getIdToken: vi.fn(async () => "fixture-admin-token") };
  vi.stubGlobal("sessionStorage", { getItem: vi.fn(() => "fixture-proof"), removeItem: vi.fn(), setItem: vi.fn() });
  vi.stubGlobal("localStorage", { getItem: vi.fn(), setItem: vi.fn() });
  vi.stubGlobal("window", { dispatchEvent: vi.fn() });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 201, json: async () => ({ administrator }) })));
});
afterEach(() => vi.unstubAllGlobals());

describe("owner-protected administrator creation HTTP contract", () => {
  it("posts only identity and personal password with both administrator proofs, no-store, and normalized email", async () => {
    await expect(adminApi.createAdministrator({ ...payload, email: "  Fixture@Example.test  ", role: "owner", isActive: false, confirmPassword: payload.password })).resolves.toEqual({ administrator });
    const [path, options] = fetch.mock.calls[0];
    expect(path).toMatch(/\/api\/admin\/administrators$/);
    expect(options.method).toBe("POST");
    expect(options.cache).toBe("no-store");
    expect(options.headers).toEqual({ Authorization: "Bearer fixture-admin-token", "X-HY3N-Admin-Access": "fixture-proof", "Content-Type": "application/json" });
    expect(JSON.parse(options.body)).toEqual({ ...payload, email: "fixture@example.test" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sessionStorage.setItem).not.toHaveBeenCalled();
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });
  it.each([401, 403, 409, 500])("surfaces generic HTTP %i errors without retrying, granting access, or resetting passwords", async (status) => {
    fetch.mockResolvedValue({ ok: false, status, json: async () => ({ code: "ADMINISTRATOR_CREATE_ERROR", error: "Administrator could not be created." }) });
    await expect(adminApi.createAdministrator(payload)).rejects.toMatchObject({ status, code: "ADMINISTRATOR_CREATE_ERROR", message: "Administrator could not be created." });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).not.toMatch(/\/access\/|reset|accounts/);
  });
  it.each(["Email", "Phone"])("leaves existing %s conflicts to the protected server without overwriting the existing login", async () => {
    fetch.mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: "Administrator could not be created." }) });
    await expect(adminApi.createAdministrator(payload)).rejects.toMatchObject({ status: 409 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("rejects before fetching if signed out", async () => {
    identity.currentUser = null;
    await expect(adminApi.createAdministrator(payload)).rejects.toThrow("Sign in");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not retry an uncertain network outcome", async () => {
    fetch.mockRejectedValue(new Error("Network interrupted"));
    await expect(adminApi.createAdministrator(payload)).rejects.toThrow("Network interrupted");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("retains the server's required second dashboard access-code challenge", async () => {
    fetch.mockResolvedValue({ ok: false, status: 403, json: async () => ({ code: "ADMIN_ACCESS_CODE_REQUIRED", error: "Access proof required" }) });
    await expect(adminApi.createAdministrator(payload)).rejects.toMatchObject({ status: 403 });
    expect(sessionStorage.removeItem).toHaveBeenCalledWith("hy3n_admin_access_proof");
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
  });
  it("keeps the existing-account grant endpoint separate from login creation", async () => {
    await adminApi.updateAdministratorAccess("existing@example.test", { name: "Existing fixture", isActive: true });
    expect(fetch.mock.calls[0][0]).toMatch(/\/api\/admin\/access\/existing%40example.test$/);
    expect(fetch.mock.calls[0][1].method).toBe("PUT");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ name: "Existing fixture", isActive: true });
  });
});
