import { CalendarClock, ShieldCheck, Square } from "lucide-react";
import { ALL_DRIVER_WAIVER_ACTION, globalCommissionWaiverDisplay } from "@/lib/globalDriverCommissionWaiver";

export default function GlobalDriverCommissionWaiver({ waiver, supported = false, loading = false, busy = false, saving = false, now = Date.now(), onChange }) {
  const display = globalCommissionWaiverDisplay(waiver, now);
  const available = supported && (waiver === null || display.valid);
  const controlsDisabled = loading || busy || saving || !available;
  return (
    <section aria-label="All-Driver 30-day commission waiver" aria-busy={saving} className={`flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between ${display.active ? "border-hy3n-gold/60 bg-hy3n-gold/15" : "border-hy3n-gold/30 bg-hy3n-gold/5"}`}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-semibold text-white"><CalendarClock size={20} className="shrink-0 text-hy3n-gold" />All-Driver 30-day commission waiver</h2>
        <p role="status" className="mt-2 text-sm text-hy3n-gold">{loading ? "Checking server status…" : !available ? "Unavailable — refresh Drivers to check server support and status." : display.active ? "Active — commission waived for all approved, active, unblocked Drivers." : display.status === "revoked" ? "Ended — individual waivers and valid passes remain unchanged." : display.status === "expired" ? "Expired — the common 30-day period has ended." : "Not active — grant one common 30-day period for all eligible Drivers."}</p>
        {display.valid && <p className="mt-2 text-xs text-slate-300">{display.status === "revoked" ? "Original expiry" : "Common expiry"}: <time dateTime={waiver.expiresAt}>{display.expiryLabel}</time> (your local time)</p>}
        {display.active && <p className="mt-1 break-words text-xs text-slate-300">{waiver.reason}</p>}
        <p className="mt-2 text-xs text-slate-300">Separate from the same-day pass and individual 30-day waivers. Newly manually approved Drivers are covered only until this common expiry; approval and account blocks still apply.</p>
        <p className="mt-1 text-xs text-slate-300">{display.active ? "An active global waiver cannot be extended. Use End all-Driver waiver if you change your mind; individual waivers, valid payments and same-day passes are preserved." : "Starts at the server-confirmed grant and expires exactly 30 × 24 hours later, not at midnight. No payments are marked paid, refunded or rewritten."}</p>
        {saving && <p role="status" className="mt-2 text-xs text-slate-300">Saving waiver change…</p>}
      </div>
      <div className="flex w-full shrink-0 flex-col gap-2 sm:w-72">
        <button type="button" disabled={controlsDisabled || display.active} onClick={() => { if (!controlsDisabled && !display.active) onChange(true); }} title={display.active ? "The waiver is already active and cannot be extended." : undefined} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-hy3n-gold/60 bg-hy3n-gold px-4 py-3 text-sm font-semibold text-black outline-none hover:bg-hy3n-gold/90 focus-visible:ring-2 focus-visible:ring-hy3n-gold disabled:cursor-not-allowed disabled:opacity-50">
          <ShieldCheck size={16} className="shrink-0" />{ALL_DRIVER_WAIVER_ACTION}
        </button>
        <button type="button" disabled={controlsDisabled || !display.active} onClick={() => { if (!controlsDisabled && display.active) onChange(false); }} title={!display.active ? "There is no active all-Driver waiver to end." : undefined} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-200 outline-none hover:bg-red-500/20 focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-not-allowed disabled:opacity-40">
          <Square size={15} className="shrink-0" />End all-Driver waiver
        </button>
        <p className="text-center text-[11px] text-slate-300">End is available only while the waiver is active. Confirmation is required.</p>
      </div>
    </section>
  );
}
