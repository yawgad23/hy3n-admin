import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COMMISSION_WAIVER_REASON, commissionWaiverDisplay } from "@/lib/driverCommissionWaiver";

export default function DriverCommissionWaiverDialog({ driver, enabled, saving, error, onClose, onSave }) {
  const [reason, setReason] = useState(COMMISSION_WAIVER_REASON);
  const display = commissionWaiverDisplay(driver);
  return (
    <Dialog open={Boolean(driver)} onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border-hy3n-border bg-hy3n-surface text-white" onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }} onInteractOutside={(event) => { if (saving) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>{enabled ? "Waive commission for 30 days?" : "Remove this commission waiver?"}</DialogTitle>
          <DialogDescription className="text-slate-300">Only {driver.fullName || "this Driver"} ({driver.serviceType || "Driver"}) will be affected.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); if (!saving) onSave(reason.trim()); }} className="space-y-4">
          <div className="rounded-xl border border-hy3n-gold/30 bg-hy3n-gold/10 p-3 text-sm text-hy3n-gold">
            {enabled ? "The 30-day period starts when the backend confirms this grant. It ends exactly 30 × 24 hours later, automatically." : `This removes the waiver early. Its original expiry is ${display.expiryLabel} (your local time).`}
          </div>
          <p className="text-xs text-slate-300">{enabled ? "This does not record a payment, refund a previously paid fee, or approve or unblock the Driver. An active waiver cannot be extended by clicking again." : "Normal platform-fee rules resume. A valid confirmed payment or a separate same-day pass will still be respected. Any trip already started is not cancelled."}</p>
          {enabled && <label className="block text-xs text-slate-300">Reason for waiver<textarea required minLength={3} maxLength={500} rows={3} disabled={saving} value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border border-hy3n-border bg-hy3n-bg px-3 py-2.5 text-sm text-white outline-none focus:border-hy3n-gold/60" /></label>}
          <p className="text-[11px] text-slate-300">The administrator, reason, grant time, expiry and any removal are recorded in the account audit.</p>
          {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-xs text-red-200">{error}</p>}
          <DialogFooter className="gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-hy3n-border px-4 py-2.5 text-sm text-slate-300 disabled:opacity-50">Cancel</button>
            <button disabled={saving || (enabled && reason.trim().length < 3)} className="rounded-xl bg-hy3n-gold px-4 py-2.5 text-sm font-semibold text-black hover:bg-hy3n-gold/90 disabled:opacity-50">{saving ? "Saving…" : enabled ? "Confirm 30-day waiver" : "Confirm removal"}</button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
