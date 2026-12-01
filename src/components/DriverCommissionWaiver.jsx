import { CalendarClock, ShieldCheck } from "lucide-react";
import { commissionWaiverDisplay } from "@/lib/driverCommissionWaiver";

export default function DriverCommissionWaiver({ driver, busy = false, onChange, now = Date.now() }) {
  const display = commissionWaiverDisplay(driver, now);
  return (
    <section aria-label="Driver commission waiver" className={`mt-4 rounded-xl border p-3 ${display.active ? "border-hy3n-gold/40 bg-hy3n-gold/10" : "border-hy3n-border bg-white/[0.025]"}`}>
      <div className="flex items-start gap-2">
        <CalendarClock size={17} className="mt-0.5 shrink-0 text-hy3n-gold" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">30-day commission waiver</p>
          <p className="mt-1 text-xs text-slate-300">
            {display.active ? "Commission waived — no platform fee is required during this period." : display.status === "expired" ? "Previous waiver expired. Normal platform-fee rules apply unless another valid pass or payment covers access." : display.status === "revoked" ? "Previous waiver removed. Normal platform-fee rules apply unless another valid pass or payment covers access." : "Give this approved Driver 30 days without the platform fee."}
          </p>
          {display.waiver && <p className="mt-2 text-xs text-hy3n-gold">{display.status === "revoked" ? "Original expiry" : "Expires"}: <time dateTime={display.waiver.expiresAt}>{display.expiryLabel}</time> <span className="text-slate-300">(your local time)</span></p>}
          {display.active && <p className="mt-1 break-words text-xs text-slate-300">{display.waiver.reason}</p>}
        </div>
      </div>
      <button type="button" disabled={busy || !display.canChange} onClick={() => onChange(driver, !display.active)} className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-hy3n-gold disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto ${display.active ? "border-amber-500/40 text-amber-200 hover:bg-amber-500/10" : "border-hy3n-gold/50 bg-hy3n-gold/10 text-hy3n-gold hover:bg-hy3n-gold/20"}`}>
        <ShieldCheck size={14} />{busy ? "Saving…" : display.active ? "Remove 30-day waiver" : "Waive commission for 30 days"}
      </button>
      <p className="mt-2 text-[11px] text-slate-300">{!display.canChange ? "Approve and enable this Driver before granting a waiver." : display.active ? "The expiry is automatic. To prevent accidental renewal, an active waiver cannot be extended." : "Starts when confirmed by the server. Only this Driver is affected; payments and approval stay unchanged."}</p>
    </section>
  );
}
