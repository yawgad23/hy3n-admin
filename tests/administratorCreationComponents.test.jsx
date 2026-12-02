import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
vi.stubGlobal("React", React);
afterAll(() => vi.unstubAllGlobals());
vi.mock("@/api/adminApi", () => ({ adminApi: { createAdministrator: vi.fn() } }));
import CreateAdministratorForm, { AdministratorCreationFields } from "../src/components/CreateAdministratorForm";
import AdministratorAccess from "../src/components/AdministratorAccess";
const fields = { name: "", email: "", phone: "", password: "", confirmPassword: "" };
const state = { fields, busy: false, administrator: null, error: "", refreshWarning: "" };
const fieldProps = (props = {}) => ({ state, onChange: vi.fn(), onSubmit: vi.fn(), onCancel: vi.fn(), onAnother: vi.fn(), onToggle: vi.fn(), ...props });
const renderFields = (props = {}) => renderToStaticMarkup(React.createElement(AdministratorCreationFields, fieldProps(props)));
const accessProps = (props = {}) => ({ canManageAccess: true, administrators: [{ name: "Owner fixture", email: "owner@example.test", role: "owner", isActive: true }, { name: "Admin fixture", email: "admin@example.test", role: "admin", isActive: true }, { email: "revoked@example.test", role: "admin", isActive: false }], existingAdmin: { name: "", email: "" }, saving: "", onGrant: vi.fn(), onToggle: vi.fn(), onExistingChange: vi.fn(), onCreated: vi.fn(), ...props });

describe("owner-only administrator creation and access SSR", () => {
  it.each([false, undefined, null, "true", 1])("renders no creation, existing grant or revoke/restore controls for canManageAccess=%s", (canManageAccess) => {
    expect(renderToStaticMarkup(React.createElement(AdministratorAccess, accessProps({ canManageAccess })))).toBe("");
    expect(renderToStaticMarkup(React.createElement(CreateAdministratorForm, { canManageAccess }))).toBe("");
  });
  it("renders required identity and matching password fields with visible accessible labels and no stored draft", () => {
    const html = renderFields();
    for (const label of ["Full name", "Email", "Phone", "Password", "Confirm password"]) expect(html).toContain(label);
    expect(html.match(/required=""/g)).toHaveLength(5);
    expect(html.match(/type="password"/g)).toHaveLength(2);
    expect(html.match(/minLength="12"/gi)).toHaveLength(2);
    expect(html.match(/maxLength="128"/gi)).toHaveLength(2);
    expect(html.match(/autoComplete="new-password"/gi)).toHaveLength(2);
    expect(html).toContain('aria-label="Show password"');
    expect(html).toContain('aria-label="Show confirm password"');
    expect(html).toContain('aria-controls="create-admin-password"');
    expect(html).toContain('aria-describedby="create-admin-phone-help"');
    expect(html).toContain("+233241234567");
    expect(html).toContain("nine digits after +233");
    expect(html).toContain("12–128");
    expect(html).not.toMatch(/copy|clipboard/i);
  });
  it("supports independent accessible show/hide states without submitting", () => {
    const html = renderFields({ visible: { password: true, confirmPassword: false } });
    expect(html).toContain('aria-label="Hide password"');
    expect(html).toContain('aria-label="Show confirm password"');
    expect(html.match(/type="password"/g)).toHaveLength(1);
    expect(html).toContain('type="text"');
    expect(html.match(/type="button"[^>]*aria-label=/g)).toHaveLength(2);
  });
  it("explains unique personal logins, owner password privacy and the unchanged shared second access code", () => {
    const html = renderFields();
    expect(html).toContain("unique password");
    expect(html).toContain("Your owner password is private, not a universal password");
    expect(html).toContain("shared second dashboard access code is still required");
    expect(html).toContain("never resets an existing account");
    expect(html).toContain("Passwords are cleared after every submitted request, including failures");
  });
  it("disables submit, all inputs, cancel and show/hide buttons while creating", () => {
    const html = renderFields({ state: { ...state, busy: true } });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('<fieldset disabled=""');
    expect(html).toMatch(/<button type="submit" disabled=""/);
    expect(html).toMatch(/<button type="button" disabled=""[^>]*>Cancel/);
    expect(html).toContain("Creating…");
  });
  it("shows generic errors as alerts, not success messages", () => {
    const html = renderFields({ state: { ...state, error: "Administrator could not be created." } });
    expect(html).toMatch(/role="alert"[^>]*>Administrator could not be created\./);
    expect(html).not.toContain("Administrator created for");
  });
  it("keeps confirmed success and the refresh warning separate, with no resubmittable creation form or password", () => {
    const html = renderFields({ state: { ...state, administrator: { email: "fixture@example.test" }, refreshWarning: "Administrator created, but the access list could not be refreshed." } });
    expect(html).toContain('role="status"');
    expect(html).toContain('role="alert"');
    expect(html).toContain("Administrator created for fixture@example.test");
    expect(html).toContain("Create another administrator");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<input");
    expect(html).not.toContain('type="submit"');
  });
  it("renders clearly separate create and existing grant flows and preserves revoke/restore except for the owner", () => {
    const html = renderToStaticMarkup(React.createElement(AdministratorAccess, accessProps()));
    expect(html).toContain("Only your owner account can create administrators or manage their access");
    expect(html).toContain('aria-label="Create administrator"');
    expect(html).toContain('aria-label="Grant access to an existing account"');
    expect(html).toContain("It does not create a login or change their password");
    expect(html).toContain("Display name (optional)");
    expect(html.match(/<form/g)).toHaveLength(2);
    const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g);
    expect(buttons.filter((button) => button.includes("Revoke"))).toHaveLength(1);
    expect(buttons.filter((button) => button.includes("Restore"))).toHaveLength(1);
    expect(buttons.filter((button) => button.includes("Grant existing account access"))).toHaveLength(1);
  });
});
