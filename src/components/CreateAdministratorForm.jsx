import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Eye, EyeOff, Loader2, UserPlus } from "lucide-react";
import { adminApi } from "@/api/adminApi";
import { ADMINISTRATOR_PASSWORD_HELP, ADMINISTRATOR_PHONE_HELP, createAdministratorCreation } from "@/lib/administratorCreation";

const inputClass = "mt-1.5 w-full rounded-lg border border-hy3n-border bg-hy3n-surface px-3 py-2.5 text-sm text-white outline-none focus:border-hy3n-gold/70";

export function AdministratorCreationFields({ state, onChange, onSubmit, onCancel, onAnother, visible = {}, onToggle = () => {} }) {
  const { fields, busy, error, administrator, refreshWarning } = state;
  return (
    <div className="mt-5 rounded-xl border border-hy3n-gold/30 bg-hy3n-bg p-4 sm:p-5">
      <h3 className="font-semibold text-white">Create administrator</h3>
      <p id="administrator-login-help" className="mt-2 text-sm text-muted-foreground">Create a new personal login with a unique password for this administrator. Your owner password is private, not a universal password for other accounts. The shared second dashboard access code is still required after sign-in.</p>
      <p className="mt-2 text-xs text-muted-foreground">Existing emails or phone numbers cannot be used to create another account. This form never resets an existing account’s password.</p>
      {administrator ? (
        <div className="mt-4 space-y-3">
          <div role="status" className="flex gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200"><CheckCircle2 size={18} className="shrink-0" /><p>Administrator created for {administrator.email}. Their personal login is ready; the shared dashboard access code is still required.</p></div>
          {refreshWarning && <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{refreshWarning}</p>}
          <button type="button" disabled={busy} onClick={onAnother} className="rounded-lg border border-hy3n-gold/40 px-4 py-2.5 text-sm font-medium text-hy3n-gold disabled:opacity-50">Create another administrator</button>
        </div>
      ) : (
        <form noValidate autoComplete="off" aria-label="Create administrator" aria-describedby="administrator-login-help" aria-busy={busy} onSubmit={onSubmit} className="mt-4 space-y-4">
          {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <legend className="sr-only">New administrator details — all fields required</legend>
            <label htmlFor="create-admin-name" className="block text-sm text-muted-foreground">Full name<input id="create-admin-name" name="name" required autoComplete="off" value={fields.name} onChange={(event) => onChange("name", event.target.value)} className={inputClass} /></label>
            <label htmlFor="create-admin-email" className="block text-sm text-muted-foreground">Email<input id="create-admin-email" name="email" type="email" required autoComplete="off" autoCapitalize="none" spellCheck={false} value={fields.email} onChange={(event) => onChange("email", event.target.value)} className={inputClass} /></label>
            <label htmlFor="create-admin-phone" className="block text-sm text-muted-foreground sm:col-span-2">Phone<input id="create-admin-phone" name="phone" type="tel" required autoComplete="off" aria-describedby="create-admin-phone-help" placeholder="+233241234567" value={fields.phone} onChange={(event) => onChange("phone", event.target.value)} className={inputClass} /><span id="create-admin-phone-help" className="mt-1.5 block text-xs">{ADMINISTRATOR_PHONE_HELP}</span></label>
            {[{ field: "password", label: "Password" }, { field: "confirmPassword", label: "Confirm password" }].map(({ field, label }) => (
              <div key={field}>
                <label htmlFor={`create-admin-${field}`} className="block text-sm text-muted-foreground">{label}</label>
                <div className="relative">
                  <input id={`create-admin-${field}`} name={field} type={visible[field] ? "text" : "password"} required minLength={12} maxLength={128} autoComplete="new-password" autoCapitalize="none" spellCheck={false} aria-describedby="create-admin-password-help" value={fields[field]} onChange={(event) => onChange(field, event.target.value)} className={`${inputClass} pr-12`} />
                  <button type="button" aria-label={`${visible[field] ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-controls={`create-admin-${field}`} aria-pressed={!!visible[field]} onClick={() => onToggle(field)} className="absolute inset-y-0 right-0 mt-1.5 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground hover:text-hy3n-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-hy3n-gold">{visible[field] ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button>
                </div>
              </div>
            ))}
            <p id="create-admin-password-help" className="text-xs text-muted-foreground sm:col-span-2">{ADMINISTRATOR_PASSWORD_HELP} Passwords are cleared after every submitted request, including failures. Share the personal password privately with its intended administrator.</p>
          </fieldset>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-lg bg-hy3n-gold px-4 py-2.5 text-sm font-semibold text-black hover:bg-hy3n-gold/90 disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}{busy ? "Creating…" : "Create administrator"}</button>
            <button type="button" disabled={busy} onClick={onCancel} className="rounded-lg border border-hy3n-border px-4 py-2.5 text-sm text-white hover:bg-white/5 disabled:opacity-50">Cancel / clear form</button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function CreateAdministratorForm({ canManageAccess, onCreated }) {
  const [flow] = useState(() => createAdministratorCreation(adminApi, onCreated));
  const state = useSyncExternalStore(flow.subscribe, flow.snapshot, flow.snapshot);
  const [visible, setVisible] = useState({});
  useEffect(() => () => flow.clearSecrets(), [flow]);
  useEffect(() => { if (canManageAccess !== true) flow.clearSecrets(); }, [canManageAccess, flow]);
  if (canManageAccess !== true) return null;
  const reset = () => { flow.reset(); setVisible({}); };
  return <AdministratorCreationFields state={state} visible={visible} onToggle={(field) => setVisible((current) => ({ ...current, [field]: !current[field] }))} onChange={flow.change} onSubmit={(event) => { event.preventDefault(); setVisible({}); void flow.submit(); }} onCancel={reset} onAnother={reset} />;
}
