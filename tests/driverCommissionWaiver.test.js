import { describe, expect, it, vi } from "vitest";
import { changeDriverCommissionWaiver, commissionWaiverDisplay } from "../src/lib/driverCommissionWaiver";

const now = Date.parse("2026-12-01T12:00:00.000Z");
const waiver = { active: true, status: "active", durationDays: 30, grantedAt: new Date(now).toISOString(), expiresAt: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(), reason: "Recruitment" };
const account = { userId: "driver", fullName: "Synthetic Driver", approvalStatus: "approved", accountStatus: "active", driverCommissionWaiver: waiver };

describe("Driver commission waiver presentation", () => {
  it("shows the active server waiver before its exact expiry", () => {
    expect(commissionWaiverDisplay(account, now)).toMatchObject({ active: true, eligible: true, canChange: true, status: "active" });
  });
  it("does not display active at or after the exact expiry", () => {
    const end = Date.parse(waiver.expiresAt);
    expect(commissionWaiverDisplay(account, end - 1).active).toBe(true);
    expect(commissionWaiverDisplay(account, end)).toMatchObject({ active: false, status: "expired" });
    expect(commissionWaiverDisplay(account, end + 1).active).toBe(false);
  });
  it.each(["pending", "rejected", "unknown"])("does not enable a grant for %s approval", (approvalStatus) => {
    expect(commissionWaiverDisplay({ ...account, approvalStatus, driverCommissionWaiver: null }, now).canChange).toBe(false);
  });
  it.each(["suspended", "inactive", "unknown"])("does not enable a grant for %s account access", (accountStatus) => {
    expect(commissionWaiverDisplay({ ...account, accountStatus, driverCommissionWaiver: null }, now).canChange).toBe(false);
  });
  it("permits removal after a Driver is blocked, but not another grant", () => {
    expect(commissionWaiverDisplay({ ...account, accountStatus: "suspended" }, now)).toMatchObject({ active: true, eligible: false, canChange: true });
  });
  it("revocation overrides an unexpired grant", () => {
    expect(commissionWaiverDisplay({ ...account, driverCommissionWaiver: { ...waiver, active: false, status: "revoked" } }, now)).toMatchObject({ active: false, status: "revoked" });
  });
  it("does not fabricate an active state from malformed expiry", () => {
    expect(commissionWaiverDisplay({ ...account, driverCommissionWaiver: { ...waiver, expiresAt: "invalid" } }, now).active).toBe(false);
  });
  it("does not mistake the existing daily bypass for a 30-day waiver", () => {
    expect(commissionWaiverDisplay({ ...account, driverCommissionWaiver: null, driverFeeBypass: { active: true } }, now).active).toBe(false);
  });
});

describe("confirmed commission waiver changes", () => {
  it("updates the confirmed account before refreshing", async () => {
    const sequence = [];
    const mutate = vi.fn(async () => { sequence.push("mutate"); return { success: true, account }; });
    const result = await changeDriverCommissionWaiver({ userId: "driver", enabled: true, reason: "Recruitment", mutate, onConfirmed: () => sequence.push("confirm"), refresh: async () => sequence.push("refresh") });
    expect(sequence).toEqual(["mutate", "confirm", "refresh"]);
    expect(mutate).toHaveBeenCalledWith("driver", true, "Recruitment");
    expect(result.refreshWarning).toBe("");
  });
  it("never repeats a successful mutation after refresh failure", async () => {
    const mutate = vi.fn(async () => ({ success: true, account }));
    const confirmed = vi.fn();
    const result = await changeDriverCommissionWaiver({ userId: "driver", enabled: true, mutate, onConfirmed: confirmed, refresh: async () => { throw new Error("Network"); } });
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(confirmed).toHaveBeenCalledWith(account);
    expect(result.refreshWarning).toContain("confirmed and saved");
    expect(result.refreshWarning).toContain("do not repeat");
  });
  it("never claims success or automatically retries after an ambiguous network error", async () => {
    const mutate = vi.fn(async () => { throw new Error("Lost response"); });
    const confirmed = vi.fn(); const refresh = vi.fn();
    await expect(changeDriverCommissionWaiver({ userId: "driver", enabled: true, mutate, onConfirmed: confirmed, refresh })).rejects.toThrow("Lost response");
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(confirmed).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
  it.each([{ success: false, account }, { success: true, account: { ...account, userId: "other" } }, { success: true, account: { userId: "driver" } }])("rejects an incomplete or mismatched confirmation", async (result) => {
    const confirmed = vi.fn();
    await expect(changeDriverCommissionWaiver({ userId: "driver", enabled: true, mutate: async () => result, onConfirmed: confirmed, refresh: vi.fn() })).rejects.toThrow("did not confirm");
    expect(confirmed).not.toHaveBeenCalled();
  });
});
