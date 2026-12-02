import { KeyRound, UserPlus, UserX } from "lucide-react";
import CreateAdministratorForm from "@/components/CreateAdministratorForm";

export default function AdministratorAccess({ canManageAccess, administrators, existingAdmin, onExistingChange, saving, onGrant, onToggle, onCreated }) {
  if (canManageAccess !== true) return null;
  return (
    <section className="rounded-2xl border border-hy3n-border bg-hy3n-surface p-6">
      <div className="flex items-center gap-3"><KeyRound className="text-hy3n-gold" size={20} /><div><h2 className="text-lg font-semibold text-white">Administrator access</h2><p className="mt-1 text-sm text-muted-foreground">Only your owner account can create administrators or manage their access.</p></div></div>
      <CreateAdministratorForm canManageAccess={canManageAccess} onCreated={onCreated} />
      <div className="mt-6 rounded-xl border border-hy3n-border bg-hy3n-bg p-4">
        <h3 className="font-semibold text-white">Grant access to an existing account</h3>
        <p id="existing-admin-help" className="mt-2 text-sm text-muted-foreground">This only grants dashboard access to someone who already has a Firebase account. It does not create a login or change their password. They must use their own personal login and the shared second dashboard access code.</p>
        <form aria-label="Grant access to an existing account" aria-describedby="existing-admin-help" onSubmit={onGrant} className="mt-4 grid items-end gap-3 md:grid-cols-[1fr_1fr_auto]">
          <label htmlFor="existing-admin-email" className="text-sm text-muted-foreground">Existing account email<input id="existing-admin-email" type="email" required value={existingAdmin.email} onChange={(event) => onExistingChange("email", event.target.value)} className="mt-1.5 w-full rounded-lg border border-hy3n-border bg-hy3n-surface px-3 py-2.5 text-sm text-white outline-none focus:border-hy3n-gold/70" /></label>
          <label htmlFor="existing-admin-name" className="text-sm text-muted-foreground">Display name (optional)<input id="existing-admin-name" value={existingAdmin.name} onChange={(event) => onExistingChange("name", event.target.value)} className="mt-1.5 w-full rounded-lg border border-hy3n-border bg-hy3n-surface px-3 py-2.5 text-sm text-white outline-none focus:border-hy3n-gold/70" /></label>
          <button disabled={saving === "admin"} className="inline-flex items-center justify-center gap-2 rounded-lg bg-hy3n-gold px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50"><UserPlus size={15} />{saving === "admin" ? "Granting…" : "Grant existing account access"}</button>
        </form>
      </div>
      <h3 className="mt-6 font-semibold text-white">Current administrator access</h3>
      <div className="mt-3 divide-y divide-hy3n-border/60 rounded-xl border border-hy3n-border">
        {administrators.map((admin) => <div key={admin.email} className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="truncate font-medium text-white">{admin.name || admin.email}</p><p className="truncate text-xs text-muted-foreground">{admin.email} · {admin.role}</p></div><span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${admin.isActive ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{admin.isActive ? "Active" : "Revoked"}</span>{admin.role !== "owner" && <button disabled={saving === `access-${admin.email}`} onClick={() => onToggle(admin)} className="inline-flex items-center gap-1.5 rounded-lg border border-hy3n-border px-3 py-2 text-xs text-white hover:bg-white/5 disabled:opacity-50"><UserX size={13} />{admin.isActive ? "Revoke" : "Restore"}</button>}</div>)}
        {!administrators.length && <p className="p-4 text-sm text-muted-foreground">No administrator access records loaded.</p>}
      </div>
    </section>
  );
}
