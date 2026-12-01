import { COMMISSION_WAIVER_REASON } from "@/lib/driverCommissionWaiver";

export const ALL_DRIVER_COMMISSION_WAIVER_REASON = COMMISSION_WAIVER_REASON;
export const ALL_DRIVER_WAIVER_SCOPE = "all_approved_drivers";
export const ALL_DRIVER_WAIVER_ACTION = "Waive commission for all Drivers for 30 days";
const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const owns = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);

// Presentation only; the server owns eligibility, the common window and access.
export function globalCommissionWaiverDisplay(waiver, now = Date.now()) {
  const grant = typeof waiver?.grantedAt === "string" ? Date.parse(waiver.grantedAt) : NaN;
  const expiry = typeof waiver?.expiresAt === "string" ? Date.parse(waiver.expiresAt) : NaN;
  const revoked = waiver?.revokedAt;
  const valid = waiver?.scope === ALL_DRIVER_WAIVER_SCOPE && waiver.durationDays === 30
    && Number.isFinite(grant) && Number.isFinite(expiry) && expiry - grant === WINDOW_MS
    && ["active", "expired", "revoked"].includes(waiver.status)
    && typeof waiver.active === "boolean"
    && waiver.active === (waiver.status === "active")
    && (revoked === null || (typeof revoked === "string" && Number.isFinite(Date.parse(revoked))))
    && (waiver.status === "revoked" ? revoked !== null : revoked === null);
  const active = valid && waiver.active === true && Number.isFinite(now) && now >= grant && now < expiry;
  return {
    active,
    valid,
    expiryMs: valid ? expiry : null,
    status: waiver == null ? "none" : !valid ? "invalid" : waiver.status === "revoked" ? "revoked" : active ? "active" : "expired",
    expiryLabel: valid ? new Date(expiry).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Refresh to check expiry",
  };
}

// Missing or malformed settings must not enable a financial-entitlement action.
export function globalCommissionWaiverSettings(settings) {
  const waiver = settings?.globalDriverCommissionWaiver;
  return {
    supported: owns(settings, "globalDriverCommissionWaiver") && (waiver === null || globalCommissionWaiverDisplay(waiver).valid),
    waiver: waiver ?? null,
  };
}

/** Keep a confirmed grant/removal visible even when a subsequent refresh fails. */
export async function changeGlobalDriverCommissionWaiver({ enabled, reason, mutate, onConfirmed, refresh }) {
  const result = await mutate(enabled, enabled ? reason : "");
  const waiver = result?.globalDriverCommissionWaiver;
  const display = globalCommissionWaiverDisplay(waiver);
  const stateConfirmed = enabled ? display.active : waiver === null || (display.valid && waiver.status === "revoked" && waiver.active === false);
  if (result?.success !== true || typeof result.changed !== "boolean" || !owns(result, "globalDriverCommissionWaiver") || !stateConfirmed) {
    throw new Error("The server did not confirm the all-Driver waiver change. Refresh Drivers before trying again.");
  }
  onConfirmed(waiver);
  try {
    await refresh();
    return { waiver, refreshWarning: "" };
  } catch {
    return {
      waiver,
      refreshWarning: "The all-Driver waiver change is confirmed and saved. The dashboard could not refresh; do not repeat the change. Use Refresh Drivers to check the latest status.",
    };
  }
}
