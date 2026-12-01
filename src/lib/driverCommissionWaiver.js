export const COMMISSION_WAIVER_REASON = "Driver recruitment — 30-day commission waiver";

// Presentation only: access and the fixed 30-day window are enforced by the API.
export function commissionWaiverDisplay(account, now = Date.now()) {
  const waiver = account?.driverCommissionWaiver;
  const expiry = typeof waiver?.expiresAt === "string" ? Date.parse(waiver.expiresAt) : NaN;
  const active = waiver?.active === true && waiver.status === "active" && Number.isFinite(expiry) && now < expiry;
  const eligible = account?.approvalStatus === "approved" && account.accountStatus === "active" && account.authDisabled !== true;
  return {
    waiver,
    active,
    eligible,
    canChange: active || eligible,
    status: active ? "active" : waiver?.status === "revoked" ? "revoked" : waiver ? "expired" : "none",
    expiryLabel: Number.isFinite(expiry)
      ? new Date(expiry).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
      : "Refresh to check expiry",
  };
}

/** Never retry a financial entitlement mutation after a failed list refresh. */
export async function changeDriverCommissionWaiver({ userId, enabled, reason, mutate, onConfirmed, refresh }) {
  const result = await mutate(userId, enabled, reason);
  if (result?.success !== true || result.account?.userId !== userId || !Object.prototype.hasOwnProperty.call(result.account, "driverCommissionWaiver")) {
    throw new Error("The server did not confirm this change. Refresh the Driver before trying again.");
  }
  onConfirmed(result.account);
  try {
    await refresh();
    return { account: result.account, refreshWarning: "" };
  } catch {
    return {
      account: result.account,
      refreshWarning: "The waiver change is confirmed and saved. The Driver list could not refresh; do not repeat the change. Use Refresh Drivers to check the latest list.",
    };
  }
}
