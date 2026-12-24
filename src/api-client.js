/* AgriSettleX REST client. Set window.AGRISETTLEX_API_BASE before this file to override the API URL. */
(() => {
  'use strict';
  const BASE = (window.AGRISETTLEX_API_BASE || '/api/v1').replace(/\/$/, '');
  let memoryToken = null;

  function setToken(token) {
    memoryToken = token || null;
  }
  function getToken() {
    return memoryToken;
  }
  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    const token = getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${BASE}${path}`, { ...options, headers });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
    return payload;
  }
  const json = (value) => JSON.stringify(value);
  const api = {
    baseUrl: BASE,
    setToken,
    getToken,
    request,
    login: async (credentials) => {
      const result = await request('/auth/login', { method: 'POST', body: json(credentials) });
      setToken(result.token);
      return result;
    },
    register: async (details) => {
      const result = await request('/auth/register', { method: 'POST', body: json(details) });
      setToken(result.token);
      return result;
    },
    firebaseLogin: async (idToken) => {
      const result = await request('/auth/firebase', { method: 'POST', body: json({ idToken }) });
      setToken(result.token);
      return result;
    },
    me: () => request('/auth/me'),
    dashboardOverview: () => request('/dashboard/overview'),
    listings: () => request('/listings'),
    createListing: (data) => request('/listings', { method: 'POST', body: json(data) }),
    agreements: () => request('/agreements'),
    createAgreement: (data) => request('/agreements', { method: 'POST', body: json(data) }),
    acceptAgreement: (id) => request(`/agreements/${encodeURIComponent(id)}/accept`, { method: 'POST', body: json({}) }),
    confirmAgreementDelivery: (id) =>
      request(`/agreements/${encodeURIComponent(id)}/confirm-delivery`, { method: 'POST', body: json({}) }),
    invoices: () => request('/invoices'),
    checkInvoiceDuplicate: (query) => request(`/invoices/check-duplicate?query=${encodeURIComponent(query)}`),
    uploadInvoice: (formData) => request('/invoices', { method: 'POST', body: formData }),
    submitInvoice: (formData) => request('/invoices', { method: 'POST', body: formData }),
    reviewInvoice: (id, data) => request(`/invoices/${encodeURIComponent(id)}/review`, { method: 'POST', body: json(data) }),
    downloadInvoiceDocument: async (id) => {
      const headers = new Headers();
      if (memoryToken) headers.set('Authorization', `Bearer ${memoryToken}`);
      const res = await fetch(`${BASE}/invoices/${encodeURIComponent(id)}/document`, { headers });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Unable to download invoice (${res.status})`);
      }
      return res.blob();
    },
    shipments: () => request('/shipments'),
    updateShipmentStatus: (id, status) =>
      request(`/shipments/${encodeURIComponent(id)}/status`, { method: 'POST', body: json({ status }) }),
    settlementParticipants: () => request('/settlements/participants'),
    obligations: (params = {}) => {
      const qs = new URLSearchParams();
      if (params.status) qs.set('status', params.status);
      if (params.currency) qs.set('currency', params.currency);
      const queryStr = qs.toString();
      return request(`/settlements/obligations${queryStr ? `?${queryStr}` : ''}`);
    },
    createObligation: (data) => request('/settlements/obligations', { method: 'POST', body: json(data) }),
    verifyObligation: (id) => request(`/settlements/obligations/${encodeURIComponent(id)}/verify`, { method: 'POST', body: json({}) }),
    calculateNetting: (data = {}) => request('/settlements/calculate', { method: 'POST', body: json(data) }),
    settlementBatches: () => request('/settlements/batches'),
    createSettlementBatch: (data = {}) => request('/settlements/batches', { method: 'POST', body: json(data) }),
    approveSettlementBatch: (id) =>
      request(`/settlements/batches/${encodeURIComponent(id)}/approve`, { method: 'POST', body: json({ decision: 'approved' }) }),
    completeSettlementBatch: (id) =>
      request(`/settlements/batches/${encodeURIComponent(id)}/complete`, { method: 'POST', body: json({}) }),
    adminParticipants: () => request('/admin/participants'),
    disputes: () => request('/disputes'),
    createDispute: (data) => request('/disputes', { method: 'POST', body: json(data) }),
    resolveDispute: (id, resolution) =>
      request(`/disputes/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: json({ resolution }) }),
    blockchainStatus: () => request('/blockchain/status'),
    blockchainEvents: () => request('/blockchain/events'),
    blockchainReceipt: (txHash) => request(`/blockchain/receipt/${encodeURIComponent(txHash)}`),
    anchorDocument: (data) => request('/blockchain/anchor', { method: 'POST', body: json(data) }),
    recordBlockchainEvent: (data) => request('/blockchain/events', { method: 'POST', body: json(data) }),
    verifyBlockchainDocument: (hash) => request(`/blockchain/verify/${encodeURIComponent(hash)}`),
    verifyBlockchainEvent: (hash) => request(`/blockchain/verify-event/${encodeURIComponent(hash)}`),
    logout: () => setToken(null),
  };
  window.AgriSettleXAPI = api;
})();
