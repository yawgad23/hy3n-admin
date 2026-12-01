import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
vi.stubGlobal("React", React);
afterAll(() => vi.unstubAllGlobals());
import { LifecycleAuditDialog } from "../src/components/RetentionAudit";
const account = { fullName: "Synthetic Driver" };
const event = { id: "fixture", action: "driver_commission_waiver_granted", actorType: "administrator", actorId: "fixture-admin", createdAt: "2026-12-01T12:00:00Z", commissionWaiver: { durationDays: 30, grantedAt: "2026-12-01T12:00:00Z", expiresAt: "2026-12-31T12:00:00Z", reason: "Driver recruitment" } };
const render = (events) => renderToStaticMarkup(React.createElement(LifecycleAuditDialog, { account, events, onClose: vi.fn() }));
describe("commission waiver account audit", () => {
  it("shows who granted the waiver, why and when it expires", () => {
    const html = render([event]);
    expect(html).toContain("driver commission waiver granted");
    expect(html).toContain("fixture-admin");
    expect(html).toContain("Reason: Driver recruitment");
    expect(html).toContain("Granted:");
    expect(html).toContain("Original expiry:");
    expect(html).toContain("No payment is recorded");
  });
  it("shows removal as a separate audit action", () => {
    expect(render([{ ...event, action: "driver_commission_waiver_revoked" }])).toContain("driver commission waiver revoked");
  });
  it("retains older correction and retention audit fields", () => {
    const html = render([{ ...event, commissionWaiver: null, action: "account_identity_corrected", correctedFields: ["phone"], correctionReason: "Corrected contact", retentionReviewAfter: "2026-12-31T12:00:00Z" }]);
    expect(html).toContain("Corrected: phone");
    expect(html).toContain("Corrected contact");
    expect(html).toContain("Retention review after");
    expect(html).not.toContain("Original expiry:");
  });
});
