export const ADMINISTRATOR_PASSWORD_HELP = "Use 12–128 characters, including uppercase and lowercase letters, a number and a symbol.";
export const ADMINISTRATOR_PHONE_HELP = "Use international format with +country code. Ghana: +233241234567 (nine digits after +233).";

const emptyFields = () => ({ name: "", email: "", phone: "", password: "", confirmPassword: "" });
const clearSecrets = (fields) => ({ ...fields, password: "", confirmPassword: "" });

export function validateAdministrator(fields) {
  const name = fields.name.trim();
  const email = fields.email.trim().toLowerCase();
  // Formatting separators are accepted, but never infer a country from a local number.
  const phone = fields.phone.trim().replace(/[\s()-]/g, "");
  if (!name) return { error: "Enter the administrator's full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || (phone.startsWith("+233") && !/^\+233[1-9]\d{8}$/.test(phone))) {
    return { error: ADMINISTRATOR_PHONE_HELP };
  }
  const password = fields.password;
  if (password.length < 12 || password.length > 128 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9\s]/.test(password)) {
    return { error: ADMINISTRATOR_PASSWORD_HELP };
  }
  if (password !== fields.confirmPassword) return { error: "The passwords do not match." };
  return { payload: { name, email, phone, password } };
}

// Component-scoped memory only: no persistence, logging, clipboard, retries or
// password-reset behavior. Neither snapshots nor success messages retain secrets
// once a submitted request has begun.
export function createAdministratorCreation(api, onCreated = async () => {}) {
  let state = { fields: emptyFields(), busy: false, error: "", administrator: null, refreshWarning: "" };
  const listeners = new Set();
  const update = (patch) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  return {
    snapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    change(field, value) {
      if (state.busy || state.administrator || !Object.hasOwn(state.fields, field)) return;
      update({ fields: { ...state.fields, [field]: value }, error: "" });
    },
    clearSecrets() { update({ fields: clearSecrets(state.fields) }); },
    reset() {
      if (state.busy) return;
      update({ fields: emptyFields(), error: "", administrator: null, refreshWarning: "" });
    },
    async submit() {
      // Synchronous lock, not just a disabled button: blocks same-tick double taps
      // and a second POST after confirmed success even if list refresh fails.
      if (state.busy || state.administrator) return null;
      const validation = validateAdministrator(state.fields);
      if (validation.error) { update({ error: validation.error }); return null; }
      const payload = validation.payload;
      update({ busy: true, error: "", refreshWarning: "", fields: { ...clearSecrets(state.fields), name: payload.name, email: payload.email, phone: payload.phone } });
      try {
        let result;
        try {
          result = await api.createAdministrator(payload);
        } finally {
          payload.password = "";
          update({ fields: clearSecrets(state.fields) });
        }
        // A resolved POST is final. Never treat a failed list refresh as a failed
        // create, or offer to recreate the same administrator after success.
        const account = result?.administrator || {};
        const administrator = {
          name: account.name || state.fields.name,
          email: account.email || state.fields.email,
          phone: account.phone || state.fields.phone,
          role: "admin",
          isActive: true,
          ...(account.userId ? { userId: account.userId } : {}),
        };
        update({ administrator });
        try { await onCreated(administrator); }
        catch { update({ refreshWarning: "Administrator created, but the access list could not be refreshed. Use Refresh to check the list; do not create this account again." }); }
        return administrator;
      } catch (error) {
        update({ error: error?.message || "Administrator creation could not be confirmed. Check the access list before trying again." });
        return null;
      } finally {
        update({ busy: false, fields: clearSecrets(state.fields) });
      }
    },
  };
}
