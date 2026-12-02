import { useEffect, useState } from "react";
import { Loader2, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { adminApi } from "@/api/adminApi";
import AdministratorAccess from "@/components/AdministratorAccess";

const labels = { car: "Car drivers", okada: "Okada drivers", delivery: "Delivery drivers" };

export default function Settings() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState("");
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [settings, setSettings] = useState({ administrator: null, platformFees: [] });
  const [fees, setFees] = useState({ car: "", okada: "", delivery: "" });
  const [administrators, setAdministrators] = useState([]);
  const [existingAdmin, setExistingAdmin] = useState({ email: "", name: "" });
  const owner = settings.administrator?.canManageAccess === true;

  const refreshAdministratorAccess = async () => {
    const access = await adminApi.listAdministratorAccess();
    setAdministrators(access.administrators || []);
  };
  const load = async () => {
    // Keep the form mounted on later refreshes: a confirmed create must not
    // disappear (and become resubmittable) just because its list refresh failed.
    setRefreshing(true); setMessage(""); setMessageError(false);
    try {
      const result = await adminApi.settings();
      setSettings(result);
      setFees(Object.fromEntries((result.platformFees || []).map((fee) => [fee.serviceType, String(fee.amount)])));
      if (result.administrator?.canManageAccess === true) await refreshAdministratorAccess();
      else setAdministrators([]);
    } catch (err) { setMessage(err.message || "Settings could not be loaded."); setMessageError(true); }
    finally { setLoading(false); setRefreshing(false); }
  };
  useEffect(() => { load(); }, []);

  const saveFee = async (serviceType) => {
    setSaving(`fee-${serviceType}`); setMessage(""); setMessageError(false);
    try {
      const result = await adminApi.updatePlatformFee(serviceType, Number(fees[serviceType]));
      setSettings((current) => ({ ...current, platformFees: (current.platformFees || []).map((fee) => fee.serviceType === serviceType ? result.fee : fee) }));
      setFees((current) => ({ ...current, [serviceType]: String(result.fee.amount) }));
      setMessage(`${labels[serviceType]} daily fee saved. New Hubtel charges use the new amount immediately.`);
    } catch (err) { setMessage(err.message || "The fee could not be saved."); setMessageError(true); }
    finally { setSaving(""); }
  };

  const grantExistingAdministrator = async (event) => {
    event.preventDefault();
    if (!owner || saving === "admin") return;
    setSaving("admin"); setMessage(""); setMessageError(false);
    try {
      await adminApi.updateAdministratorAccess(existingAdmin.email.trim().toLowerCase(), { name: existingAdmin.name.trim(), isActive: true });
      setExistingAdmin({ email: "", name: "" });
      setMessage("Dashboard access granted to the existing account. Its login and password are unchanged.");
      try { await refreshAdministratorAccess(); }
      catch { setMessage("Dashboard access granted, but the access list could not be refreshed. Use Refresh to check the list."); setMessageError(true); }
    } catch (err) { setMessage(err.message || "Administrator access could not be saved."); setMessageError(true); }
    finally { setSaving(""); }
  };

  const toggleAdministrator = async (admin) => {
    if (!owner || admin.role === "owner") return;
    const nextState = !admin.isActive;
    if (!window.confirm(`${nextState ? "Restore" : "Revoke"} administrator access for ${admin.email}?`)) return;
    setSaving(`access-${admin.email}`); setMessage(""); setMessageError(false);
    try {
      await adminApi.updateAdministratorAccess(admin.email, { name: admin.name, isActive: nextState });
      setMessage(`Administrator access ${nextState ? "restored" : "revoked"}.`);
      try { await refreshAdministratorAccess(); }
      catch { setMessage(`Administrator access ${nextState ? "restored" : "revoked"}, but the access list could not be refreshed. Use Refresh to check the list.`); setMessageError(true); }
    } catch (err) { setMessage(err.message || "Administrator access could not be updated."); setMessageError(true); }
    finally { setSaving(""); }
  };

  const administratorCreated = async (administrator) => {
    // Keep the confirmed new account visible even if refreshing the list fails.
    setAdministrators((current) => [...current.filter((item) => item.email !== administrator.email), administrator]);
    await refreshAdministratorAccess();
  };

  if (loading) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-hy3n-gold" /></div>;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-2xl font-bold text-white">Settings</h1><p className="mt-1 text-sm text-muted-foreground">Secure platform controls and administrator access.</p></div><button onClick={load} disabled={refreshing} className="inline-flex items-center gap-2 self-start rounded-xl border border-hy3n-border px-3 py-2 text-sm text-white hover:bg-white/5 disabled:opacity-50"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Refreshing…" : "Refresh"}</button></div>
      {message && <div role={messageError ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${messageError ? "border-red-500/30 bg-red-500/10 text-red-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"}`}>{message}</div>}
      <section className="rounded-2xl border border-hy3n-green/30 bg-hy3n-green/10 p-5"><div className="flex gap-3"><ShieldCheck className="mt-0.5 shrink-0 text-hy3n-green" size={20} /><div><h2 className="font-semibold text-white">Administrator session verified</h2><p className="mt-1 text-sm text-muted-foreground">Settings are saved through the protected HY3N API. A Firebase administrator sign-in and a server-verified administrator access code are both required; no public access list is used.</p></div></div></section>
      <section className="rounded-2xl border border-hy3n-border bg-hy3n-surface p-6"><h2 className="text-lg font-semibold text-white">Daily Driver platform fee</h2><p className="mt-1 text-sm text-muted-foreground">These values are used for new Hubtel fee prompts immediately. Existing charges are unchanged.</p><div className="mt-5 grid gap-4 md:grid-cols-3">{["car", "okada", "delivery"].map((serviceType) => <div key={serviceType} className="rounded-xl border border-hy3n-border bg-hy3n-bg p-4"><p className="font-medium text-white">{labels[serviceType]}</p><label className="mt-3 block text-xs text-muted-foreground">Daily fee (GH₵)<input aria-label={`${labels[serviceType]} daily fee`} type="number" min="0.01" max="1000" step="0.01" value={fees[serviceType] || ""} onChange={(event) => setFees((current) => ({ ...current, [serviceType]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-hy3n-border bg-hy3n-surface px-3 py-2.5 text-sm text-white outline-none focus:border-hy3n-gold/70" /></label><button disabled={saving === `fee-${serviceType}`} onClick={() => saveFee(serviceType)} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-hy3n-gold px-3 py-2.5 text-sm font-semibold text-black hover:bg-hy3n-gold/90 disabled:opacity-50"><Save size={14} /> {saving === `fee-${serviceType}` ? "Saving…" : "Save fee"}</button></div>)}</div></section>
      <AdministratorAccess canManageAccess={owner} administrators={administrators} existingAdmin={existingAdmin} onExistingChange={(field, value) => setExistingAdmin((current) => ({ ...current, [field]: value }))} saving={saving} onGrant={grantExistingAdministrator} onToggle={toggleAdministrator} onCreated={administratorCreated} />
      {!owner && <section className="rounded-2xl border border-hy3n-border bg-hy3n-surface p-5 text-sm text-muted-foreground">Only the HY3N account owner can create administrators or grant, revoke or restore their access. You can still manage the live daily platform fees.</section>}
    </div>
  );
}
