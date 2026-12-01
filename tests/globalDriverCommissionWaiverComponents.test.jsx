import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
vi.stubGlobal("React", React);
afterAll(() => vi.unstubAllGlobals());
const dialog = vi.hoisted(() => ({ content: null, footer: null, root: null }));
// Radix portals are not rendered by React's server renderer. Render only the
// shared dialog wrappers in this offline harness; production uses real Radix.
vi.mock("@/components/ui/dialog", () => ({
  Dialog: (props) => { dialog.root = props; return React.createElement("div", {}, props.children); },
  DialogContent: (props) => { dialog.content = props; return React.createElement("div", { role: "dialog", className: props.className }, props.children); },
  DialogHeader: ({ children }) => React.createElement("header", {}, children),
  DialogTitle: ({ children }) => React.createElement("h2", {}, children),
  DialogDescription: ({ children }) => React.createElement("p", {}, children),
  DialogFooter: (props) => { dialog.footer = props; return React.createElement("footer", {}, props.children); },
}));
vi.mock("@/api/adminApi", () => ({ adminApi: {} }));
import GlobalDriverCommissionWaiver from "../src/components/GlobalDriverCommissionWaiver";
import GlobalDriverCommissionWaiverDialog from "../src/components/GlobalDriverCommissionWaiverDialog";
import Drivers from "../src/pages/Drivers";
import { ALL_DRIVER_COMMISSION_WAIVER_REASON, ALL_DRIVER_WAIVER_ACTION } from "../src/lib/globalDriverCommissionWaiver";

const now = Date.parse("2026-12-01T12:00:00Z");
const waiver = { active: true, status: "active", durationDays: 30, grantedAt: "2026-12-01T12:00:00.000Z", expiresAt: "2026-12-31T12:00:00.000Z", reason: "Recruitment", revokedAt: null, scope: "all_approved_drivers" };
const renderPanel = (props = {}) => renderToStaticMarkup(React.createElement(GlobalDriverCommissionWaiver, { waiver: null, supported: true, onChange: vi.fn(), now, ...props }));
const renderDialog = (props = {}) => renderToStaticMarkup(React.createElement(GlobalDriverCommissionWaiverDialog, { waiver: null, enabled: true, onClose: vi.fn(), onSave: vi.fn(), ...props }));
beforeEach(() => { dialog.content = null; dialog.footer = null; dialog.root = null; });

describe("global commission waiver panel", () => {
  it("renders exactly the requested grant action as a prominent separate panel", () => {
    const html = renderPanel();
    expect(html).toContain(ALL_DRIVER_WAIVER_ACTION);
    expect(html).toContain("All-Driver 30-day commission waiver");
    expect(html).toContain("Separate from the same-day pass and individual 30-day waivers");
    expect(html).not.toContain('disabled=""');
  });
  it("shows active scope, local expiry, removal and no grant or extension button", () => {
    const html = renderPanel({ waiver });
    expect(html).toContain("Active — commission waived for all approved, active, unblocked Drivers");
    expect(html).toMatch(/datetime="2026-12-31T12:00:00.000Z"/i);
    expect(html).toContain("your local time");
    expect(html).toContain("Remove all-Driver 30-day waiver");
    expect(html).toContain("cannot be extended");
    expect(html).not.toContain(ALL_DRIVER_WAIVER_ACTION);
  });
  it("shows expired exactly at the common expiry", () => {
    const html = renderPanel({ waiver, now: Date.parse(waiver.expiresAt) });
    expect(html).toContain("Expired — the common 30-day period has ended");
    expect(html).not.toContain("Active — commission waived");
  });
  it("shows removal history and preserves individual waiver wording", () => {
    const html = renderPanel({ waiver: { ...waiver, active: false, status: "revoked", revokedAt: "2026-12-02T12:00:00Z" } });
    expect(html).toContain("Removed — individual waivers and valid passes remain unchanged");
    expect(html).toContain("Original expiry");
  });
  it.each([{ loading: true }, { busy: true }, { saving: true }, { supported: false }, { waiver: { ...waiver, scope: "all_drivers" } }])("disables the action while loading, busy or unsupported %j", (props) => {
    expect(renderPanel(props)).toContain('disabled=""');
  });
  it("renders the real Drivers page with the old same-day pass and separate new control", () => {
    const html = renderToStaticMarkup(React.createElement(Drivers));
    expect(html).toContain("All-Driver daily fee pass");
    expect(html).toContain("Pass fee for all Drivers today");
    expect(html).toContain(ALL_DRIVER_WAIVER_ACTION);
    expect(html).toContain("Every registration needs a manual administrator decision");
  });
});

describe("global commission waiver confirmation", () => {
  it("states the exact all-approved scope and common elapsed-time window", () => {
    const html = renderDialog();
    expect(html).toContain("all approved, active, unblocked Drivers across car, okada and delivery");
    expect(html).toContain("not just the filtered list or one Driver");
    expect(html).toContain("Newly manually approved Drivers are covered during the remaining window only, until the same common expiry");
    expect(html).toContain("30 × 24 hours later, not at midnight");
    expect(html).toContain("approval remains server-owned");
    expect(html).toContain("No payments are marked paid");
    expect(html).toContain("no previously paid fees are refunded");
    expect(html).toContain("no payment records are rewritten");
    expect(html).toContain("Individual 30-day waivers and same-day passes are preserved");
  });
  it("prefills the recruitment reason with 3..500 character validation", () => {
    const html = renderDialog();
    expect(html).toContain(ALL_DRIVER_COMMISSION_WAIVER_REASON);
    expect(html).toMatch(/minlength="3"/i);
    expect(html).toMatch(/maxlength="500"/i);
    expect(html).toContain('required=""');
  });
  it("cancel closes without saving and confirmation saves only the reason", () => {
    const onClose = vi.fn(); const onSave = vi.fn();
    renderDialog({ onClose, onSave });
    dialog.footer.children[0].props.onClick();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    const event = { preventDefault: vi.fn() };
    dialog.content.children[1].props.onSubmit(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(ALL_DRIVER_COMMISSION_WAIVER_REASON);
  });
  it("requires separate confirmation for removal and sends no reason", () => {
    const onSave = vi.fn(); const html = renderDialog({ enabled: false, waiver, onSave });
    expect(html).toContain("Confirm global removal");
    expect(html).toContain("original common expiry");
    expect(html).toContain("valid individual waiver, confirmed payment or separate same-day pass");
    expect(html).not.toContain("<textarea");
    dialog.content.children[1].props.onSubmit({ preventDefault: vi.fn() });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith("");
  });
  it.each([{ saving: true }, { blocked: true }])("disables submission and ignores form submits when %j", (props) => {
    const onSave = vi.fn(); const html = renderDialog({ ...props, onSave });
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
    dialog.content.children[1].props.onSubmit({ preventDefault: vi.fn() });
    expect(onSave).not.toHaveBeenCalled();
  });
  it("prevents escape and outside-dismissal during a mutation", () => {
    const onClose = vi.fn(); renderDialog({ saving: true, onClose });
    const escape = { preventDefault: vi.fn() }; const outside = { preventDefault: vi.fn() };
    dialog.content.onEscapeKeyDown(escape);
    dialog.content.onInteractOutside(outside);
    dialog.root.onOpenChange(false);
    expect(escape.preventDefault).toHaveBeenCalled();
    expect(outside.preventDefault).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
