import { useEffect, useMemo, useRef, useState } from "react";
import { Car, FileText, Pencil, Plus, Search, ShieldCheck } from "lucide-react";
import { adminApi } from "@/api/adminApi";
import {
  LifecycleAuditDialog,
  RetentionAudit,
} from "@/components/RetentionAudit";
import AccountCorrectionDialog from "@/components/AccountCorrectionDialog";
import AccountLifecycleActions from "@/components/AccountLifecycleActions";
import { accountAccessLabel } from "@/lib/accountLifecycle";
import DriverDocumentReview from "@/components/DriverDocumentReview";
import DriverCommissionWaiver from "@/components/DriverCommissionWaiver";
import DriverCommissionWaiverDialog from "@/components/DriverCommissionWaiverDialog";
import { changeDriverCommissionWaiver } from "@/lib/driverCommissionWaiver";
import GlobalDriverCommissionWaiver from "@/components/GlobalDriverCommissionWaiver";
import GlobalDriverCommissionWaiverDialog from "@/components/GlobalDriverCommissionWaiverDialog";
import { changeGlobalDriverCommissionWaiver, globalCommissionWaiverDisplay, globalCommissionWaiverSettings } from "@/lib/globalDriverCommissionWaiver";
import { driverReferenceSummary } from "@/lib/driverVerification";
import {
  driverApprovalDisplay,
  driverMatchesStatus,
} from "@/lib/driverApprovalDisplay";

const serviceTypes = ["car", "okada", "delivery"];

function statusStyle(status) {
  return status === "suspended"
    ? "text-red-300 bg-red-500/10 border-red-500/30"
    : status === "inactive"
      ? "text-amber-200 bg-amber-500/10 border-amber-500/30"
      : "text-emerald-300 bg-emerald-500/10 border-emerald-500/30";
}

export default function Drivers() {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [decisionNotice, setDecisionNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showTestDrivers, setShowTestDrivers] = useState(false);
  const [busy, setBusy] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [reviewing, setReviewing] = useState(null);
  const [reviewAction, setReviewAction] = useState("review");
  const openReview = (driver, action = "review") => {
    setReviewAction(action);
    setReviewing(driver);
  };
  const [auditAccount, setAuditAccount] = useState(null);
  const [auditEvents, setAuditEvents] = useState(null);
  const [auditError, setAuditError] = useState("");
  const [correctionAccount, setCorrectionAccount] = useState(null);
  const [globalFeeBypass, setGlobalFeeBypass] = useState(null);
  const [waiverChange, setWaiverChange] = useState(null);
  const waiverLock = useRef(false);
  const [globalCommissionWaiver, setGlobalCommissionWaiver] = useState(null);
  const [globalWaiverSupported, setGlobalWaiverSupported] = useState(false);
  const [globalWaiverChange, setGlobalWaiverChange] = useState(null);
  const globalWaiverLock = useRef(false);
  const [displayNow, setDisplayNow] = useState(() => Date.now());
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    serviceType: "car",
    vehicleMake: "",
    vehicleModel: "",
    licensePlate: "",
    isTestDriver: false,
  });

  const applySettings = (settings) => {
    const global = globalCommissionWaiverSettings(settings);
    setGlobalFeeBypass(settings.globalDriverFeeBypass || null);
    setGlobalCommissionWaiver(global.waiver);
    setGlobalWaiverSupported(global.supported);
    setDisplayNow(Date.now());
  };
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [result, settings] = await Promise.all([
        adminApi.listAccounts("driver"),
        adminApi.settings(),
      ]);
      setDrivers(result.accounts || []);
      applySettings(settings);
    } catch (err) {
      setError(err.message || "Drivers could not be loaded.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const expiries = drivers
      .filter((driver) => driver.driverCommissionWaiver?.active === true)
      .map((driver) => Date.parse(driver.driverCommissionWaiver.expiresAt))
      .filter((expiry) => Number.isFinite(expiry) && expiry > displayNow);
    const global = globalCommissionWaiverDisplay(globalCommissionWaiver, displayNow);
    if (global.active && global.expiryMs > displayNow) expiries.push(global.expiryMs);
    if (!expiries.length) return;
    const delay = Math.max(0, Math.min(...expiries) - Date.now() + 1);
    const timer = window.setTimeout(() => setDisplayNow(Date.now()), Math.min(delay, 2147483647));
    return () => window.clearTimeout(timer);
  }, [drivers, globalCommissionWaiver, displayNow]);

  const filtered = useMemo(
    () =>
      drivers.filter((driver) => {
        const term = search.trim().toLowerCase();
        const matchText =
          !term ||
          [
            driver.fullName,
            driver.email,
            driver.phone,
            driver.vehicle,
            driver.plate,
            driver.serviceType,
          ]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(term));
        const matchStatus = driverMatchesStatus(driver, statusFilter);
        return (
          matchText && matchStatus && (showTestDrivers || !driver.isTestDriver)
        );
      }),
    [drivers, search, statusFilter, showTestDrivers],
  );

  const run = async (key, work) => {
    setBusy(key);
    setError("");
    try {
      await work();
      await load();
    } catch (err) {
      setError(err.message || "The Driver account could not be updated.");
    } finally {
      setBusy("");
    }
  };

  const decisionConfirmed = async (account) => {
    setDecisionNotice(
      account.approvalStatus === "approved"
        ? `${account.fullName} approved — confirmed by the server.`
        : `${account.fullName} rejected — ${account.rejectionReason || "See the review for the saved reason."}`,
    );
    setReviewing(account);
    setDrivers((current) =>
      current.map((driver) =>
        driver.userId === account.userId ? account : driver,
      ),
    );
    // The decision response confirms success independently of a list refresh.
    // A failed list refresh reports its own error, never retries the decision.
    await load();
  };
  const createDriver = async (event) => {
    event.preventDefault();
    await run("create", async () => {
      await adminApi.createAccount({ role: "driver", ...form });
      setForm({
        fullName: "",
        email: "",
        phone: "",
        password: "",
        serviceType: "car",
        vehicleMake: "",
        vehicleModel: "",
        licensePlate: "",
        isTestDriver: false,
      });
      setShowCreate(false);
    });
  };
  const toggleFeeBypass = (driver) => {
    const active = driver.driverFeeBypass?.active === true;
    if (active) {
      if (
        !window.confirm(
          `Remove today's Driver fee bypass for ${driver.fullName}? The normal GH₵50 fee gate will apply again.`,
        )
      )
        return;
      run(`fee-bypass-${driver.userId}`, () =>
        adminApi.setDriverFeeBypass(driver.userId, false),
      );
      return;
    }
    const reason = window.prompt(
      `Reason for today's fee-gate bypass for ${driver.fullName}:`,
      "Supervised payment-flow test",
    );
    if (reason === null) return;
    run(`fee-bypass-${driver.userId}`, () =>
      adminApi.setDriverFeeBypass(driver.userId, true, reason),
    );
  };
  const toggleAllDriversFeeBypass = () => {
    if (globalFeeBypass?.active) {
      if (
        !window.confirm(
          "Remove today's all-Driver fee pass now? Drivers without a confirmed fee or individual bypass will be gated again immediately.",
        )
      )
        return;
      run("all-drivers-fee-bypass", () =>
        adminApi.setAllDriversFeeBypass(false),
      );
      return;
    }
    const reason = window.prompt(
      "Reason for today's all-Driver fee pass:",
      "Operational payment-flow support",
    );
    if (reason === null) return;
    if (
      !window.confirm(
        "Allow all approved Drivers to pass today's daily fee gate? This does not mark any payment as paid, and it can be removed immediately.",
      )
    )
      return;
    run("all-drivers-fee-bypass", () =>
      adminApi.setAllDriversFeeBypass(true, reason),
    );
  };

  const refreshDriverAccounts = async () => {
    const result = await adminApi.listAccounts("driver");
    setDrivers(result.accounts || []);
  };
  const saveCommissionWaiver = async (reason) => {
    if (!waiverChange || waiverLock.current) return;
    waiverLock.current = true;
    const { driver, enabled } = waiverChange;
    setBusy(`commission-waiver-${driver.userId}`);
    setError("");
    try {
      const result = await changeDriverCommissionWaiver({
        userId: driver.userId,
        enabled,
        reason: enabled ? reason : "",
        mutate: adminApi.setDriverCommissionWaiver,
        onConfirmed: (account) => {
          setDrivers((current) => current.map((item) => item.userId === account.userId ? account : item));
          setDecisionNotice(`${account.fullName || "Driver"}: ${enabled ? "30-day commission waiver granted" : "30-day commission waiver removed"} — confirmed by the server.`);
          setWaiverChange(null);
        },
        refresh: refreshDriverAccounts,
      });
      if (result.refreshWarning) setError(result.refreshWarning);
    } catch (err) {
      // A lost response might follow a successful write. Read the authority,
      // never blindly replay or extend a financial entitlement mutation.
      setWaiverChange(null);
      setError(`${err.message || "The waiver change could not be confirmed."} Refresh this Driver before trying again; no automatic retry was made.`);
      try { await refreshDriverAccounts(); } catch { /* Preserve the warning and the last confirmed view. */ }
    } finally {
      waiverLock.current = false;
      setBusy("");
    }
  };

  const refreshGlobalWaiverView = async () => {
    const [result, settings] = await Promise.all([
      adminApi.listAccounts("driver"),
      adminApi.settings(),
    ]);
    if (!globalCommissionWaiverSettings(settings).supported) {
      throw new Error("The refreshed settings did not confirm global waiver support.");
    }
    // Apply only after both reads succeed, preserving the confirmed mutation
    // response if either read fails. Never replay the entitlement mutation.
    setDrivers(result.accounts || []);
    applySettings(settings);
  };
  const saveGlobalCommissionWaiver = async (reason) => {
    if (!globalWaiverChange || globalWaiverLock.current || waiverLock.current || loading || busy || !globalWaiverSupported) return;
    globalWaiverLock.current = true;
    const { enabled } = globalWaiverChange;
    setBusy("all-drivers-commission-waiver");
    setError("");
    setDecisionNotice("");
    try {
      const result = await changeGlobalDriverCommissionWaiver({
        enabled,
        reason,
        mutate: adminApi.setAllDriversCommissionWaiver,
        onConfirmed: (waiver) => {
          setGlobalCommissionWaiver(waiver);
          setGlobalWaiverSupported(true);
          setDisplayNow(Date.now());
          setGlobalWaiverChange(null);
          setDecisionNotice(`All-Driver 30-day commission waiver ${enabled ? "granted" : "removed"} — confirmed by the server. Individual waivers and payments are unchanged.`);
        },
        refresh: refreshGlobalWaiverView,
      });
      if (result.refreshWarning) setError(result.refreshWarning);
    } catch (err) {
      setGlobalWaiverChange(null);
      setGlobalWaiverSupported(false);
      setError(`${err.message || "The global waiver change could not be confirmed."} The request may have succeeded despite a lost response. Settings are being checked without repeating the change; no automatic retry was made. Use Refresh Drivers before trying again.`);
      try { applySettings(await adminApi.settings()); } catch { /* Keep the warning and last confirmed state. */ }
    } finally {
      globalWaiverLock.current = false;
      setBusy("");
    }
  };

  const openAudit = async (driver) => {
    setAuditAccount(driver);
    setAuditEvents(null);
    setAuditError("");
    try {
      const result = await adminApi.accountLifecycle(driver.userId, "driver");
      setAuditEvents(result.events || []);
    } catch (err) {
      setAuditError(err.message || "The lifecycle audit could not be loaded.");
    }
  };

  const saveCorrection = async (payload) => {
    if (!correctionAccount) return;
    const key = `correct-${correctionAccount.userId}`;
    setBusy(key);
    setError("");
    try {
      await adminApi.correctAccountIdentity(correctionAccount.userId, payload);
      setCorrectionAccount(null);
      await load();
    } catch (err) {
      setError(
        err.message || "The Driver account correction could not be saved.",
      );
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Driver applications &amp; verification
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Every registration needs a manual administrator decision. Review
            documents, then approve or reject the application.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={loading || Boolean(busy)} onClick={load} className="rounded-xl border border-hy3n-border px-4 py-2.5 text-sm text-white hover:bg-white/5 disabled:opacity-50">Refresh Drivers</button>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-hy3n-gold px-4 py-2.5 text-sm font-semibold text-black hover:bg-hy3n-gold/90"
          >
            <Plus size={16} /> Register Driver
          </button>
        </div>
      </div>
      <div className="rounded-2xl border border-hy3n-green/30 bg-hy3n-green/10 p-4 text-sm text-muted-foreground">
        <span className="font-semibold text-hy3n-green">
          Verification safeguard:
        </span>{" "}
        new Drivers remain <span className="text-white">pending</span> and
        offline until an administrator reviews their submitted documents and
        approves them.
      </div>
      <div
        className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${globalFeeBypass?.active ? "border-amber-500/40 bg-amber-500/10" : "border-hy3n-border bg-hy3n-surface"}`}
      >
        <div>
          <p
            className={`text-sm font-semibold ${globalFeeBypass?.active ? "text-amber-100" : "text-white"}`}
          >
            All-Driver daily fee pass
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {globalFeeBypass?.active
              ? `Active today. ${globalFeeBypass.reason} This does not record a fee as paid.`
              : "Give all approved Drivers a same-day operational pass without changing individual Driver bypasses or payment records."}
          </p>
        </div>
        <button
          disabled={loading || Boolean(busy)}
          onClick={toggleAllDriversFeeBypass}
          className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${globalFeeBypass?.active ? "border-amber-500/40 text-amber-200 hover:bg-amber-500/10" : "border-hy3n-gold/50 bg-hy3n-gold/10 text-hy3n-gold hover:bg-hy3n-gold/20"}`}
        >
          <ShieldCheck size={16} />
          {busy === "all-drivers-fee-bypass"
            ? "Saving…"
            : globalFeeBypass?.active
              ? "Remove all-Driver pass"
              : "Pass fee for all Drivers today"}
        </button>
      </div>
      <GlobalDriverCommissionWaiver
        waiver={globalCommissionWaiver}
        supported={globalWaiverSupported}
        loading={loading}
        busy={Boolean(busy) || Boolean(waiverChange || reviewing || correctionAccount || showCreate)}
        saving={busy === "all-drivers-commission-waiver"}
        now={displayNow}
        onChange={(enabled) => {
          if (!loading && !busy && globalWaiverSupported && !globalWaiverLock.current && !waiverLock.current) setGlobalWaiverChange({ enabled });
        }}
      />
      {decisionNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100"
        >
          {decisionNotice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search Driver, phone, vehicle, plate, or type"
            className="w-full rounded-xl border border-hy3n-border bg-hy3n-surface py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-hy3n-gold/60"
          />
        </label>
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-xl border border-hy3n-border bg-hy3n-surface px-3 py-2.5 text-sm text-white outline-none"
        >
          <option value="all">All accounts</option>
          <option value="active">Approved &amp; enabled</option>
          <option value="inactive">Inactive (retained)</option>
          <option value="suspended">Blocked / suspended</option>
          <option value="pending">Awaiting approval</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <label className="inline-flex items-center gap-2 rounded-xl border border-hy3n-border bg-hy3n-surface px-3 py-2.5 text-sm text-white">
          <input
            type="checkbox"
            checked={showTestDrivers}
            onChange={(event) => setShowTestDrivers(event.target.checked)}
          />{" "}
          Show test Drivers
        </label>
      </div>
      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-hy3n-gold/30 border-t-hy3n-gold" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filtered.map((driver) => {
            const feeBypassActive = driver.driverFeeBypass?.active === true;
            const approval = driverApprovalDisplay(driver);
            return (
              <article
                key={driver.userId}
                className={`rounded-2xl border bg-hy3n-surface p-5 ${driver.isTestDriver ? "border-purple-500/40" : "border-hy3n-border"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-white">
                      {driver.fullName}
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {driver.email || driver.phone || "No contact details"}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <span
                      data-testid="driver-approval-status"
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${approval.tone === "approved" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : approval.tone === "rejected" ? "border-red-500/30 bg-red-500/10 text-red-200" : "border-amber-500/30 bg-amber-500/10 text-amber-200"}`}
                    >
                      {approval.label}
                    </span>
                    {driver.accountStatus !== "active" &&
                      driver.accountStatus && (
                        <span
                          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyle(driver.accountStatus)}`}
                        >
                          Account {accountAccessLabel(driver.accountStatus)}
                        </span>
                      )}
                    {driver.isTestDriver && (
                      <span className="rounded-full border border-purple-500/40 bg-purple-500/10 px-2.5 py-1 text-xs font-medium text-purple-200">
                        Test Driver
                      </span>
                    )}
                  </div>
                </div>
                <RetentionAudit
                  audit={driver.retentionAudit}
                  onView={() => openAudit(driver)}
                  className="mt-3"
                />
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-white/5 p-3">
                    <p className="text-muted-foreground">Driver type</p>
                    <p className="mt-1 capitalize text-white">
                      {driver.serviceType}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3">
                    <p className="text-muted-foreground">Vehicle</p>
                    <p className="mt-1 truncate text-white">
                      {driver.vehicle || "Not recorded"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3">
                    <p className="text-muted-foreground">Plate</p>
                    <p className="mt-1 text-white">
                      {driver.plate || "Not recorded"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3">
                    <p className="text-muted-foreground">Verification files</p>
                    <p className="mt-1 text-white">
                      {driverReferenceSummary(driver)}
                    </p>
                  </div>
                </div>
                {driver.approvalStatus === "rejected" &&
                  driver.rejectionReason && (
                    <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                      <span className="font-semibold">Rejection reason:</span>{" "}
                      {driver.rejectionReason}
                    </div>
                  )}
                {feeBypassActive && (
                  <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                    <span className="font-semibold">
                      Fee gate bypass active today.
                    </span>{" "}
                    {driver.driverFeeBypass.reason}
                  </div>
                )}
                <div
                  data-testid="driver-application-actions"
                  className="mt-4 rounded-xl border border-hy3n-gold/30 bg-hy3n-gold/5 p-3"
                >
                  <p className="text-sm font-semibold text-white">
                    {approval.status === "approved"
                      ? "Application approved"
                      : "Administrator decision"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {approval.status === "approved"
                      ? "Approved by an administrator. Account restoration is separate from verification."
                      : approval.status === "rejected"
                        ? "This application is rejected and cannot take rides. Review any corrected documents before approval."
                        : "Awaiting your decision — this Driver is not approved to take rides."}
                  </p>
                  {approval.decisionRequired && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!approval.decisionRequired}
                        onClick={() => openReview(driver, "approve")}
                        className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                      >
                        Approve Driver
                      </button>
                      <button
                        type="button"
                        onClick={() => openReview(driver, "reject")}
                        className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-500/20"
                      >
                        Reject Driver
                      </button>
                    </div>
                  )}
                  {approval.decisionRequired && (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Opens the fresh document checklist. Approval requires
                      valid required files and your confirmation; rejection
                      requires your reason.
                    </p>
                  )}
                </div>
                <DriverCommissionWaiver
                  driver={driver}
                  now={displayNow}
                  busy={Boolean(busy)}
                  onChange={(account, enabled) => setWaiverChange({ driver: account, enabled })}
                />
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    onClick={() => openReview(driver)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hy3n-gold/40 bg-hy3n-gold/10 px-3 py-2 text-xs font-medium text-hy3n-gold hover:bg-hy3n-gold/20"
                  >
                    <FileText size={13} />{" "}
                    {approval.status === "approved"
                      ? "View documents"
                      : "Review & approve"}
                  </button>
                  <button
                    disabled={busy === `correct-${driver.userId}`}
                    onClick={() => setCorrectionAccount(driver)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hy3n-gold/40 px-3 py-2 text-xs text-hy3n-gold hover:bg-hy3n-gold/10 disabled:opacity-50"
                  >
                    <Pencil size={13} /> Correct details
                  </button>
                  <button
                    onClick={() => openAudit(driver)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hy3n-border px-3 py-2 text-xs text-white hover:bg-white/5"
                  >
                    Audit
                  </button>
                  {driver.phone && (
                    <a
                      href={`tel:${driver.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-hy3n-border px-3 py-2 text-xs text-white hover:bg-white/5"
                    >
                      Call
                    </a>
                  )}
                  <button
                    disabled={busy === `fee-bypass-${driver.userId}`}
                    onClick={() => toggleFeeBypass(driver)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-50 ${feeBypassActive ? "border-amber-500/30 text-amber-200 hover:bg-amber-500/10" : "border-hy3n-border text-white hover:bg-white/5"}`}
                  >
                    <ShieldCheck size={13} />{" "}
                    {feeBypassActive ? "Remove fee bypass" : "Bypass fee today"}
                  </button>
                </div>
                <div className="mt-4 border-t border-hy3n-border pt-3">
                  <p className="mb-2 text-xs font-semibold text-white">
                    Account access
                  </p>
                  <AccountLifecycleActions
                    account={driver}
                    role="driver"
                    busy={busy}
                    onAction={(action) =>
                      run(`status-${driver.userId}`, () =>
                        adminApi.setAccountStatus(
                          driver.userId,
                          "driver",
                          action.status,
                        ),
                      )
                    }
                  />
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Block / suspend restricts login without requesting deletion.
                    Release enables login again, not document approval.
                  </p>
                </div>
              </article>
            );
          })}
          {!filtered.length && (
            <div className="col-span-full rounded-2xl border border-hy3n-border bg-hy3n-surface py-14 text-center text-sm text-muted-foreground">
              No Driver accounts match these filters.
            </div>
          )}
        </div>
      )}
      {reviewing && (
        <DriverDocumentReview
          key={reviewing.userId}
          driver={reviewing}
          initialAction={reviewAction}
          onClose={() => setReviewing(null)}
          onDecision={decisionConfirmed}
        />
      )}
      {waiverChange && (
        <DriverCommissionWaiverDialog
          key={`${waiverChange.driver.userId}-${waiverChange.enabled}`}
          driver={waiverChange.driver}
          enabled={waiverChange.enabled}
          saving={busy === `commission-waiver-${waiverChange.driver.userId}`}
          onClose={() => { if (!waiverLock.current) setWaiverChange(null); }}
          onSave={saveCommissionWaiver}
        />
      )}
      {globalWaiverChange && (
        <GlobalDriverCommissionWaiverDialog
          key={`global-${globalWaiverChange.enabled}`}
          waiver={globalCommissionWaiver}
          enabled={globalWaiverChange.enabled}
          saving={busy === "all-drivers-commission-waiver"}
          blocked={loading || !globalWaiverSupported || Boolean(busy && busy !== "all-drivers-commission-waiver")}
          onClose={() => { if (!globalWaiverLock.current) setGlobalWaiverChange(null); }}
          onSave={saveGlobalCommissionWaiver}
        />
      )}
      {correctionAccount && (
        <AccountCorrectionDialog
          account={correctionAccount}
          role="driver"
          saving={busy === `correct-${correctionAccount.userId}`}
          onClose={() => setCorrectionAccount(null)}
          onSave={saveCorrection}
        />
      )}
      {auditAccount && (
        <LifecycleAuditDialog
          account={auditAccount}
          events={auditEvents}
          error={auditError}
          onClose={() => setAuditAccount(null)}
        />
      )}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={createDriver}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-hy3n-border bg-hy3n-surface p-6"
          >
            <div className="mb-5 flex items-center gap-2">
              <Car className="text-hy3n-gold" size={20} />
              <h2 className="font-semibold text-white">Register Driver</h2>
            </div>
            <p className="mb-4 text-xs text-muted-foreground">
              The account starts pending and offline. Ask the Driver to submit
              their documents before approving them.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ["fullName", "Full name", "text"],
                ["email", "Email", "email"],
                ["phone", "Phone", "tel"],
                ["password", "Temporary password (10+ characters)", "password"],
                ["vehicleMake", "Vehicle make", "text"],
                ["vehicleModel", "Vehicle model", "text"],
                ["licensePlate", "Plate number", "text"],
              ].map(([key, label, type]) => (
                <label key={key} className="text-xs text-muted-foreground">
                  {label}
                  <input
                    required
                    value={form[key]}
                    type={type}
                    minLength={key === "password" ? 10 : undefined}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        [key]: event.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-hy3n-border bg-hy3n-bg px-3 py-2.5 text-sm text-white outline-none focus:border-hy3n-gold/60"
                  />
                </label>
              ))}
              <label className="text-xs text-muted-foreground">
                Driver type
                <select
                  value={form.serviceType}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      serviceType: event.target.value,
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-hy3n-border bg-hy3n-bg px-3 py-2.5 text-sm text-white outline-none"
                >
                  {serviceTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="mt-5 flex items-start gap-3 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3 text-sm text-purple-100">
              <input
                type="checkbox"
                checked={form.isTestDriver}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    isTestDriver: event.target.checked,
                  }))
                }
                className="mt-0.5"
              />
              <span>
                <span className="font-semibold">Create as Test Driver</span>
                <span className="mt-0.5 block text-xs text-purple-200/80">
                  Test Drivers are clearly labelled and excluded from analytics
                  and financial reports by default.
                </span>
              </span>
            </label>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="flex-1 rounded-xl border border-hy3n-border py-2.5 text-sm text-muted-foreground"
              >
                Cancel
              </button>
              <button
                disabled={busy === "create"}
                className="flex-1 rounded-xl bg-hy3n-gold py-2.5 text-sm font-semibold text-black disabled:opacity-50"
              >
                {busy === "create" ? "Registering…" : "Register pending Driver"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
