import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ALL_DRIVER_COMMISSION_WAIVER_REASON, globalCommissionWaiverDisplay } from "@/lib/globalDriverCommissionWaiver";

export default function GlobalDriverCommissionWaiverDialog({ waiver, enabled, saving = false, blocked = false, onClose, onSave }) {
  const [reason, setReason] = useState(ALL_DRIVER_COMMISSION_WAIVER_REASON);
  const display = globalCommissionWaiverDisplay(waiver);
  const reasonValid = reason.trim().length >= 3 && reason.trim().length <= 500;
  const disabled = saving || blocked;
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border-hy3n-border bg-hy3n-surface text-white" onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }} onInteractOutside={(event) => { if (saving) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>{enabled ? "Waive commission for all Drivers for 30 days?" : "Remove the all-Driver 30-day waiver?"}</DialogTitle>
          <DialogDescription className="text-slate-300">This global action affects all approved, active, unblocked Drivers across car, okada and delivery — not just the filtered list or one Driver.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); if (!disabled && (!enabled || reasonValid)) onSave(enabled ? reason.trim() : ""); }} className="space-y-4">
          <div className="rounded-xl border border-hy3n-gold/30 bg-hy3n-gold/10 p-3 text-sm text-hy3n-gold">{enabled ? "One common 30-day period starts when the server confirms the grant and ends exactly 30 × 24 hours later, not at midnight. An active global waiver cannot be extended by clicking again." : `This removes the global waiver early. Its original common expiry is ${display.expiryLabel} (your local time).`}</div>
          <p className="text-xs text-slate-300">Newly manually approved Drivers are covered during the remaining window only, until the same common expiry. This does not approve pending or rejected Drivers, enable inactive accounts, or unblock suspended Drivers; approval remains server-owned.</p>
          <p className="text-xs text-slate-300">No payments are marked paid, no previously paid fees are refunded, and no payment records are rewritten. Individual 30-day waivers and same-day passes are preserved.</p>
          {!enabled && <p className="text-xs text-slate-300">Normal platform-fee rules resume only where no valid individual waiver, confirmed payment or separate same-day pass covers access. Trips already started are not cancelled.</p>}
          {enabled && <label className="block text-xs text-slate-300">Reason for global waiver<textarea required minLength={3} maxLength={500} rows={3} disabled={disabled} value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border border-hy3n-border bg-hy3n-bg px-3 py-2.5 text-sm text-white outline-none focus:border-hy3n-gold/60" /></label>}
          <p className="text-[11px] text-slate-300">The server records the administrator, reason, grant time, common expiry and any removal. A failed response is not automatically retried.</p>
          <DialogFooter className="gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-hy3n-border px-4 py-2.5 text-sm text-slate-300 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={disabled || (enabled && !reasonValid)} className="rounded-xl bg-hy3n-gold px-4 py-2.5 text-sm font-semibold text-black hover:bg-hy3n-gold/90 disabled:opacity-50">{saving ? "Saving…" : enabled ? "Confirm all-Driver 30-day waiver" : "Confirm global removal"}</button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
