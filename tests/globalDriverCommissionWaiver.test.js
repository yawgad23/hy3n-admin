import { afterEach, describe, expect, it, vi } from "vitest";
import { changeGlobalDriverCommissionWaiver, globalCommissionWaiverDisplay, globalCommissionWaiverSettings } from "../src/lib/globalDriverCommissionWaiver";

const now = Date.parse("2026-12-01T12:00:00.000Z");
const waiver = { active: true, status: "active", durationDays: 30, grantedAt: new Date(now).toISOString(), expiresAt: "2026-12-31T12:00:00.000Z", remainingMs: 30 * 24 * 60 * 60 * 1000, reason: "Recruitment", grantedBy: "fixture-admin", revokedAt: null, revokedBy: null, scope: "all_approved_drivers" };
const revoked = { ...waiver, active: false, status: "revoked", revokedAt: "2026-12-02T12:00:00.000Z", revokedBy: "fixture-admin" };
const freezeTime = () => { vi.useFakeTimers(); vi.setSystemTime(now); };
afterEach(() => vi.useRealTimers());

describe("global commission waiver presentation", () => {
  it("uses the server ISO fields and fixed common window", () => {
    expect(globalCommissionWaiverDisplay(waiver, now)).toMatchObject({ valid: true, active: true, status: "active", expiryMs: Date.parse(waiver.expiresAt) });
  });
  it("expires exactly at the elapsed-time boundary, not midnight or stale remainingMs", () => {
    const expiry = Date.parse(waiver.expiresAt);
    expect(globalCommissionWaiverDisplay(waiver, Date.parse("2026-12-31T00:00:00Z")).active).toBe(true);
    expect(globalCommissionWaiverDisplay(waiver, expiry - 1).active).toBe(true);
    expect(globalCommissionWaiverDisplay(waiver, expiry)).toMatchObject({ valid: true, active: false, status: "expired" });
    expect(globalCommissionWaiverDisplay(waiver, expiry + 1).active).toBe(false);
  });
  it("does not start before the server grant", () => {
    expect(globalCommissionWaiverDisplay(waiver, now - 1).active).toBe(false);
    expect(globalCommissionWaiverDisplay(waiver, NaN).active).toBe(false);
  });
  it("accepts explicit server expiry and revocation as inactive history", () => {
    expect(globalCommissionWaiverDisplay({ ...waiver, active: false, status: "expired" }, now)).toMatchObject({ valid: true, active: false, status: "expired" });
    expect(globalCommissionWaiverDisplay(revoked, now)).toMatchObject({ valid: true, active: false, status: "revoked" });
    expect(globalCommissionWaiverDisplay(null, now)).toMatchObject({ valid: false, active: false, status: "none" });
  });
  it.each([
    { scope: "all_drivers" }, { scope: "driver" }, { scope: undefined },
    { durationDays: 31 }, { grantedAt: "invalid" }, { expiresAt: "invalid" },
    { expiresAt: "2026-12-31T00:00:00.000Z" }, { status: "unknown" },
    { active: "true" }, { status: "revoked" }, { revokedAt: "invalid" },
    { revokedAt: "2026-12-02T12:00:00Z" }, { revokedAt: undefined },
  ])("rejects malformed or wrong-scope server data %j", (change) => {
    expect(globalCommissionWaiverDisplay({ ...waiver, ...change }, now)).toMatchObject({ valid: false, active: false, status: "invalid" });
  });
  it("does not accept noncanonical timestamp aliases for a global grant", () => {
    expect(globalCommissionWaiverDisplay({ ...waiver, grantedAt: undefined, expiresAt: undefined, grantAlias: waiver.grantedAt, expiryAlias: waiver.expiresAt }, now).valid).toBe(false);
  });
  it("requires an explicit supported GET field; null is supported but omission is not", () => {
    expect(globalCommissionWaiverSettings({ globalDriverCommissionWaiver: null })).toEqual({ supported: true, waiver: null });
    expect(globalCommissionWaiverSettings({ globalDriverCommissionWaiver: waiver }).supported).toBe(true);
    expect(globalCommissionWaiverSettings({ globalDriverCommissionWaiver: { ...waiver, scope: "driver" } }).supported).toBe(false);
    expect(globalCommissionWaiverSettings({}).supported).toBe(false);
    expect(globalCommissionWaiverSettings({ globalDriverCommissionWaiver: undefined }).supported).toBe(false);
    expect(globalCommissionWaiverSettings(null).supported).toBe(false);
    expect(globalCommissionWaiverSettings(Object.create({ globalDriverCommissionWaiver: null })).supported).toBe(false);
  });
});

describe("confirmed global waiver mutation flow", () => {
  it("confirms the response before refreshing and never submits scope, duration or expiry", async () => {
    freezeTime();
    const sequence = [];
    const mutate = vi.fn(async () => { sequence.push("mutate"); return { success: true, changed: true, globalDriverCommissionWaiver: waiver }; });
    const result = await changeGlobalDriverCommissionWaiver({ enabled: true, reason: "Recruitment", mutate, onConfirmed: () => sequence.push("confirmed"), refresh: async () => sequence.push("refresh") });
    expect(sequence).toEqual(["mutate", "confirmed", "refresh"]);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith(true, "Recruitment");
    expect(result).toEqual({ waiver, refreshWarning: "" });
  });
  it("retains a confirmed grant after refresh failure without remutating", async () => {
    freezeTime();
    const mutate = vi.fn(async () => ({ success: true, changed: true, globalDriverCommissionWaiver: waiver }));
    let displayed = null;
    const result = await changeGlobalDriverCommissionWaiver({ enabled: true, reason: "Recruitment", mutate, onConfirmed: (value) => { displayed = value; }, refresh: async () => { throw new Error("Read failed"); } });
    expect(displayed).toBe(waiver);
    expect(result.refreshWarning).toContain("confirmed and saved");
    expect(result.refreshWarning).toContain("do not repeat");
    expect(mutate).toHaveBeenCalledTimes(1);
  });
  it.each([null, revoked])("accepts an idempotent removal response %j and retains it after read failure", async (value) => {
    const mutate = vi.fn(async () => ({ success: true, changed: false, globalDriverCommissionWaiver: value }));
    const confirmed = vi.fn();
    const result = await changeGlobalDriverCommissionWaiver({ enabled: false, reason: "Must not forward", mutate, onConfirmed: confirmed, refresh: async () => { throw new Error("Read failed"); } });
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith(false, "");
    expect(confirmed).toHaveBeenCalledWith(value);
    expect(result.waiver).toBe(value);
    expect(result.refreshWarning).toContain("do not repeat");
  });
  it.each([
    { success: false, changed: true, globalDriverCommissionWaiver: waiver },
    { success: true, globalDriverCommissionWaiver: waiver },
    { success: true, changed: "true", globalDriverCommissionWaiver: waiver },
    { success: true, changed: true },
    { success: true, changed: true, globalDriverCommissionWaiver: null },
    { success: true, changed: true, globalDriverCommissionWaiver: { ...waiver, scope: "driver" } },
    { success: true, changed: true, globalDriverCommissionWaiver: revoked },
  ])("rejects unconfirmed grant responses without retry or refresh %j", async (response) => {
    freezeTime();
    const mutate = vi.fn(async () => response); const confirmed = vi.fn(); const refresh = vi.fn();
    await expect(changeGlobalDriverCommissionWaiver({ enabled: true, reason: "Recruitment", mutate, onConfirmed: confirmed, refresh })).rejects.toThrow("did not confirm");
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(confirmed).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
  it("rejects a removal response that still says active", async () => {
    freezeTime();
    const confirmed = vi.fn();
    await expect(changeGlobalDriverCommissionWaiver({ enabled: false, mutate: async () => ({ success: true, changed: true, globalDriverCommissionWaiver: waiver }), onConfirmed: confirmed, refresh: vi.fn() })).rejects.toThrow("did not confirm");
    expect(confirmed).not.toHaveBeenCalled();
  });
  it("never retries a lost mutation response or claims confirmation", async () => {
    const mutate = vi.fn(async () => { throw new Error("Lost response"); }); const confirmed = vi.fn(); const refresh = vi.fn();
    await expect(changeGlobalDriverCommissionWaiver({ enabled: true, reason: "Recruitment", mutate, onConfirmed: confirmed, refresh })).rejects.toThrow("Lost response");
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(confirmed).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
