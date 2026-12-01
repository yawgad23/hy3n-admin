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
const END_DRIVER_WAIVER_ACTION = "End all-Driver waiver";
const panelProps = (props = {}) => ({ waiver: null, supported: true, onChange: vi.fn(), now, ...props });
const renderPanel = (props = {}) => renderToStaticMarkup(React.createElement(GlobalDriverCommissionWaiver, panelProps(props)));
const renderDialog = (props = {}) => renderToStaticMarkup(React.createElement(GlobalDriverCommissionWaiverDialog, { waiver: null, enabled: true, onClose: vi.fn(), onSave: vi.fn(), ...props }));
// The panel has no hooks. Inspect its actual button props without a DOM or any
// API calls; disabled DOM buttons cannot be clicked by users, but invoking each
// handler directly also proves that it has a fixed action, not a state toggle.
const elementText = (node) => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(elementText).join("");
  return React.isValidElement(node) ? elementText(node.props.children) : "";
};
const panelButtons = (props = {}) => {
  const buttons = [];
  const visit = (node) => {
    React.Children.forEach(node, (child) => {
      if (!React.isValidElement(child)) return;
      if (child.type === "button") buttons.push(child);
      else visit(child.props.children);
    });
  };
  visit(GlobalDriverCommissionWaiver(panelProps(props)));
  expect(buttons).toHaveLength(2);
  const grant = buttons.find((button) => elementText(button) === ALL_DRIVER_WAIVER_ACTION);
  const end = buttons.find((button) => elementText(button) === END_DRIVER_WAIVER_ACTION);
  expect(grant).toBeDefined();
  expect(end).toBeDefined();
  expect(grant.props.type).toBe("button");
  expect(end.props.type).toBe("button");
  return { grant, end };
};
beforeEach(() => { dialog.content = null; dialog.footer = null; dialog.root = null; });

describe("global commission waiver panel", () => {
  it("renders both requested actions as a prominent separate panel with only grant enabled when inactive", () => {
    expect(ALL_DRIVER_WAIVER_ACTION).toBe("Waive commission for all Drivers for 30 days");
    const html = renderPanel();
    expect(html).toContain(ALL_DRIVER_WAIVER_ACTION);
    expect(html).toContain(END_DRIVER_WAIVER_ACTION);
    expect(html).toContain("All-Driver 30-day commission waiver");
    expect(html).toContain("Separate from the same-day pass and individual 30-day waivers");
    const grantHtml = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g).find((button) => button.includes(ALL_DRIVER_WAIVER_ACTION));
    expect(grantHtml).not.toMatch(/<button\b[^>]*disabled=""/);
    const { grant, end } = panelButtons();
    expect(grant.props.disabled).toBeFalsy();
    expect(end.props.disabled).toBe(true);
  });
  it("shows active scope, local expiry and both fixed labels with only end enabled", () => {
    const html = renderPanel({ waiver });
    expect(html).toContain("Active — commission waived for all approved, active, unblocked Drivers");
    expect(html).toMatch(/datetime="2026-12-31T12:00:00.000Z"/i);
    expect(html).toContain("your local time");
    expect(html).toContain(ALL_DRIVER_WAIVER_ACTION);
    expect(html).toContain(END_DRIVER_WAIVER_ACTION);
    expect(html).toContain("cannot be extended");
    expect(html).not.toContain("Remove all-Driver 30-day waiver");
    const { grant, end } = panelButtons({ waiver });
    expect(grant.props.disabled).toBe(true);
    expect(end.props.disabled).toBeFalsy();
  });
  it("shows expired exactly at the common expiry without automatically ending the waiver", () => {
    const onChange = vi.fn();
    const props = { waiver, now: Date.parse(waiver.expiresAt), onChange };
    const html = renderPanel(props);
    expect(html).toContain("Expired — the common 30-day period has ended");
    expect(html).not.toContain("Active — commission waived");
    const { grant, end } = panelButtons(props);
    expect(grant.props.disabled).toBeFalsy();
    expect(end.props.disabled).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });
  it("shows removal history and preserves individual waiver wording with only grant enabled", () => {
    const props = { waiver: { ...waiver, active: false, status: "revoked", revokedAt: "2026-12-02T12:00:00Z" } };
    const html = renderPanel(props);
    expect(html).toContain("Ended — individual waivers and valid passes remain unchanged");
    expect(html).toContain("Original expiry");
    const { grant, end } = panelButtons(props);
    expect(grant.props.disabled).toBeFalsy();
    expect(end.props.disabled).toBe(true);
  });
  it.each([
    { loading: true }, { loading: true, waiver },
    { busy: true }, { busy: true, waiver },
    { saving: true }, { saving: true, waiver },
    { supported: false }, { supported: false, waiver },
    { waiver: { ...waiver, scope: "all_drivers" } },
    { waiver: { ...waiver, durationDays: 29 } },
    { waiver: { ...waiver, expiresAt: "not-a-date" } },
    { waiver: { ...waiver, active: false } },
  ])("keeps both fixed-label buttons present and disabled while loading, busy, saving, unsupported or invalid %j", (props) => {
    const { grant, end } = panelButtons(props);
    expect(grant.props.disabled).toBe(true);
    expect(end.props.disabled).toBe(true);
    expect(renderPanel(props).match(/<button\b[^>]*disabled=""/g)).toHaveLength(2);
  });
  it.each([{ waiver: null }, { waiver }])("never toggles or implicitly renews: handlers always request true for grant and false for end %j", (props) => {
    const onChange = vi.fn();
    renderPanel({ ...props, onChange });
    const { grant, end } = panelButtons({ ...props, onChange });
    expect(onChange).not.toHaveBeenCalled();
    grant.props.onClick();
    expect(onChange.mock.calls).toEqual(props.waiver ? [] : [[true]]);
    end.props.onClick();
    expect(onChange.mock.calls).toEqual(props.waiver ? [[false]] : [[true]]);
  });
  it("renders the real Drivers page with the old same-day pass and both separate new controls", () => {
    const html = renderToStaticMarkup(React.createElement(Drivers));
    expect(html).toContain("All-Driver daily fee pass");
    expect(html).toContain("Pass fee for all Drivers today");
    expect(html).toContain(ALL_DRIVER_WAIVER_ACTION);
    expect(html).toContain(END_DRIVER_WAIVER_ACTION);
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
  it.each([true, false])("opening and cancelling enabled=%s makes zero mutation requests", (enabled) => {
    const onClose = vi.fn(); const onSave = vi.fn();
    renderDialog({ enabled, waiver, onClose, onSave });
    expect(onSave).not.toHaveBeenCalled();
    dialog.footer.children[0].props.onClick();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
  it("confirmation saves only the grant reason", () => {
    const onSave = vi.fn();
    renderDialog({ onSave });
    expect(onSave).not.toHaveBeenCalled();
    const event = { preventDefault: vi.fn() };
    dialog.content.children[1].props.onSubmit(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(ALL_DRIVER_COMMISSION_WAIVER_REASON);
  });
  it("requires separate confirmation to end the waiver and sends no reason", () => {
    const onSave = vi.fn(); const html = renderDialog({ enabled: false, waiver, onSave });
    expect(html).toContain("End the all-Driver waiver now?");
    expect(html).toContain("Confirm end waiver");
    expect(html).not.toContain("Confirm global removal");
    expect(html).toContain("original common expiry");
    expect(html).toContain("valid individual waiver, confirmed payment or separate same-day pass");
    expect(html).toContain("all approved, active, unblocked Drivers across car, okada and delivery");
    expect(html).toContain("No payments are marked paid");
    expect(html).toContain("no previously paid fees are refunded");
    expect(html).toContain("no payment records are rewritten");
    expect(html).toContain("Individual 30-day waivers and same-day passes are preserved");
    expect(html).not.toContain("<textarea");
    expect(onSave).not.toHaveBeenCalled();
    const event = { preventDefault: vi.fn() };
    dialog.content.children[1].props.onSubmit(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith("");
  });
  it.each([
    { saving: true, enabled: true }, { saving: true, enabled: false },
    { blocked: true, enabled: true }, { blocked: true, enabled: false },
  ])("disables submission and ignores form submits when %j", (props) => {
    const onSave = vi.fn(); const html = renderDialog({ ...props, waiver, onSave });
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
    dialog.content.children[1].props.onSubmit({ preventDefault: vi.fn() });
    expect(onSave).not.toHaveBeenCalled();
  });
  it.each([true, false])("preserves the escape, outside-dismissal and cancel guards during an enabled=%s mutation", (enabled) => {
    const onClose = vi.fn(); renderDialog({ enabled, waiver, saving: true, onClose });
    expect(dialog.footer.children[0].props.disabled).toBe(true);
    const escape = { preventDefault: vi.fn() }; const outside = { preventDefault: vi.fn() };
    dialog.content.onEscapeKeyDown(escape);
    dialog.content.onInteractOutside(outside);
    dialog.root.onOpenChange(false);
    expect(escape.preventDefault).toHaveBeenCalled();
    expect(outside.preventDefault).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
