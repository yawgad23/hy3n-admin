import { describe, expect, it, vi } from "vitest";
import { createAdministratorCreation, validateAdministrator } from "../src/lib/administratorCreation";
const fields = { name: "Fixture Administrator", email: "fixture@example.test", phone: "+233241234567", password: "FixtureOnly42!", confirmPassword: "FixtureOnly42!" };
const administrator = { name: fields.name, email: fields.email, phone: fields.phone, role: "admin", isActive: true };
function setup(create = async () => ({ administrator }), onCreated = vi.fn(async () => {})) {
  const api = { createAdministrator: vi.fn(create) };
  const flow = createAdministratorCreation(api, onCreated);
  Object.entries(fields).forEach(([field, value]) => flow.change(field, value));
  return { flow, api, onCreated };
}

describe("administrator identity and password validation", () => {
  it("trims identity, normalizes email and formats international phone without altering the password", () => {
    const result = validateAdministrator({ ...fields, name: " Fixture Administrator ", email: " Fixture@Example.TEST ", phone: " +233 (24) 123-4567 ", password: " FixtureOnly42! ", confirmPassword: " FixtureOnly42! " });
    expect(result.payload).toEqual({ name: fields.name, email: fields.email, phone: fields.phone, password: " FixtureOnly42! " });
    expect(result.payload).not.toHaveProperty("confirmPassword");
  });
  it.each(["name", "email", "phone", "password", "confirmPassword"])("requires %s", (field) => {
    expect(validateAdministrator({ ...fields, [field]: "" }).error).toBeTruthy();
  });
  it.each(["user", "user@", "a b@example.test", "x@example"])("rejects invalid email %s", (email) => {
    expect(validateAdministrator({ ...fields, email }).error).toContain("email");
  });
  it.each(["0241234567", "233241234567", "+2330241234567", "+23324123456", "+2332412345678", "+0123456789", "+1234567890123456", "+23324abc4567"])("rejects noncanonical or invalid international phone %s", (phone) => {
    expect(validateAdministrator({ ...fields, phone }).error).toContain("international format");
  });
  it.each(["+442071234567", "+12025550123", "+233241234567"])("accepts international phone %s", (phone) => {
    expect(validateAdministrator({ ...fields, phone }).payload.phone).toBe(phone);
  });
  it.each(["Short42!", "NoDigitsHere!!!", "nouppercase42!", "NOLOWERCASE42!", "NoSymbolsHere42", "NoSymbolSpace42 ", `Aa1!${"x".repeat(125)}`])("rejects invalid password requirements without displaying the submitted secret", (password) => {
    const result = validateAdministrator({ ...fields, password, confirmPassword: password });
    expect(result.error).toContain("12–128");
    expect(result.error).not.toContain(password);
    expect(result.payload).toBeUndefined();
  });
  it.each(["Aa1!xxxxxxxx", `Aa1!${"x".repeat(124)}`, "FixtureOnly42_"])("accepts valid 12..128 passwords and underscore symbols", (password) => {
    expect(validateAdministrator({ ...fields, password, confirmPassword: password }).payload.password).toBe(password);
  });
  it("rejects nonmatching confirmation", () => {
    expect(validateAdministrator({ ...fields, confirmPassword: "Different42!!" }).error).toContain("do not match");
  });
});

describe("ephemeral administrator creation lifecycle", () => {
  it("blocks invalid submission without any request", async () => {
    const { flow, api } = setup(); flow.change("name", " ");
    expect(await flow.submit()).toBeNull();
    expect(api.createAdministrator).not.toHaveBeenCalled();
    expect(flow.snapshot().error).toContain("full name");
  });
  it("locks synchronously against double taps, clears secrets immediately and after success, and never retains a secret in success", async () => {
    let complete;
    let sent;
    const { flow, api, onCreated } = setup((payload) => { sent = { ...payload }; return new Promise((resolve) => { complete = resolve; }); });
    const pending = flow.submit();
    expect(flow.snapshot().busy).toBe(true);
    expect(flow.snapshot().fields.password).toBe("");
    expect(flow.snapshot().fields.confirmPassword).toBe("");
    expect(await flow.submit()).toBeNull();
    flow.change("name", "Do not change during request"); flow.reset();
    expect(flow.snapshot().fields.name).toBe(fields.name);
    expect(api.createAdministrator).toHaveBeenCalledTimes(1);
    expect(sent).toEqual({ name: fields.name, email: fields.email, phone: fields.phone, password: fields.password });
    complete({ administrator: { ...administrator, password: fields.password, confirmPassword: fields.password, userId: "fixture" } });
    await pending;
    expect(flow.snapshot().administrator).toEqual({ ...administrator, userId: "fixture" });
    expect(flow.snapshot().busy).toBe(false);
    expect(JSON.stringify(flow.snapshot())).not.toContain(fields.password);
    expect(onCreated).toHaveBeenCalledWith({ ...administrator, userId: "fixture" });
    expect(await flow.submit()).toBeNull();
    expect(api.createAdministrator).toHaveBeenCalledTimes(1);
  });
  it.each([Object.assign(new Error("Administrator could not be created."), { status: 409 }), new Error("Network interrupted"), new Error()])("clears both passwords on any submitted failure, preserves nonsecret fields and never retries automatically", async (error) => {
    const { flow, api, onCreated } = setup(async () => { throw error; });
    await flow.submit();
    expect(flow.snapshot().fields).toEqual({ ...fields, password: "", confirmPassword: "" });
    expect(flow.snapshot().administrator).toBeNull();
    expect(flow.snapshot().error).toBeTruthy();
    expect(flow.snapshot().busy).toBe(false);
    expect(api.createAdministrator).toHaveBeenCalledTimes(1);
    expect(onCreated).not.toHaveBeenCalled();
    await flow.submit();
    expect(api.createAdministrator).toHaveBeenCalledTimes(1); // password must be entered again
  });
  it("shows final creation success before refresh resolves and preserves it with a separate refresh warning", async () => {
    let rejectRefresh;
    const { flow, api } = setup(undefined, () => new Promise((_resolve, reject) => { rejectRefresh = reject; }));
    const pending = flow.submit();
    await vi.waitFor(() => expect(flow.snapshot().administrator).toEqual(administrator));
    expect(flow.snapshot().busy).toBe(true);
    expect(await flow.submit()).toBeNull();
    rejectRefresh(new Error("List unavailable"));
    await pending;
    expect(flow.snapshot().administrator).toEqual(administrator);
    expect(flow.snapshot().error).toBe("");
    expect(flow.snapshot().refreshWarning).toContain("Administrator created, but");
    expect(flow.snapshot().refreshWarning).toContain("do not create this account again");
    expect(await flow.submit()).toBeNull();
    expect(api.createAdministrator).toHaveBeenCalledTimes(1);
  });
  it("cancel/reset clears the form without a request and only explicit Create another permits a new account", async () => {
    const { flow, api } = setup();
    flow.reset();
    expect(Object.values(flow.snapshot().fields).every((value) => value === "")).toBe(true);
    expect(api.createAdministrator).not.toHaveBeenCalled();
    Object.entries(fields).forEach(([field, value]) => flow.change(field, value));
    await flow.submit();
    flow.change("email", "another@example.test");
    expect(flow.snapshot().fields.email).toBe(fields.email);
    flow.reset();
    expect(flow.snapshot().administrator).toBeNull();
    expect(flow.snapshot().fields.password).toBe("");
  });
  it("clears secrets explicitly for unmount/owner loss without losing nonsecret fields", () => {
    const { flow, api } = setup();
    const listener = vi.fn(); const unsubscribe = flow.subscribe(listener);
    flow.clearSecrets();
    expect(flow.snapshot().fields).toEqual({ ...fields, password: "", confirmPassword: "" });
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    expect(api.createAdministrator).not.toHaveBeenCalled();
  });
});
