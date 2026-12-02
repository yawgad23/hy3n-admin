import { auth } from "@/api/firebaseClient";

const API_BASE_URL = (
  import.meta.env.VITE_ADMIN_API_BASE_URL || "https://api-yvurtipaxq-ew.a.run.app"
).replace(/\/$/, "");
const ACCESS_PROOF_KEY = "hy3n_admin_access_proof";

function accessProof() {
  return sessionStorage.getItem(ACCESS_PROOF_KEY) || "";
}

function clearAccessProof() {
  sessionStorage.removeItem(ACCESS_PROOF_KEY);
}

function identityToken(user, signal) {
  if (!signal) return user.getIdToken();
  if (signal.aborted) return Promise.reject(new DOMException("The request was cancelled.", "AbortError"));
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException("The request was cancelled.", "AbortError"));
    signal.addEventListener("abort", abort, { once: true });
    Promise.resolve().then(() => user.getIdToken()).then(
      (token) => { signal.removeEventListener("abort", abort); resolve(token); },
      (error) => { signal.removeEventListener("abort", abort); reject(error); },
    );
  });
}

async function request(path, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in with an administrator account first.");

  const token = await identityToken(user, options.signal);
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(accessProof() ? { "X-HY3N-Admin-Access": accessProof() } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (body.code === "ADMIN_ACCESS_CODE_REQUIRED") {
      clearAccessProof();
      window.dispatchEvent(new Event("hy3n:admin-access-code-required"));
    }
    const error = new Error(body.error || "The administrator request could not be completed.");
    error.code = body.code;
    error.status = response.status;
    error.missingDocuments = body.missingDocuments;
    error.reply = body.reply;
    throw error;
  }
  return body;
}

export const adminApi = {
  session() {
    return request("/api/admin/session");
  },

  async verifyAccessCode(accessCode) {
    const result = await request("/api/admin/access-code/verify", {
      method: "POST",
      body: JSON.stringify({ accessCode }),
    });
    if (!result.accessProof) throw new Error("The administrator access code could not be verified.");
    sessionStorage.setItem(ACCESS_PROOF_KEY, result.accessProof);
    return result;
  },

  clearAccessCode() {
    clearAccessProof();
  },

  listAccounts(role) {
    return request(`/api/admin/accounts?role=${encodeURIComponent(role)}`);
  },

  accountSummary() {
    return request("/api/admin/account-summary");
  },

  createAccount(payload) {
    return request("/api/admin/accounts", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  setAccountStatus(userId, role, status) {
    return request(`/api/admin/accounts/${encodeURIComponent(userId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ role, status }),
    });
  },

  correctAccountIdentity(userId, payload) {
    return request(`/api/admin/accounts/${encodeURIComponent(userId)}/identity`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  driverDocuments(userId, options = {}) {
    return request(`/api/admin/drivers/${encodeURIComponent(userId)}/documents`, {
      signal: options.signal,
      cache: "no-store",
    });
  },

  setDriverApproval(userId, approvalStatus, reason = "", documentRevision) {
    return request(`/api/admin/drivers/${encodeURIComponent(userId)}/approval`, {
      method: "PATCH",
      cache: "no-store",
      body: JSON.stringify({ approvalStatus, reason, documentRevision }),
    });
  },

  setDriverFeeBypass(userId, enabled, reason = "") {
    return request(`/api/admin/drivers/${encodeURIComponent(userId)}/fee-bypass`, {
      method: "PATCH",
      body: JSON.stringify({ enabled, reason }),
    });
  },

  setDriverCommissionWaiver(userId, enabled, reason = "") {
    return request(`/api/admin/drivers/${encodeURIComponent(userId)}/commission-waiver`, {
      method: "PATCH",
      cache: "no-store",
      body: JSON.stringify({ enabled, reason }),
    });
  },

  removeAccount(userId, role) {
    return request(`/api/admin/accounts/${encodeURIComponent(userId)}?role=${encodeURIComponent(role)}`, {
      method: "DELETE",
    });
  },

  deactivateAccount(userId, role) {
    return request(`/api/admin/accounts/${encodeURIComponent(userId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ role, status: "inactive" }),
    });
  },

  accountLifecycle(userId, role) {
    return request(`/api/admin/accounts/${encodeURIComponent(userId)}/lifecycle?role=${encodeURIComponent(role)}`);
  },

  driverFees(filters = {}) {
    const query = new URLSearchParams();
    if (filters.dateFrom) query.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) query.set("dateTo", filters.dateTo);
    if (filters.status) query.set("status", filters.status);
    if (filters.includeTestDrivers) query.set("includeTestDrivers", "true");
    const suffix = query.toString();
    return request(`/api/admin/driver-fees${suffix ? `?${suffix}` : ""}`);
  },

  settings() {
    return request("/api/admin/settings", { cache: "no-store" });
  },

  updatePlatformFee(serviceType, amount) {
    return request(`/api/admin/settings/platform-fees/${encodeURIComponent(serviceType)}`, {
      method: "PUT",
      body: JSON.stringify({ amount }),
    });
  },

  setAllDriversFeeBypass(enabled, reason = "") {
    return request("/api/admin/settings/driver-fee-bypass", {
      method: "PATCH",
      body: JSON.stringify({ enabled, reason }),
    });
  },

  setAllDriversCommissionWaiver(enabled, reason = "") {
    return request("/api/admin/settings/driver-commission-waiver", {
      method: "PATCH",
      cache: "no-store",
      body: JSON.stringify({ enabled, reason }),
    });
  },

  fareRates() {
    return request('/api/admin/settings/fares');
  },

  updateFareRate(category, payload) {
    return request(`/api/admin/settings/fares/${encodeURIComponent(category)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  listAdministratorAccess() {
    return request("/api/admin/access");
  },

  createAdministrator({ name, email, phone, password }) {
    return request("/api/admin/administrators", {
      method: "POST",
      cache: "no-store",
      body: JSON.stringify({ name, email: email.trim().toLowerCase(), phone, password }),
    });
  },

  updateAdministratorAccess(email, payload) {
    return request(`/api/admin/access/${encodeURIComponent(email)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  liveRides() {
    return request("/api/admin/rides/live");
  },

  tripDetails(rideId) {
    return request(`/api/admin/rides/${encodeURIComponent(rideId)}/details`);
  },

  rideFinancials(filters = {}) {
    const query = new URLSearchParams();
    if (filters.dateFrom) query.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) query.set("dateTo", filters.dateTo);
    const suffix = query.toString();
    return request(`/api/admin/financials/rides${suffix ? `?${suffix}` : ""}`);
  },

  walletTopUps(filters = {}) {
    const query = new URLSearchParams();
    if (filters.dateFrom) query.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) query.set("dateTo", filters.dateTo);
    if (filters.status) query.set("status", filters.status);
    const suffix = query.toString();
    return request(`/api/admin/financials/wallet-topups${suffix ? `?${suffix}` : ""}`);
  },

  latestFinancialReconciliation() {
    return request('/api/admin/financials/reconciliation/latest');
  },

  notifications() {
    return request("/api/admin/notifications");
  },

  supportTickets(options = {}) {
    return request("/api/admin/support", { signal: options.signal, cache: "no-store" });
  },

  saveSupportTicket(ticketId, metadata) {
    return request(`/api/admin/support${ticketId ? `/${encodeURIComponent(ticketId)}` : ""}`, {
      method: ticketId ? "PATCH" : "POST",
      cache: "no-store",
      body: JSON.stringify(metadata),
    });
  },

  archiveSupportTicket(ticketId) {
    return request(`/api/admin/support/${encodeURIComponent(ticketId)}`, {
      method: "DELETE",
      cache: "no-store",
    });
  },

  supportReplies(ticketId, options = {}) {
    return request(`/api/admin/support/${encodeURIComponent(ticketId)}/replies`, {
      signal: options.signal,
      cache: "no-store",
    });
  },

  sendSupportReply(ticketId, message, requestId) {
    return request(`/api/admin/support/${encodeURIComponent(ticketId)}/replies`, {
      method: "POST",
      cache: "no-store",
      body: JSON.stringify({ message, requestId }),
    });
  },

  broadcastNotification(payload) {
    return request("/api/admin/notifications/broadcast", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
