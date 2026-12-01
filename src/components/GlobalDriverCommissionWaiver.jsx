import { CalendarClock, ShieldCheck } from "lucide-react";
import { ALL_DRIVER_WAIVER_ACTION, globalCommissionWaiverDisplay } from "@/lib/globalDriverCommissionWaiver";

export default function GlobalDriverCommissionWaiver({ waiver, supported = false, loading = false, busy = false, saving = false, now = Date.now(), onChange }) {
  const display = globalCommissionWaiverDisplay(waiver, now);
  const available = supported && (waiver === null || display.valid);
  return (
    <section aria-label="All-Driver 30-day commission waiver" className={`flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between ${display.active ? "border-hy3n-gold/60 bg-hy3n-gold/15" : "border-hy3n-gold/30 bg-hy3n-gold/5"}`}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-semibold text-white"><CalendarClock size={20} className="shrink-0 text-hy3n-gold" />All-Driver 30-day commission waiver</h2>
        <p role="status" className="mt-2 text-sm text-hy3n-gold">{loading ? "Checking server status…" : !available ? "Unavailable — refresh Drivers to check server support and status." : display.active ? "Active — commission waived for all approved, active, unblocked Drivers." : display.status === "revoked" ? "Removed — individual waivers and valid passes remain unchanged." : display.status === "expired" ? "Expired — the common 30-day period has ended." : "Not active — grant one common 30-day period for all eligible Drivers."}</p>
        {display.valid && <p className="mt-2 text-xs text-slate-300">{display.status === "revoked" ? "Original expiry" : "Common expiry"}: <time dateTime={waiver.expiresAt}>{display.expiryLabel}</time> (your local time)</p>}
        {display.active && <p className="mt-1 break-words text-xs text-slate-300">{waiver.reason}</p>}
        <p className="mt-2 text-xs text-slate-300">Separate from the same-day pass and individual 30-day waivers. Newly manually approved Drivers are covered only until this common expiry; approval and account blocks still apply.</p>
        <p className="mt-1 text-xs text-slate-300">{display.active ? "An active global waiver cannot be extended. Removing it preserves individual waivers, valid payments and same-day passes." : "Starts at the server-confirmed grant and expires exactly 30 × 24 hours later, not at midnight. No payments are marked paid, refunded or rewritten."}</p>
      </div>
      <button type="button" disabled={loading || busy || saving || !available} onClick={() => onChange(!display.active)} className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-hy3n-gold disabled:cursor-not-allowed disabled:opacity-50 ${display.active ? "border-amber-500/40 text-amber-200 hover:bg-amber-500/10" : "border-hy3n-gold/60 bg-hy3n-gold text-black hover:bg-hy3n-gold/90"}`}>
        <ShieldCheck size={16} />{saving ? "Saving…" : display.active ? "Remove all-Driver 30-day waiver" : ALL_DRIVER_WAIVER_ACTION}
      </button>
    </section>
  );
}
