import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
vi.stubGlobal("React", React);
afterAll(() => vi.unstubAllGlobals());
import DriverCommissionWaiver from "../src/components/DriverCommissionWaiver";
const now = Date.parse("2026-12-01T12:00:00Z");
const driver = { userId: "fixture-driver", fullName: "Synthetic Driver", approvalStatus: "approved", accountStatus: "active", serviceType: "okada" };
const render = (account = driver, busy = false) => renderToStaticMarkup(React.createElement(DriverCommissionWaiver, { driver: account, onChange: vi.fn(), now, busy }));
const waiver = { active: true, status: "active", durationDays: 30, expiresAt: "2026-12-31T12:00:00Z", reason: "Recruitment" };
describe("Driver commission waiver card", () => {
  it("shows the actionable 30-day button rather than a global grant", () => {
    const html = render();
    expect(html).toContain("Waive commission for 30 days");
    expect(html).toContain("Only this Driver is affected");
    expect(html).not.toContain('disabled=""');
  });
  it("shows active expiry and removal without an extension button", () => {
    const html = render({ ...driver, driverCommissionWaiver: waiver });
    expect(html).toContain("Commission waived");
    expect(html).toContain("Remove 30-day waiver");
    expect(html).toMatch(/datetime="2026-12-31T12:00:00Z"/i);
    expect(html).toContain("your local time");
    expect(html).toContain("cannot be extended");
    expect(html).not.toContain("Waive commission for 30 days</button>");
  });
  it("keeps pending Drivers unable to grant", () => {
    const html = render({ ...driver, approvalStatus: "pending" });
    expect(html).toContain('disabled=""');
    expect(html).toContain("Approve and enable this Driver");
  });
  it("keeps removal available even if account access was later suspended", () => {
    expect(render({ ...driver, accountStatus: "suspended", driverCommissionWaiver: waiver })).not.toContain('disabled=""');
  });
  it("disables repeated clicks while saving", () => {
    const html = render(driver, true);
    expect(html).toContain('disabled=""');
    expect(html).toContain("Saving…");
  });
  it("shows an expired waiver as historical, not paid access", () => {
    expect(render({ ...driver, driverCommissionWaiver: { ...waiver, expiresAt: "2026-11-30T12:00:00Z" } })).toContain("Previous waiver expired");
  });
});
