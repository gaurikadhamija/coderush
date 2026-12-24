(() => {
  'use strict';

  const { ROLE_CONFIG, NAV_LABELS, TIMELINE_STEPS, createInitialState } = window.AgriSettleX;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCurrency(num) {
    const val = Number(num) || 0;
    return '$' + val.toLocaleString('en-US');
  }

  function statusBadge(status) {
    const normalized = String(status || 'Pending').toLowerCase();
    let tone = 'pending';
    if (
      ['approved', 'accepted', 'active', 'verified', 'confirmed', 'nominal', 'stored', 'offer sent', 'resolved'].includes(
        normalized
      )
    ) {
      tone = 'approved';
    } else if (['completed', 'paid', 'delivered', 'settled'].includes(normalized)) {
      tone = 'completed';
    } else if (['reserved'].includes(normalized)) {
      tone = 'reserved';
    } else if (['disputed', 'flagged', 'warning', 'open', 'not_found', 'not found'].includes(normalized)) {
      tone = 'disputed';
    } else if (['rejected', 'failed', 'error', 'cancelled'].includes(normalized)) {
      tone = 'rejected';
    }
    return `<span class="status-badge status-badge--${tone}">${escapeHtml(status)}</span>`;
  }

  function formatStatusLabel(raw) {
    const val = String(raw || 'not_anchored').toLowerCase();
    const map = {
      confirmed: 'Confirmed',
      verified: 'Verified',
      pending: 'Pending',
      reserved: 'Reserved',
      settled: 'Settled',
      failed: 'Failed',
      not_anchored: 'Not Anchored',
      not_found: 'Not Found',
      open: 'Open',
      resolved: 'Resolved',
      in_transit: 'In Transit',
      dispatched: 'Dispatched',
      delivered: 'Delivered',
      accepted: 'Accepted',
      approved: 'Approved',
      completed: 'Completed',
      disputed: 'Disputed',
      rejected: 'Rejected',
      proposed: 'Pending',
    };
    return map[val] || String(raw || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  const OBLIGATION_TYPE_LABELS = {
    invoice_payable: 'Invoice Payable',
    freight_fee: 'Freight / Logistics Fee',
    storage_fee: 'Warehouse Storage Fee',
    quality_adjustment: 'Quality Adjustment',
    advance_repayment: 'Advance Repayment',
    other: 'Other Obligation',
  };

  function formatInr(num, currency = 'INR') {
    const val = Number(num) || 0;
    const code = String(currency || 'INR').toUpperCase() === 'USD' ? 'USD' : 'INR';
    const locale = code === 'INR' ? 'en-IN' : 'en-US';
    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(val);
    } catch {
      return `${code === 'INR' ? '₹' : '$'}${val.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  }

  function formatObligationTypeLabel(raw) {
    const key = String(raw || 'invoice_payable').toLowerCase();
    return OBLIGATION_TYPE_LABELS[key] || String(raw || 'Other').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function getCropImage(cropName) {
    const name = String(cropName || '').toLowerCase();
    if (/chickpea|chana|kabuli|pulse|lentil|dal|gram|bean/.test(name)) {
      return '/src/assets/images/chickpea_pulses_mandi_1798097740466.jpg';
    }
    if (/soy|mustard|oilseed|groundnut|sesame/.test(name)) {
      return '/src/assets/images/soybean_harvest_inspection_1798097740896.jpg';
    }
    if (/paddy|basmati|rice/.test(name)) {
      return '/src/assets/images/workspace/field-sunrise.webp';
    }
    if (/wheat|sharbati|barley|grain|corn|maize/.test(name)) {
      return '/src/assets/images/workspace/wheat-harvest.webp';
    }
    return '/src/assets/images/workspace/produce-market.webp';
  }

  function getUserPortrait(role) {
    if (String(role || '').toLowerCase() === 'farmer') {
      return '/src/assets/images/indian_farmer_portrait_1798097739506.jpg';
    }
    return '';
  }

  function formatShortDate(raw) {
    if (!raw) return 'Date not recorded';
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return String(raw);
    return dt.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function shortHash(value, head = 10, tail = 8) {
    const str = String(value || '').trim();
    if (!str) return '—';
    if (str.length <= head + tail + 3) return str;
    return `${str.slice(0, head)}...${str.slice(-tail)}`;
  }

  function copyBtnHtml(value, label = 'Copy') {
    if (!value) return '';
    return `<button type="button" class="ws-copy-btn" data-copy-text="${escapeHtml(value)}" title="Copy full value">${escapeHtml(label)}</button>`;
  }

  // Shared reference for module-level blockchain label helpers.
  let activeWorkspaceState = null;

  function isLocalChainMode(chainIdOverride = null) {
    if (Number(chainIdOverride) === 31337) return true;
    const blockchainStatus = activeWorkspaceState?.blockchainStatus;
    if (blockchainStatus && typeof blockchainStatus.isLocalDemo === 'boolean') {
      return blockchainStatus.isLocalDemo;
    }
    return true;
  }

  function shortChainLabel() {
    return isLocalChainMode() ? 'LOCAL BLOCKCHAIN DEMO' : 'Polygon Amoy';
  }

  function activeChainLabel() {
    const cid = activeWorkspaceState?.blockchainStatus?.chainId || (isLocalChainMode() ? 31337 : 80002);
    return isLocalChainMode()
      ? `LOCAL BLOCKCHAIN DEMO · Hardhat Local EVM (Chain ID ${cid})`
      : `Polygon Amoy Testnet · Chain ID ${cid}`;
  }

  function explorerTxLink(txHash, explorerBase = null, chainIdOverride = null) {
    if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(String(txHash).trim())) return '';
    if (isLocalChainMode(chainIdOverride) || !explorerBase) {
      return `<button type="button" class="ws-copy-btn" data-view-receipt="${escapeHtml(txHash)}" title="Inspect live EVM transaction receipt">Receipt</button>`;
    }
    const url = `${explorerBase.replace(/\/$/, '')}/tx/${encodeURIComponent(txHash)}`;
    return `<a class="ws-explorer-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">PolygonScan &nearr;</a>`;
  }

  function explorerAddressLink(address, explorerBase = null) {
    if (!address || !/^0x[0-9a-fA-F]{40}$/.test(String(address).trim())) return '';
    if (isLocalChainMode() || !explorerBase) {
      return `<span class="ws-mono-chip">Local Hardhat EVM</span>`;
    }
    const url = `${explorerBase.replace(/\/$/, '')}/address/${encodeURIComponent(address)}`;
    return `<a class="ws-explorer-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Contract &nearr;</a>`;
  }

  async function computeFileSha256(file) {
    if (!file) {
      throw new Error('No file selected.');
    }
    const buffer = await file.arrayBuffer();
    if (window.crypto && window.crypto.subtle) {
      try {
        const digest = await window.crypto.subtle.digest('SHA-256', buffer);
        const hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        return `0x${hex}`;
      } catch {
        /* fallback to pure-JS SHA-256 on restricted file:// contexts */
      }
    }
    if (typeof window.AgriSettleXSha256Bytes === 'function') {
      return window.AgriSettleXSha256Bytes(new Uint8Array(buffer));
    }
    throw new Error('SHA-256 hashing is unavailable.');
  }

  function computeNetting(obligations) {
    const balances = new Map();
    let grossTotal = 0;

    obligations.forEach((obl) => {
      const amt = Number(obl.amount) || 0;
      if (amt <= 0) {
        return;
      }
      grossTotal += amt;
      balances.set(obl.from, (balances.get(obl.from) || 0) - amt);
      balances.set(obl.to, (balances.get(obl.to) || 0) + amt);
    });

    const participantRows = Array.from(balances.entries()).map(([participant, net]) => ({
      participant,
      net,
    }));

    const debtors = participantRows
      .filter((r) => r.net < 0)
      .map((r) => ({ name: r.participant, amt: Math.abs(r.net) }))
      .sort((a, b) => b.amt - a.amt);

    const creditors = participantRows
      .filter((r) => r.net > 0)
      .map((r) => ({ name: r.participant, amt: r.net }))
      .sort((a, b) => b.amt - a.amt);

    const netTransfers = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(debtors[i].amt, creditors[j].amt);
      if (pay > 0) {
        netTransfers.push({
          from: debtors[i].name,
          to: creditors[j].name,
          amount: pay,
        });
      }
      debtors[i].amt -= pay;
      creditors[j].amt -= pay;
      if (debtors[i].amt <= 0.01) {
        i += 1;
      }
      if (creditors[j].amt <= 0.01) {
        j += 1;
      }
    }

    const netTotal = netTransfers.reduce((sum, item) => sum + item.amount, 0);
    const saved = Math.max(grossTotal - netTotal, 0);

    return {
      grossTotal,
      netTotal,
      saved,
      participantRows,
      netTransfers,
    };
  }

  function createWorkspaceController({ onLogout }) {
    let state = createInitialState();
    activeWorkspaceState = state;
    let currentUser = null;
    let currentTab = 'overview';
    let searchQuery = '';
    let invoiceFilter = 'All';
    let blockchainFilter = 'All';
    let verifyDocResult = null;
    let verifyEventResult = null;
    let toastTimer = null;

    const elements = {
      sidebarNav: document.getElementById('ws-sidebar-nav'),
      sidebarRoleTag: document.getElementById('ws-sidebar-role'),
      workspaceTitle: document.getElementById('ws-topbar-title'),
      searchInput: document.getElementById('ws-global-search'),
      notifBtn: document.getElementById('ws-notif-btn'),
      notifBadge: document.getElementById('ws-notif-badge'),
      notifDrawer: document.getElementById('ws-notif-popover'),
      notifList: document.getElementById('ws-notif-list'),
      markAllReadBtn: document.getElementById('ws-mark-all-read'),
      helpBtn: document.getElementById('ws-help-btn'),
      avatarEl: document.getElementById('ws-user-avatar'),
      userNameEl: document.getElementById('ws-user-name'),
      userRoleEl: document.getElementById('ws-user-role'),
      userMenuTrigger: document.getElementById('ws-user-menu-trigger'),
      userDropdown: document.getElementById('ws-user-dropdown'),
      mainContent: document.getElementById('ws-main-content'),
      sidebar: document.getElementById('ws-sidebar'),
      sidebarToggle: document.getElementById('ws-sidebar-toggle'),
      sidebarOverlay: document.getElementById('ws-sidebar-overlay'),
      modalBackdrop: document.getElementById('ws-modal'),
      modalKicker: document.getElementById('ws-modal-kicker'),
      modalTitle: document.getElementById('ws-modal-title'),
      modalBody: document.getElementById('ws-modal-body'),
      modalClose: document.getElementById('ws-modal-close'),
      toast: document.getElementById('ws-toast'),
    };

    function showToast(message) {
      if (!elements.toast) {
        return;
      }
      elements.toast.textContent = message;
      elements.toast.hidden = false;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        elements.toast.hidden = true;
      }, 3200);
    }

    function pushNotification(category, title) {
      state.notifications.unshift({
        id: 'NTF-' + Date.now(),
        category,
        title,
        time: 'Just now',
        read: false,
      });
      renderNotifications();
    }

    function openWsModal(kicker, title, bodyHtml, onReady) {
      if (!elements.modalBackdrop || !elements.modalBody) {
        return;
      }
      elements.modalKicker.textContent = kicker;
      elements.modalTitle.textContent = title;
      elements.modalBody.innerHTML = bodyHtml;
      elements.modalBackdrop.hidden = false;
      document.body.style.overflow = 'hidden';
      if (typeof onReady === 'function') {
        onReady(elements.modalBody);
      }
    }

    function closeWsModal() {
      if (!elements.modalBackdrop) {
        return;
      }
      elements.modalBackdrop.hidden = true;
      document.body.style.overflow = '';
    }

    function openConfirmModal({ kicker = 'Please Confirm', title, message, meta = '', confirmLabel = 'Confirm', tone = 'sage', onConfirm }) {
      const btnClass = tone === 'danger' ? 'btn btn-danger-outline' : 'btn btn-sage';
      openWsModal(
        kicker,
        title,
        `
          <p class="ws-confirm-message">${escapeHtml(message)}</p>
          ${meta ? `<div class="ws-confirm-meta">${escapeHtml(meta)}</div>` : ''}
          <div class="modal-footer">
            <button type="button" class="btn btn-glass" id="ws-confirm-cancel">Cancel</button>
            <button type="button" class="${btnClass}" id="ws-confirm-ok">${escapeHtml(confirmLabel)}</button>
          </div>
        `,
        (body) => {
          const cancelBtn = body.querySelector('#ws-confirm-cancel');
          const okBtn = body.querySelector('#ws-confirm-ok');
          cancelBtn.addEventListener('click', closeWsModal);
          okBtn.addEventListener('click', () => {
            closeWsModal();
            if (typeof onConfirm === 'function') onConfirm();
          });
          okBtn.focus();
        }
      );
    }

    function closeSidebarMobile() {
      if (elements.sidebar) {
        elements.sidebar.classList.remove('is-open');
      }
      if (elements.sidebarOverlay) {
        elements.sidebarOverlay.hidden = true;
      }
      if (elements.sidebarToggle) {
        elements.sidebarToggle.setAttribute('aria-expanded', 'false');
      }
    }

    function renderNotifications() {
      const unreadCount = state.notifications.filter((n) => !n.read).length;
      if (elements.notifBadge) {
        elements.notifBadge.textContent = String(unreadCount);
        elements.notifBadge.hidden = unreadCount === 0;
      }

      if (!elements.notifList) {
        return;
      }

      if (!state.notifications.length) {
        elements.notifList.innerHTML = '<p class="ws-empty-note">No notifications yet.</p>';
        return;
      }

      elements.notifList.innerHTML = state.notifications
        .map(
          (item) => `
          <button type="button" class="ws-notif-item ${item.read ? 'is-read' : 'is-unread'}" data-notif-id="${escapeHtml(item.id)}">
            <div class="ws-notif-top">
              <span class="ws-notif-category">${escapeHtml(item.category)}</span>
              <span class="ws-notif-time">${escapeHtml(item.time)}</span>
            </div>
            <p class="ws-notif-title">${escapeHtml(item.title)}</p>
            <span class="ws-notif-state">${item.read ? 'Read' : 'Unread · Click to mark read'}</span>
          </button>
        `
        )
        .join('');

      elements.notifList.querySelectorAll('[data-notif-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-notif-id');
          const found = state.notifications.find((n) => n.id === id);
          if (found && !found.read) {
            found.read = true;
            renderNotifications();
          }
        });
      });
    }

    const NAV_ICON_PATHS = {
      overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
      listings: '<path d="M12 21V9M12 15C8.5 14 6 11 5 7.5C8.5 7.5 11 9.5 12 12.5M12 15C15.5 14 18 11 19 7.5C15.5 7.5 13 9.5 12 12.5" stroke-linecap="round" stroke-linejoin="round"/>',
      agreements: '<path d="M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M9 9h6M9 13h6M9 17h4" stroke-linecap="round"/>',
      invoices: '<path d="M6 3h9l4 4v14l-3-2-3 2-3-2-3 2V3Z" stroke-linejoin="round"/><path d="M9 11h6M9 15h4" stroke-linecap="round"/>',
      settlement: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10h18M7 14h4" stroke-linecap="round"/>',
      blockchain: '<path d="M12 2l7 4v8l-7 4-7-4V6l7-4Z" stroke-linejoin="round"/><path d="M12 10l7-4M12 10v8M12 10L5 6" stroke-linejoin="round"/>',
      passport: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><circle cx="12" cy="9.5" r="2.2"/><path d="M8.5 16c.8-1.6 2-2.2 3.5-2.2s2.7.6 3.5 2.2" stroke-linecap="round"/>',
      'weather-insurance': '<path d="M7 16a4 4 0 0 1 .4-8 5 5 0 0 1 9.6 1.5A3.5 3.5 0 0 1 17.5 16H7Z" stroke-linejoin="round"/><path d="M9 19l-1 2m4-2l-1 2m4-2l-1 2" stroke-linecap="round"/>',
      transactions: '<path d="M4 17l5-5 4 3 7-8" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 7h4v4" stroke-linecap="round" stroke-linejoin="round"/>',
      disputes: '<path d="M12 3l8 3v5c0 5-3.4 8.8-8 10-4.6-1.2-8-5-8-10V6l8-3Z" stroke-linejoin="round"/><path d="M12 8v4m0 4h.01" stroke-linecap="round"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" stroke-linecap="round" stroke-linejoin="round"/>',
      logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" stroke-linecap="round" stroke-linejoin="round"/>',
    };

    function navIconSvg(key) {
      const path = NAV_ICON_PATHS[key] || NAV_ICON_PATHS.overview;
      return `<svg class="ws-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${path}</svg>`;
    }

    function renderSidebar() {
      if (!currentUser || !elements.sidebarNav) {
        return;
      }
      const roleCfg = ROLE_CONFIG[currentUser.role] || ROLE_CONFIG.farmer;
      if (elements.sidebarRoleTag) {
        elements.sidebarRoleTag.textContent = `${roleCfg.label} Portal`;
      }

      const itemsHtml = roleCfg.navItems
        .map(
          (tabKey) => `
          <button
            type="button"
            class="ws-nav-item ${currentTab === tabKey ? 'is-active' : ''}"
            data-ws-tab="${escapeHtml(tabKey)}"
            ${currentTab === tabKey ? 'aria-current="page"' : ''}
          >
            ${navIconSvg(tabKey)}
            <span>${escapeHtml(NAV_LABELS[tabKey] || tabKey)}</span>
          </button>
        `
        )
        .join('');

      elements.sidebarNav.innerHTML = `
        ${itemsHtml}
        <button type="button" class="ws-nav-item ws-nav-item--logout" id="ws-sidebar-logout">
          ${navIconSvg('logout')}
          <span>Logout</span>
        </button>
      `;

      elements.sidebarNav.querySelectorAll('[data-ws-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-ws-tab');
          if (tab) {
            currentTab = tab;
            closeSidebarMobile();
            renderSidebar();
            renderMain();
          }
        });
      });

      const logoutBtn = document.getElementById('ws-sidebar-logout');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
          closeSidebarMobile();
          onLogout();
        });
      }
    }

    function renderTopbar() {
      if (!currentUser) {
        return;
      }
      const roleCfg = ROLE_CONFIG[currentUser.role] || ROLE_CONFIG.farmer;
      if (elements.workspaceTitle) {
        elements.workspaceTitle.textContent = roleCfg.workspaceTitle;
      }
      if (elements.userNameEl) {
        elements.userNameEl.textContent = currentUser.name;
      }
      if (elements.userRoleEl) {
        elements.userRoleEl.textContent = roleCfg.label;
      }
      if (elements.avatarEl) {
        const initials = currentUser.name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0].toUpperCase())
          .join('');
        elements.avatarEl.textContent = initials || 'AX';
      }
    }

    function matchesSearch(fields) {
      if (!searchQuery) {
        return true;
      }
      const q = searchQuery.toLowerCase();
      return fields.some((field) => String(field ?? '').toLowerCase().includes(q));
    }

    function renderTimelineStepper(activeStageIndex) {
      return `
        <div class="ws-timeline" aria-label="Crop-to-Cash Transaction Timeline">
          ${TIMELINE_STEPS.map((step, idx) => {
            let stateClass = '';
            if (idx < activeStageIndex) {
              stateClass = 'is-done';
            } else if (idx === activeStageIndex) {
              stateClass = 'is-current';
            }
            return `
              <div class="ws-timeline-step ${stateClass}">
                <span class="ws-timeline-dot tabular-nums">${idx + 1}</span>
                <span class="ws-timeline-label">${escapeHtml(step)}</span>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    function renderFarmerOverview() {
      const totalListings = state.cropListings.length;
      const activeAgreements = state.agreements.filter((a) => a.status !== 'Rejected').length;
      const pendingInvoices = state.invoices.filter((i) => i.status === 'Pending').length;
      const receivedTotal = state.invoices
        .filter((i) => i.status === 'Paid')
        .reduce((sum, i) => sum + i.amount, 0);
      const expectedTotal = state.invoices
        .filter((i) => i.status === 'Accepted' || i.status === 'Pending')
        .reduce((sum, i) => sum + i.amount, 0);

      const filteredListings = state.cropListings.filter((c) =>
        matchesSearch([c.id, c.crop, c.grade, c.location])
      );
      const filteredInvoices = state.invoices.filter((inv) => {
        const statusOk = invoiceFilter === 'All' || inv.status === invoiceFilter;
        return statusOk && matchesSearch([inv.id, inv.buyer, inv.status]);
      });

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Welcome back, ${escapeHtml(currentUser.name)}</p>
            <h2 class="ws-heading">Manage your harvest inventory, sales, and Crop-to-Cash receivables</h2>
            <p class="ws-subtext">Demo session · ${escapeHtml(ROLE_CONFIG.farmer.org)}</p>
          </div>
          <div class="ws-quick-actions">
            <button type="button" class="btn btn-sage btn-sm" id="ws-open-add-listing">+ Add Crop Listing</button>
            <button type="button" class="btn btn-glass btn-sm" id="ws-open-passport-btn">View Passport</button>
          </div>
        </div>

        <div class="ws-kpi-grid ws-kpi-grid--5">
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Total Crop Listings</span>
            <strong class="ws-kpi-value tabular-nums">${totalListings}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Active Purchase Agreements</span>
            <strong class="ws-kpi-value tabular-nums">${activeAgreements}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Pending Invoices</span>
            <strong class="ws-kpi-value tabular-nums">${pendingInvoices}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Payments Received</span>
            <strong class="ws-kpi-value tabular-nums">${formatCurrency(receivedTotal)}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Expected Receivables</span>
            <strong class="ws-kpi-value tabular-nums">${formatCurrency(expectedTotal)}</strong>
          </article>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Crop Inventory</h3>
              <p class="ws-card-subtitle">Active harvest lots listed for procurement</p>
            </div>
            <button type="button" class="btn btn-sage btn-sm" id="ws-add-listing-inline">Add Crop Listing</button>
          </div>
          ${renderCropListingsTable(filteredListings, 'farmer')}
        </section>

        <div class="ws-two-col">
          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">My Sales</h3>
                <p class="ws-card-subtitle">Active buyer agreements and delivery status</p>
              </div>
            </div>
            <div class="ws-table-wrap">
              <table class="ws-table">
                <thead>
                  <tr>
                    <th>Buyer</th>
                    <th>Crop</th>
                    <th class="num">Qty</th>
                    <th>Agreement</th>
                    <th>Delivery</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.agreements
                    .filter((a) => matchesSearch([a.id, a.buyer, a.crop, a.status, a.deliveryStatus]))
                    .map(
                      (a) => `
                    <tr>
                      <td><strong>${escapeHtml(a.buyer)}</strong></td>
                      <td>${escapeHtml(a.crop)}</td>
                      <td class="num tabular-nums">${a.quantity} MT</td>
                      <td>${statusBadge(a.status)}</td>
                      <td>${statusBadge(a.deliveryStatus)}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>

          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Financial Passport &amp; Weather Alerts</h3>
                <p class="ws-card-subtitle">Verified seasonal credibility &amp; sample climate alerts</p>
              </div>
              <button type="button" class="btn btn-glass btn-sm" id="ws-open-passport-card">View Passport</button>
            </div>
            <div class="ws-passport-mini-cover">
              <img
                src="/src/assets/images/indian_farmer_portrait_1798097739506.jpg"
                alt="Portrait of ${escapeHtml(currentUser.name)}"
                class="ws-passport-mini-avatar"
                referrerpolicy="no-referrer"
                onerror="this.style.display='none'"
              />
              <div class="ws-passport-mini-meta">
                <strong>${escapeHtml(currentUser.name)}</strong>
                <span>${escapeHtml(ROLE_CONFIG.farmer.org)}</span>
              </div>
              <span class="ws-passport-mini-badge">Portable ID</span>
            </div>
            <div class="ws-passport-summary">
              <div>
                <span class="ws-kpi-label">Active Agreements</span>
                <strong class="tabular-nums">${state.agreements.length} Trades</strong>
              </div>
              <div>
                <span class="ws-kpi-label">Accepted Invoices</span>
                <strong class="tabular-nums">${state.invoices.filter((i) => i.buyerAccepted).length} Verified</strong>
              </div>
              <div>
                <span class="ws-kpi-label">Anchored On-Chain</span>
                <strong class="tabular-nums">${state.invoices.filter((i) => String(i.blockchainStatus).toLowerCase() === 'confirmed').length} Proofs</strong>
              </div>
            </div>
            <div class="ws-alert-stack">
              ${state.weatherAlerts
                .map(
                  (w) => `
                <div class="ws-alert-item">
                  <div class="ws-alert-head">
                    <strong>${escapeHtml(w.region)}</strong>
                    ${statusBadge(w.severity)}
                  </div>
                  <p>${escapeHtml(w.message)}</p>
                </div>
              `
                )
                .join('')}
            </div>
          </section>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Invoice Wallet</h3>
              <p class="ws-card-subtitle">Upload private invoices, generate SHA-256 fingerprints, and anchor on ${escapeHtml(activeChainLabel())}</p>
            </div>
            <div class="ws-row-actions">
              <button type="button" class="btn btn-sage btn-sm" id="ws-open-upload-invoice">+ Upload &amp; Anchor Invoice</button>
              <div class="ws-filter-pills">
                ${['All', 'Pending', 'Accepted', 'Paid', 'Disputed']
                  .map(
                    (st) => `
                  <button type="button" class="ws-filter-pill ${invoiceFilter === st ? 'is-active' : ''}" data-inv-filter="${st}">
                    ${st}
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>
          </div>
          ${renderInvoicesTable(filteredInvoices, 'farmer')}
        </section>
      `;
    }

    function renderBuyerOverview() {
      const activePOs = state.agreements.length;
      const pendingDeliveries = state.agreements.filter((a) => !a.deliveryConfirmed).length;
      const awaitingInvoices = state.invoices.filter((i) => i.status === 'Pending').length;
      const totalPayables = state.invoices
        .filter((i) => i.status === 'Accepted' || i.status === 'Pending')
        .reduce((sum, i) => sum + i.amount, 0);

      const filteredListings = state.cropListings.filter((c) =>
        matchesSearch([c.id, c.crop, c.location, c.farmer])
      );

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Welcome back, ${escapeHtml(currentUser.name)}</p>
            <h2 class="ws-heading">Procure verified harvests, confirm deliveries, and approve invoices</h2>
            <p class="ws-subtext">Demo session · ${escapeHtml(ROLE_CONFIG.buyer.org)}</p>
          </div>
          <div class="ws-quick-actions">
            <button type="button" class="btn btn-sage btn-sm" data-jump-tab="agreements">Review Agreements</button>
            <button type="button" class="btn btn-glass btn-sm" data-jump-tab="settlement">Open Smart Settlement</button>
          </div>
        </div>

        <div class="ws-kpi-grid">
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Active Purchase Orders</span>
            <strong class="ws-kpi-value tabular-nums">${activePOs}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Pending Deliveries</span>
            <strong class="ws-kpi-value tabular-nums">${pendingDeliveries}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Invoices Awaiting Approval</span>
            <strong class="ws-kpi-value tabular-nums">${awaitingInvoices}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Total Payables</span>
            <strong class="ws-kpi-value tabular-nums">${formatCurrency(totalPayables)}</strong>
          </article>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Browse Crop Listings</h3>
              <p class="ws-card-subtitle">Available verified harvest lots from registered farmers</p>
            </div>
          </div>
          ${renderCropListingsTable(filteredListings, 'buyer')}
        </section>

        <section class="glass-panel ws-section-card">
          <div class="ws-section-visual-strip">
            <img
              src="/src/assets/images/agri_buyer_inspection_1798097740542.jpg"
              alt="Buyer and farmer inspecting grain samples inside a clean warehouse"
              class="ws-section-visual-photo"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
            <div class="ws-section-visual-scrim" aria-hidden="true"></div>
            <div class="ws-section-visual-copy">
              <h3 class="ws-card-title">Delivery Verification</h3>
              <p class="ws-card-subtitle">Compare expected vs received quantities before approving settlement</p>
            </div>
          </div>
          <div class="ws-table-wrap">
            <table class="ws-table">
              <thead>
                <tr>
                  <th>Agreement</th>
                  <th>Farmer</th>
                  <th class="num">Expected</th>
                  <th class="num">Received</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${state.agreements
                  .filter((a) => matchesSearch([a.id, a.crop, a.farmer, a.deliveryStatus]))
                  .map(
                    (a) => `
                  <tr>
                    <td class="tabular-nums"><strong>${escapeHtml(a.id)}</strong> · ${escapeHtml(a.crop)}</td>
                    <td>${escapeHtml(a.farmer)}</td>
                    <td class="num tabular-nums">${a.expectedQty} MT</td>
                    <td class="num tabular-nums">${a.receivedQty} MT</td>
                    <td>${statusBadge(a.deliveryConfirmed ? 'Completed' : a.deliveryStatus)}</td>
                    <td>
                      <div class="ws-row-actions">
                        <button type="button" class="btn btn-sage btn-xs" data-confirm-delivery="${escapeHtml(a.id)}" ${a.deliveryConfirmed ? 'disabled' : ''}>
                          ${a.deliveryConfirmed ? 'Confirmed' : 'Confirm Delivery'}
                        </button>
                        <button type="button" class="btn btn-glass btn-xs" data-report-discrepancy="${escapeHtml(a.id)}">
                          Report Discrepancy
                        </button>
                      </div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Invoice Management</h3>
              <p class="ws-card-subtitle">Approve validated invoices or raise a discrepancy dispute</p>
            </div>
          </div>
          ${renderInvoicesTable(
            state.invoices.filter((inv) => matchesSearch([inv.id, inv.farmer, inv.status])),
            'buyer'
          )}
        </section>
      `;
    }

    function renderTransporterWarehouseOverview() {
      const assigned = state.shipments.length;
      const inTransit = state.shipments.filter((s) => s.status === 'In Transit').length;
      const completed = state.shipments.filter((s) => s.status === 'Delivered').length;
      const pendingConfirm = state.shipments.filter((s) => !s.confirmed).length;

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Welcome back, ${escapeHtml(currentUser.name)}</p>
            <h2 class="ws-heading">Coordinate crop dispatches, delivery confirmations, and warehouse receipts</h2>
            <p class="ws-subtext">Demo session · ${escapeHtml(ROLE_CONFIG[currentUser.role].org)}</p>
          </div>
          <div class="ws-quick-actions">
            <button type="button" class="btn btn-sage btn-sm" id="ws-open-add-whr">+ Add Warehouse Receipt</button>
          </div>
        </div>

        <div class="ws-kpi-grid">
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Assigned Shipments</span>
            <strong class="ws-kpi-value tabular-nums">${assigned}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">In-Transit Shipments</span>
            <strong class="ws-kpi-value tabular-nums">${inTransit}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Completed Deliveries</span>
            <strong class="ws-kpi-value tabular-nums">${completed}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Pending Confirmations</span>
            <strong class="ws-kpi-value tabular-nums">${pendingConfirm}</strong>
          </article>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-section-visual-strip">
            <img
              src="/src/assets/images/workspace/crop-transport.webp"
              alt="Produce truck moving along a rural agricultural highway"
              class="ws-section-visual-photo"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
            <div class="ws-section-visual-scrim" aria-hidden="true"></div>
            <div class="ws-section-visual-copy">
              <h3 class="ws-card-title">Shipment Management &amp; Live Updates</h3>
              <p class="ws-card-subtitle">Advance consignment milestones and record delivery confirmation</p>
            </div>
          </div>
          <div class="ws-table-wrap">
            <table class="ws-table">
              <thead>
                <tr>
                  <th>Shipment ID</th>
                  <th>Crop</th>
                  <th>Pickup</th>
                  <th>Destination</th>
                  <th class="num">Quantity</th>
                  <th>Delivery Date</th>
                  <th>Status</th>
                  <th>Update Status</th>
                </tr>
              </thead>
              <tbody>
                ${state.shipments
                  .filter((s) => matchesSearch([s.id, s.crop, s.pickup, s.destination, s.status]))
                  .map(
                    (s) => `
                  <tr>
                    <td class="tabular-nums"><strong>${escapeHtml(s.id)}</strong></td>
                    <td>${escapeHtml(s.crop)}</td>
                    <td>${escapeHtml(s.pickup)}</td>
                    <td>${escapeHtml(s.destination)}</td>
                    <td class="num tabular-nums">${escapeHtml(s.quantity)}</td>
                    <td class="tabular-nums">${escapeHtml(s.deliveryDate)}</td>
                    <td>${statusBadge(s.status)}</td>
                    <td>
                      <div class="ws-row-actions">
                        <select class="ws-select-inline" data-shipment-select="${escapeHtml(s.id)}" aria-label="Update status for ${escapeHtml(s.id)}">
                          <option value="Dispatched" ${s.status === 'Dispatched' ? 'selected' : ''}>Dispatched</option>
                          <option value="In Transit" ${s.status === 'In Transit' ? 'selected' : ''}>In Transit</option>
                          <option value="Delivered" ${s.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
                        </select>
                        <button type="button" class="btn btn-sage btn-xs" data-confirm-shipment="${escapeHtml(s.id)}" ${s.confirmed ? 'disabled' : ''}>
                          ${s.confirmed ? 'Confirmed' : 'Confirm'}
                        </button>
                      </div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="glass-panel ws-section-card">
          <div class="ws-section-visual-strip">
            <img
              src="/src/assets/images/workspace/warehouse-storage.webp"
              alt="Modern agricultural grain warehouse storage facility"
              class="ws-section-visual-photo"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
            <div class="ws-section-visual-scrim" aria-hidden="true"></div>
            <div class="ws-section-visual-copy">
              <h3 class="ws-card-title">Warehouse Records</h3>
              <p class="ws-card-subtitle">Verified grain receipts and storage references</p>
            </div>
            <button type="button" class="btn btn-glass btn-sm ws-section-visual-btn" id="ws-add-whr-inline">+ Sample Receipt Entry</button>
          </div>
          <div class="ws-table-wrap">
            <table class="ws-table">
              <thead>
                <tr>
                  <th>Receipt Ref</th>
                  <th>Crop</th>
                  <th>Lot ID</th>
                  <th class="num">Received Qty</th>
                  <th class="num">Moisture</th>
                  <th>Recorded At</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${state.warehouseReceipts
                  .map(
                    (w) => `
                  <tr>
                    <td class="tabular-nums"><strong>${escapeHtml(w.receiptId)}</strong></td>
                    <td>${escapeHtml(w.crop)}</td>
                    <td class="tabular-nums">${escapeHtml(w.lotId)}</td>
                    <td class="num tabular-nums">${escapeHtml(w.quantity)}</td>
                    <td class="num tabular-nums">${escapeHtml(w.moisture)}</td>
                    <td class="tabular-nums">${escapeHtml(w.recordedAt)}</td>
                    <td>${statusBadge(w.status)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    }

    function renderFinancierOverview() {
      const acceptedUnpaid = state.invoices.filter((i) => i.buyerAccepted && i.status !== 'Paid').length;
      const requestsCount = state.financingRequests.length;
      const offersCount = state.financingRequests.filter((r) => r.indicativeOffer).length;
      const pendingReviews = state.financingRequests.filter((r) => r.reviewStatus === 'Pending').length;
      const dupCount = state.duplicateAlerts.length;

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Welcome back, ${escapeHtml(currentUser.name)}</p>
            <h2 class="ws-heading">Review accepted agricultural invoices and screen duplicate pledges</h2>
            <p class="ws-subtext">Demo simulation only · No real lending or fund disbursal is executed</p>
          </div>
          <div class="ws-quick-actions">
            <button type="button" class="btn btn-sage btn-sm" data-jump-tab="settlement">Inspect Net Settlement</button>
          </div>
        </div>

        <div class="ws-kpi-grid">
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Accepted Unpaid Invoices</span>
            <strong class="ws-kpi-value tabular-nums">${acceptedUnpaid}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Financing Requests</span>
            <strong class="ws-kpi-value tabular-nums">${requestsCount}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Indicative Offers</span>
            <strong class="ws-kpi-value tabular-nums">${offersCount}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Pending Reviews</span>
            <strong class="ws-kpi-value tabular-nums">${pendingReviews}</strong>
          </article>
        </div>

        <section class="glass-panel ws-section-card ws-warning-panel">
          <div class="ws-section-visual-strip ws-section-visual-strip--compact">
            <img
              src="/src/assets/images/workspace/farmer-finance-review.webp"
              alt="Agricultural financing specialist reviewing verified trade documents"
              class="ws-section-visual-photo"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
            <div class="ws-section-visual-scrim" aria-hidden="true"></div>
            <div class="ws-section-visual-copy">
              <h3 class="ws-card-title">Duplicate Invoice Shield (${dupCount} Alert${dupCount === 1 ? '' : 's'})</h3>
              <p class="ws-card-subtitle">Screen invoice identifiers or SHA-256 hashes against persistent records and ${escapeHtml(activeChainLabel())}</p>
            </div>
          </div>
          <div class="ws-card-header">
            <div class="ws-inline-check" style="width:100%">
              <input type="text" id="ws-dup-check-input" class="form-input ws-input-sm" placeholder="Invoice ID (e.g. INV-AGX-001) or 0x... hash" />
              <button type="button" class="btn btn-sage btn-sm" id="ws-dup-check-btn">Screen ID / Hash</button>
            </div>
          </div>
          <div id="ws-dup-check-result" class="ws-dup-banner">
            ${
              state.duplicateAlerts.length
                ? state.duplicateAlerts
                    .map(
                      (d) => `
              <div class="ws-alert-item ws-alert-item--warn">
                <div class="ws-alert-head">
                  <strong>Warning: Duplicate Identifier ${escapeHtml(d.invoiceId)}</strong>
                  ${statusBadge('Disputed')}
                </div>
                <p>${escapeHtml(d.reason)} Flagged exposure: ${formatCurrency(d.flaggedAmount)}.</p>
              </div>
            `
                    )
                    .join('')
                : '<p class="ws-empty-note">No active duplicate fingerprint alerts in current registry. Enter an invoice ID or SHA-256 hash above to screen.</p>'
            }
          </div>
        </section>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Invoice Financing Requests</h3>
              <p class="ws-card-subtitle">Evaluate buyer-accepted invoices and issue indicative demo offers</p>
            </div>
          </div>
          <div class="ws-table-wrap">
            <table class="ws-table">
              <thead>
                <tr>
                  <th>Farmer</th>
                  <th>Invoice ID</th>
                  <th>Buyer</th>
                  <th class="num">Amount</th>
                  <th>Buyer Acceptance</th>
                  <th>Due Date</th>
                  <th>Review Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${state.financingRequests
                  .filter((r) => matchesSearch([r.farmer, r.invoiceId, r.buyer, r.reviewStatus]))
                  .map(
                    (r) => `
                  <tr>
                    <td><strong>${escapeHtml(r.farmer)}</strong></td>
                    <td class="tabular-nums">
                      ${escapeHtml(r.invoiceId)}
                      ${r.duplicateWarning ? '<span class="ws-flag-inline">Duplicate Flag</span>' : ''}
                    </td>
                    <td>${escapeHtml(r.buyer)}</td>
                    <td class="num tabular-nums">${formatCurrency(r.amount)}</td>
                    <td>${statusBadge(r.buyerAcceptance)}</td>
                    <td class="tabular-nums">${escapeHtml(r.dueDate)}</td>
                    <td>
                      ${statusBadge(r.reviewStatus)}
                      ${r.indicativeOffer ? `<div class="ws-offer-note tabular-nums">${escapeHtml(r.indicativeOffer)}</div>` : ''}
                    </td>
                    <td>
                      <div class="ws-row-actions">
                        <button type="button" class="btn btn-glass btn-xs" data-fin-evidence="${escapeHtml(r.invoiceId)}">View Evidence</button>
                        <button type="button" class="btn btn-sage btn-xs" data-fin-offer="${escapeHtml(r.id)}">Indicative Offer</button>
                      </div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    }

    function renderWeatherInsuranceWorkspace() {
      const alertsCount = state.weatherAlerts.length;
      const monitoredLots = state.cropListings.length;
      const thresholdChecks = state.policyThresholds.length;
      const claimsUnderReview = state.insuranceClaims.filter((c) => c.status === 'Pending').length;
      const isInsurer = currentUser.role === 'insurer';

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Live Climate Intelligence · Open-Meteo</p>
            <h2 class="ws-heading">Weather &amp; Insurance Intelligence</h2>
            <p class="ws-subtext">Live local conditions paired with AgriSettleX's illustrative crop-risk and insurance workflows.</p>
          </div>
        </div>
        <section class="glass-panel ws-section-card ax-live-weather" id="ax-live-weather" aria-live="polite">
          <div class="ax-weather-layout">
            <img class="ax-weather-photo" src="/src/assets/images/workspace/storm-monitoring.webp" alt="Agricultural farmland under changing monsoon cloud cover" referrerpolicy="no-referrer" />
            <div class="ax-weather-main">
              <div class="ws-card-header">
                <div>
                  <h3 class="ws-card-title">Live Weather</h3>
                  <p class="ws-card-subtitle">Requesting your location to retrieve current conditions…</p>
                </div>
                <span class="status-badge status-badge--pending">Connecting</span>
              </div>
              <div class="ax-weather-loading">Connecting to Open-Meteo weather service</div>
            </div>
          </div>
        </section>

        <div class="ws-kpi-grid">
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Weather Risk Alerts</span>
            <strong class="ws-kpi-value tabular-nums">${alertsCount}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Monitored Crop Lots</span>
            <strong class="ws-kpi-value tabular-nums">${monitoredLots}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Policy Threshold Checks</span>
            <strong class="ws-kpi-value tabular-nums">${thresholdChecks}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Claims Under Review</span>
            <strong class="ws-kpi-value tabular-nums">${claimsUnderReview}</strong>
          </article>
        </div>

        <div class="ws-kpi-grid">
          ${state.weatherMetrics
            .map(
              (m) => `
            <article class="glass-subcard">
              <span class="ws-kpi-label">${escapeHtml(m.label)}</span>
              <strong class="ws-kpi-value tabular-nums">${escapeHtml(m.value)}</strong>
              <p class="ws-card-subtitle">${escapeHtml(m.note)}</p>
            </article>
          `
            )
            .join('')}
        </div>

        <div class="ws-two-col">
          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Configured Policy Thresholds</h3>
                <p class="ws-card-subtitle">Parametric climate triggers across insured crop lots</p>
              </div>
            </div>
            <div class="ws-alert-stack">
              ${state.policyThresholds
                .map(
                  (p) => `
                <div class="ws-alert-item">
                  <div class="ws-alert-head">
                    <strong>${escapeHtml(p.id)} · ${escapeHtml(p.title)}</strong>
                    ${statusBadge(p.status)}
                  </div>
                  <p>Trigger: ${escapeHtml(p.trigger)} · Covered Lots: ${escapeHtml(p.coveredLots)}</p>
                </div>
              `
                )
                .join('')}
            </div>
          </section>

          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Crop &amp; Liquidity Risk Notifications</h3>
                <p class="ws-card-subtitle">Sample route advisories and settlement delay coverage</p>
              </div>
            </div>
            <div class="ws-alert-stack">
              ${state.weatherAlerts
                .map(
                  (w) => `
                <div class="ws-alert-item">
                  <div class="ws-alert-head">
                    <strong>${escapeHtml(w.cropLot)}</strong>
                    ${statusBadge(w.severity)}
                  </div>
                  <p>${escapeHtml(w.message)}</p>
                </div>
              `
                )
                .join('')}
              ${(() => {
                const openDisputes = (state.disputes || []).filter((d) => String(d.status || '').toLowerCase() !== 'resolved');
                return openDisputes.length
                  ? `<div class="ws-alert-item">
                <div class="ws-alert-head">
                  <strong>Liquidity Risk Buffer</strong>
                  ${statusBadge('Pending')}
                </div>
                <p>${openDisputes.length} open dispute(s) (${escapeHtml(openDisputes[0].ref || openDisputes[0].id)}) paused pending resolution.</p>
              </div>`
                  : `<div class="ws-alert-item">
                <div class="ws-alert-head">
                  <strong>Liquidity Risk Buffer</strong>
                  ${statusBadge('Confirmed')}
                </div>
                <p>No active invoice disputes currently holding settlement release.</p>
              </div>`;
              })()}
            </div>
          </section>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Insurance Claim Status</h3>
              <p class="ws-card-subtitle">Sample claim assessments linked to weather threshold events</p>
            </div>
          </div>
          <div class="ws-table-wrap">
            <table class="ws-table">
              <thead>
                <tr>
                  <th>Claim ID</th>
                  <th>Crop Lot</th>
                  <th>Farmer</th>
                  <th>Event Reason</th>
                  <th class="num">Claim Amount</th>
                  <th>Status</th>
                  ${isInsurer ? '<th>Demo Review</th>' : ''}
                </tr>
              </thead>
              <tbody>
                ${state.insuranceClaims
                  .map(
                    (c) => `
                  <tr>
                    <td class="tabular-nums"><strong>${escapeHtml(c.id)}</strong></td>
                    <td class="tabular-nums">${escapeHtml(c.lotId)}</td>
                    <td>${escapeHtml(c.farmer)}</td>
                    <td>${escapeHtml(c.reason)}</td>
                    <td class="num tabular-nums">${formatCurrency(c.amount)}</td>
                    <td>${statusBadge(c.status)}</td>
                    ${
                      isInsurer
                        ? `<td>
                            <div class="ws-row-actions">
                              <button type="button" class="btn btn-sage btn-xs" data-claim-action="Approved" data-claim-id="${escapeHtml(c.id)}">Approve</button>
                              <button type="button" class="btn btn-glass btn-xs" data-claim-action="Rejected" data-claim-id="${escapeHtml(c.id)}">Reject</button>
                            </div>
                          </td>`
                        : ''
                    }
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    }

    function getSettlementFeedbackHtml() {
      const fb = state.settlementFeedback;
      if (!fb || !fb.message) return '';
      const toneClass = fb.tone === 'error' ? 'ws-stl-alert--error' : fb.tone === 'info' ? 'ws-stl-alert--info' : 'ws-stl-alert--success';
      return `
        <div class="ws-stl-alert ${toneClass}" role="${fb.tone === 'error' ? 'alert' : 'status'}" aria-live="polite">
          <span>${escapeHtml(fb.message)}</span>
          <button type="button" class="ws-copy-btn" data-dismiss-stl-feedback aria-label="Dismiss message">&times;</button>
        </div>
      `;
    }

    function getFallbackNettingSnapshot(currency = 'INR') {
      const activeCurrency = String(currency || 'INR').toUpperCase();
      const verified = [];
      let excludedUnverifiedCount = 0;
      let excludedSettledCount = 0;
      let excludedReservedCount = 0;
      let excludedDisputedCount = 0;
      (state.obligations || []).forEach((o) => {
        if (String(o.currency || 'INR').toUpperCase() !== activeCurrency) return;
        const st = String(o.status || 'pending').toLowerCase();
        if (o.isSettled || st === 'settled' || st === 'completed') { excludedSettledCount += 1; return; }
        if (st === 'disputed' || st === 'rejected' || st === 'cancelled') { excludedDisputedCount += 1; return; }
        if (o.reservedBatchId || st === 'reserved') { excludedReservedCount += 1; return; }
        if (!o.verified && !['verified', 'approved', 'confirmed', 'accepted'].includes(st)) { excludedUnverifiedCount += 1; return; }
        verified.push(o);
      });
      const local = computeNetting(verified);
      return {
        currency: activeCurrency,
        grossAmount: Number(local.grossTotal || 0).toFixed(2),
        netAmount: Number(local.netTotal || 0).toFixed(2),
        savingsAmount: Number(local.saved || 0).toFixed(2),
        savingsPercent: local.grossTotal > 0 ? Math.round((local.saved / local.grossTotal) * 10000) / 100 : 0,
        netTransferCount: local.netTransfers.length,
        cyclesCancelled: local.saved > 0 ? 1 : 0,
        includedCount: verified.length,
        excludedUnverifiedCount,
        excludedSettledCount,
        excludedReservedCount,
        excludedDisputedCount,
        participantNetPositions: local.participantRows.map((r) => ({
          participantId: r.participant,
          participantName: r.participant,
          participantRole: '',
          netAmount: Number(r.net || 0).toFixed(2),
        })),
        transfers: local.netTransfers.map((t) => ({
          from: t.from,
          fromName: t.from,
          to: t.to,
          toName: t.to,
          amount: Number(t.amount || 0).toFixed(2),
        })),
      };
    }

    function renderSmartSettlementWorkspace() {
      const currency = state.settlementCurrency || 'INR';
      const statusFilter = state.settlementStatusFilter || 'all';
      const isPrivileged = currentUser && ['admin', 'financier'].includes(currentUser.role);
      const calc = state.settlementCalculation && state.settlementCalculation.currency === currency
        ? state.settlementCalculation
        : getFallbackNettingSnapshot(currency);

      const grossVal = Number(calc.grossAmount || 0);
      const netVal = Number(calc.netAmount ?? calc.netTotal ?? 0);
      const savedVal = Number(calc.savingsAmount || Math.max(0, grossVal - netVal));
      const savedPct = Number(calc.savingsPercent || (grossVal > 0 ? (savedVal / grossVal) * 100 : 0));
      const positions = Array.isArray(calc.participantNetPositions) ? calc.participantNetPositions : [];
      const transfers = Array.isArray(calc.transfers) ? calc.transfers : [];
      const maxAbsPos = positions.reduce((m, p) => Math.max(m, Math.abs(Number(p.netAmount || 0))), 0) || 1;
      const pendingBatches = state.settlementBatches.filter((b) =>
        ['pending', 'proposed', 'awaiting approval'].includes(String(b.status || '').toLowerCase())
      ).length;

      const participants = Array.isArray(state.settlementParticipants) && state.settlementParticipants.length
        ? state.settlementParticipants
        : [];
      const participantOptionsHtml = participants.length
        ? participants
            .map(
              (u) =>
                `<option value="${escapeHtml(u.user_id)}">${escapeHtml(u.name)} (${escapeHtml(formatStatusLabel(u.role))})</option>`
            )
            .join('')
        : '<option value="">Loading participants...</option>';

      const filteredObligations = (state.obligations || []).filter((o) => {
        if (currency !== 'ALL' && String(o.currency || 'INR').toUpperCase() !== currency) return false;
        if (statusFilter === 'all') return true;
        return String(o.status || 'pending').toLowerCase() === statusFilter;
      });

      const excludedTotal =
        Number(calc.excludedUnverifiedCount || 0) +
        Number(calc.excludedReservedCount || 0) +
        Number(calc.excludedSettledCount || 0) +
        Number(calc.excludedDisputedCount || 0);

      const canCreateBatch = isPrivileged && Number(calc.includedCount || 0) > 0;
      const defaultDue = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Verified Circular Netting &amp; Approval Workflow</p>
            <h2 class="ws-heading">Smart Settlement &amp; Circular Netting Engine</h2>
            <p class="ws-subtext">Multilateral netting across verified, unsettled, unreserved obligations · Prototype calculation only — no real bank transfers occur</p>
          </div>
          <div class="ws-stl-header-actions">
            <label class="ws-stl-currency-pill" for="ws-stl-currency-select">
              <span>Currency</span>
              <select id="ws-stl-currency-select" class="form-input form-select ws-input-sm">
                <option value="INR" ${currency === 'INR' ? 'selected' : ''}>INR (₹)</option>
                <option value="USD" ${currency === 'USD' ? 'selected' : ''}>USD ($)</option>
              </select>
            </label>
            <button type="button" class="btn btn-glass btn-sm" id="ws-stl-recalc-btn">
              ${state.settlementLoading ? 'Calculating...' : 'Recalculate Netting'}
            </button>
            ${
              isPrivileged
                ? `<button type="button" class="btn btn-sage btn-sm" id="ws-stl-create-batch-btn" ${canCreateBatch ? '' : 'disabled'}>
                    Create Settlement Batch
                  </button>`
                : ''
            }
          </div>
        </div>

        ${getSettlementFeedbackHtml()}

        <div class="ws-kpi-grid">
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Gross Verified Obligations</span>
            <strong class="ws-kpi-value tabular-nums">${formatInr(grossVal, currency)}</strong>
            <span class="ws-kpi-meta">${Number(calc.includedCount || 0)} eligible obligation${Number(calc.includedCount || 0) === 1 ? '' : 's'} included</span>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Proposed Net Settlement</span>
            <strong class="ws-kpi-value tabular-nums">${formatInr(netVal, currency)}</strong>
            <span class="ws-kpi-meta">${transfers.length} net transfer${transfers.length === 1 ? '' : 's'} proposed</span>
          </article>
          <article class="glass-card ws-kpi-card ws-kpi-card--gold">
            <span class="ws-kpi-label">Circular Liquidity Saved</span>
            <strong class="ws-kpi-value tabular-nums">${formatInr(savedVal, currency)}</strong>
            <span class="ws-kpi-meta">${savedPct.toFixed(1)}% offset · ${Number(calc.cyclesCancelled || 0)} cycle${Number(calc.cyclesCancelled || 0) === 1 ? '' : 's'} cancelled</span>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Excluded &amp; Open Batches</span>
            <strong class="ws-kpi-value tabular-nums">${excludedTotal} / ${pendingBatches}</strong>
            <span class="ws-kpi-meta">${Number(calc.excludedUnverifiedCount || 0)} pending · ${Number(calc.excludedReservedCount || 0)} reserved · ${Number(calc.excludedSettledCount || 0)} settled</span>
          </article>
        </div>

        <div class="ws-stl-grid">
          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Add Financial Obligation</h3>
                <p class="ws-card-subtitle">Saved directly to the backend database with participant, amount, and duplicate validation</p>
              </div>
            </div>

            <form class="ws-stl-form" id="ws-add-obligation-form" novalidate>
              <div class="ws-stl-form-row">
                <div class="form-field">
                  <label for="obl-debtor" class="form-label">Debtor (Owes Payment)</label>
                  <select id="obl-debtor" name="debtorId" class="form-input form-select ws-input-sm" required>
                    <option value="">Select debtor participant...</option>
                    ${participantOptionsHtml}
                  </select>
                  <p class="field-error" id="obl-err-debtor" role="alert" hidden></p>
                </div>

                <div class="form-field">
                  <label for="obl-creditor" class="form-label">Creditor (Receives Payment)</label>
                  <select id="obl-creditor" name="creditorId" class="form-input form-select ws-input-sm" required>
                    <option value="">Select creditor participant...</option>
                    ${participantOptionsHtml}
                  </select>
                  <p class="field-error" id="obl-err-creditor" role="alert" hidden></p>
                </div>
              </div>

              <div class="ws-stl-form-row">
                <div class="form-field">
                  <label for="obl-type" class="form-label">Obligation Type</label>
                  <select id="obl-type" name="obligationType" class="form-input form-select ws-input-sm" required>
                    ${Object.entries(OBLIGATION_TYPE_LABELS)
                      .map(([val, label]) => `<option value="${escapeHtml(val)}">${escapeHtml(label)}</option>`)
                      .join('')}
                  </select>
                </div>

                <div class="form-field">
                  <label for="obl-currency" class="form-label">Currency</label>
                  <select id="obl-currency" name="currency" class="form-input form-select ws-input-sm" required>
                    <option value="INR" ${currency === 'INR' ? 'selected' : ''}>INR — Indian Rupee (₹)</option>
                    <option value="USD" ${currency === 'USD' ? 'selected' : ''}>USD — US Dollar ($)</option>
                  </select>
                </div>
              </div>

              <div class="ws-stl-form-row">
                <div class="form-field">
                  <div class="ws-stl-label-row">
                    <label for="obl-amount" class="form-label">Amount</label>
                    <span class="ws-stl-inr-preview tabular-nums" id="obl-amount-preview">${formatInr(0, currency)}</span>
                  </div>
                  <input
                    type="number"
                    id="obl-amount"
                    name="amount"
                    class="form-input ws-input-sm tabular-nums"
                    placeholder="e.g. 25000.00"
                    min="0.01"
                    max="1000000000"
                    step="0.01"
                    required
                  />
                  <p class="field-error" id="obl-err-amount" role="alert" hidden></p>
                </div>

                <div class="form-field">
                  <label for="obl-due-date" class="form-label">Due Date</label>
                  <input
                    type="date"
                    id="obl-due-date"
                    name="dueDate"
                    class="form-input ws-input-sm tabular-nums"
                    value="${escapeHtml(defaultDue)}"
                  />
                  <p class="field-error" id="obl-err-due" role="alert" hidden></p>
                </div>
              </div>

              <div class="ws-stl-form-row">
                <div class="form-field">
                  <label for="obl-ref" class="form-label">Reference Code (Optional)</label>
                  <input
                    type="text"
                    id="obl-ref"
                    name="referenceCode"
                    class="form-input ws-input-sm"
                    placeholder="e.g. INV-2026-042"
                    maxlength="80"
                  />
                </div>
                <div class="form-field">
                  <label for="obl-notes" class="form-label">Notes (Optional)</label>
                  <input
                    type="text"
                    id="obl-notes"
                    name="notes"
                    class="form-input ws-input-sm"
                    placeholder="Lot, freight leg, or trade memo"
                    maxlength="300"
                  />
                </div>
              </div>

              ${
                isPrivileged
                  ? `
                <label class="ws-inline-check ws-stl-verify-toggle">
                  <input type="checkbox" id="obl-auto-verify" checked />
                  <span>Verify immediately for circular netting (Admin / Financier privilege)</span>
                </label>
              `
                  : `<p class="ws-stl-hint">New obligations are submitted as <strong>Pending</strong> until verified by an Admin or Financier before entering netting.</p>`
              }

              <div class="ws-stl-form-actions">
                <button type="submit" class="btn btn-sage btn-sm" id="obl-submit-btn">
                  Save Financial Obligation
                </button>
                <span class="ws-stl-hint-inline">No real funds move when recording an obligation.</span>
              </div>
            </form>
          </section>

          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Net Position &amp; Circular Offset</h3>
                <p class="ws-card-subtitle">Computed from verified, unsettled, and unreserved ${escapeHtml(currency)} obligations</p>
              </div>
            </div>

            <div class="ws-netting-summary">
              <div class="ws-netting-stat">
                <span>Gross Verified</span>
                <strong class="tabular-nums">${formatInr(grossVal, currency)}</strong>
              </div>
              <div class="ws-netting-stat">
                <span>Net Settlement</span>
                <strong class="tabular-nums">${formatInr(netVal, currency)}</strong>
              </div>
              <div class="ws-netting-stat ws-netting-stat--accent">
                <span>Offset Saved (${savedPct.toFixed(1)}%)</span>
                <strong class="tabular-nums">${formatInr(savedVal, currency)}</strong>
              </div>
            </div>

            <h4 class="ws-mini-heading">Participant Net Positions (Receivable vs Payable)</h4>
            <div class="ws-stl-bars">
              ${
                positions.length
                  ? positions
                      .slice()
                      .sort((a, b) => Number(b.netAmount || 0) - Number(a.netAmount || 0))
                      .map((row) => {
                        const net = Number(row.netAmount || 0);
                        const isCreditor = net > 0;
                        const isZero = Math.abs(net) < 0.01;
                        const widthPct = Math.max(4, Math.round((Math.abs(net) / maxAbsPos) * 100));
                        return `
                          <div class="ws-stl-bar-row">
                            <div class="ws-stl-bar-meta">
                              <span class="ws-stl-bar-name">
                                <strong>${escapeHtml(row.participantName || row.participantId)}</strong>
                                ${row.participantRole ? `<small>${escapeHtml(formatStatusLabel(row.participantRole))}</small>` : ''}
                              </span>
                              <strong class="tabular-nums ${isZero ? 'text-muted' : isCreditor ? 'text-sage' : 'text-amber'}">
                                ${isZero ? 'Balanced ' : isCreditor ? 'Receives +' : 'Pays −'}${formatInr(Math.abs(net), currency)}
                              </strong>
                            </div>
                            <div class="ws-stl-bar-track" aria-hidden="true">
                              <div class="ws-stl-bar-half ws-stl-bar-half--left">
                                ${!isCreditor && !isZero ? `<span class="ws-stl-bar-fill ws-stl-bar-fill--pay" style="width:${widthPct}%"></span>` : ''}
                              </div>
                              <span class="ws-stl-bar-axis"></span>
                              <div class="ws-stl-bar-half ws-stl-bar-half--right">
                                ${isCreditor && !isZero ? `<span class="ws-stl-bar-fill ws-stl-bar-fill--receive" style="width:${widthPct}%"></span>` : ''}
                              </div>
                            </div>
                          </div>
                        `;
                      })
                      .join('')
                  : '<div class="ws-empty-state"><p>No verified, unreserved obligations yet. Verify pending obligations or add a new one to compute net positions.</p></div>'
              }
            </div>

            <h4 class="ws-mini-heading">Proposed Net Settlement Transfers (${transfers.length})</h4>
            <div class="ws-net-transfers">
              ${
                transfers.length
                  ? transfers
                      .map(
                        (t) => `
                          <div class="ws-transfer-chip">
                            <span><strong>${escapeHtml(t.fromName || t.from)}</strong> &rarr; <strong>${escapeHtml(t.toName || t.to)}</strong></span>
                            <strong class="tabular-nums">${formatInr(Number(t.amount || 0), currency)}</strong>
                          </div>
                        `
                      )
                      .join('')
                  : '<div class="ws-empty-state"><p>No net transfers required right now.</p></div>'
              }
            </div>
          </section>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header ws-stl-table-header">
            <div>
              <h3 class="ws-card-title">Financial Obligations Ledger</h3>
              <p class="ws-card-subtitle">Only <strong>Verified</strong>, unsettled, and unreserved obligations are included in netting calculations</p>
            </div>
            <div class="ws-stl-filter-row">
              <label for="ws-obl-status-filter" class="sr-only">Filter obligations by status</label>
              <select id="ws-obl-status-filter" class="form-input form-select ws-input-sm">
                <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
                <option value="pending" ${statusFilter === 'pending' ? 'selected' : ''}>Pending</option>
                <option value="verified" ${statusFilter === 'verified' ? 'selected' : ''}>Verified</option>
                <option value="reserved" ${statusFilter === 'reserved' ? 'selected' : ''}>Reserved</option>
                <option value="settled" ${statusFilter === 'settled' ? 'selected' : ''}>Settled</option>
              </select>
            </div>
          </div>
          <div class="ws-table-wrap">
            <table class="ws-table">
              <thead>
                <tr>
                  <th>ID / Ref</th>
                  <th>Debtor &rarr; Creditor</th>
                  <th>Type</th>
                  <th>Due Date</th>
                  <th class="num">Amount</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${
                  filteredObligations.length
                    ? filteredObligations
                        .map((o) => {
                          const st = String(o.status || 'pending').toLowerCase();
                          const canVerify = isPrivileged && !o.verified && !o.isSettled && !o.reservedBatchId && st === 'pending';
                          return `
                            <tr>
                              <td class="tabular-nums">
                                <strong>${escapeHtml(o.id)}</strong>
                                <div class="ws-cell-sub">${escapeHtml(o.ref || '—')}</div>
                              </td>
                              <td>
                                <strong>${escapeHtml(o.from)}</strong>
                                <span class="ws-stl-arrow">&rarr;</span>
                                ${escapeHtml(o.to)}
                              </td>
                              <td><span class="ws-stl-type-tag">${escapeHtml(formatObligationTypeLabel(o.type))}</span></td>
                              <td class="tabular-nums">${escapeHtml(o.dueDate || '—')}</td>
                              <td class="num tabular-nums"><strong>${formatInr(o.amount, o.currency || 'INR')}</strong></td>
                              <td>
                                ${statusBadge(o.status)}
                                ${o.reservedBatchId ? `<div class="ws-cell-sub tabular-nums">Batch SET-${escapeHtml(o.reservedBatchId)}</div>` : ''}
                              </td>
                              <td>
                                ${
                                  canVerify
                                    ? `<button type="button" class="btn btn-sage btn-xs" data-verify-obligation="${escapeHtml(o.dbId || o.id)}">Verify</button>`
                                    : o.reservedBatchId
                                      ? `<span class="ws-cell-sub">Locked in batch</span>`
                                      : o.isSettled
                                        ? `<span class="ws-cell-sub">Closed</span>`
                                        : o.verified
                                          ? `<span class="ws-cell-sub text-sage">Eligible</span>`
                                          : `<span class="ws-cell-sub">Awaiting review</span>`
                                }
                              </td>
                            </tr>
                          `;
                        })
                        .join('')
                    : `<tr><td colspan="7"><div class="ws-empty-state"><p>No ${escapeHtml(currency)} obligations match the selected filter.</p></div></td></tr>`
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Settlement Batches (Prototype Workflow)</h3>
              <p class="ws-card-subtitle">Creating a batch locks included verified obligations so they cannot be double-counted. Approvals &amp; completions record blockchain attestations only; no real funds or tokens are transferred.</p>
            </div>
          </div>
          <div class="ws-table-wrap">
            <table class="ws-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Participants</th>
                  <th class="num">Gross</th>
                  <th class="num">Proposed Net</th>
                  <th class="num">Saved</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  state.settlementBatches.length
                    ? state.settlementBatches
                        .map((b) => {
                          const st = String(b.status || 'Pending').toLowerCase();
                          const isApproved = st === 'approved';
                          const isCompleted = st === 'completed';
                          const isRejected = st === 'rejected';
                          const isPrivileged = currentUser && ['admin', 'financier'].includes(currentUser.role);
                          const canApprove = currentUser && currentUser.role !== 'admin' && b.isParticipant && !b.currentUserApproved && !isApproved && !isCompleted && !isRejected;
                          const canComplete = isPrivileged && isApproved && Number(b.requiredApprovals || 0) > 0 && Number(b.approvedCount || 0) >= Number(b.requiredApprovals || 0) && !isCompleted;
                          const bCurr = b.currency || 'INR';
                          const saved = Math.max(0, Number(b.savingsAmount ?? (Number(b.grossAmount || 0) - Number(b.netAmount || 0))));
                          return `
                            <tr>
                              <td class="tabular-nums"><strong>${escapeHtml(b.id)}</strong></td>
                              <td>${escapeHtml(b.participants)}</td>
                              <td class="num tabular-nums">${formatInr(b.grossAmount, bCurr)}</td>
                              <td class="num tabular-nums"><strong>${formatInr(b.netAmount, bCurr)}</strong></td>
                              <td class="num tabular-nums text-sage">${formatInr(saved, bCurr)}</td>
                              <td>
                                ${statusBadge(b.status)}
                                <span class="ws-cell-sub">Approvals: ${Number(b.approvedCount || 0)}/${Number(b.requiredApprovals || 0)}</span>
                                ${b.currentUserApproved ? '<span class="ws-cell-sub text-sage">Your approval recorded</span>' : ''}
                              </td>
                              <td>
                                <div class="ws-row-actions">
                                  <button type="button" class="btn btn-glass btn-xs" data-review-batch="${escapeHtml(b.id)}">Review Settlement</button>
                                  ${canApprove ? `<button type="button" class="btn btn-sage btn-xs" data-approve-batch="${escapeHtml(b.id)}">Approve Record</button>` : ''}
                                  ${canComplete ? `<button type="button" class="btn btn-glass btn-xs" data-complete-batch="${escapeHtml(b.id)}">Complete Milestone</button>` : ''}
                                  ${isCompleted ? '<span class="ws-cell-sub">Completed</span>' : ''}
                                  ${isRejected ? '<span class="ws-cell-sub">Rejected</span>' : ''}
                                </div>
                              </td>
                            </tr>
                          `;
                        })
                        .join('')
                    : `<tr><td colspan="7"><div class="ws-empty-state"><p>No settlement batches created yet.</p></div></td></tr>`
                }
              </tbody>
            </table>
          </div>
        </section>
      `;
    }

    function renderAdminOverview() {
      const participantsCount = state.adminParticipants.length;
      const tradeRecords = state.transactions.length;
      const invoiceRecords = state.invoices.length;
      const pendingDisputes = state.disputeVault.filter((d) => d.status === 'Disputed').length;

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Network Operations · Isolated Console</p>
            <h2 class="ws-heading">Administrator Workspace</h2>
            <p class="ws-subtext">Monitor onboarded participants, Cloud SQL trade records, open disputes, and ${escapeHtml(shortChainLabel())} activity</p>
          </div>
        </div>

        <div class="ws-kpi-grid">
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Registered Participants</span>
            <strong class="ws-kpi-value tabular-nums">${participantsCount}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Total Trade Records</span>
            <strong class="ws-kpi-value tabular-nums">${tradeRecords}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Invoice Records</span>
            <strong class="ws-kpi-value tabular-nums">${invoiceRecords}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Pending Disputes</span>
            <strong class="ws-kpi-value tabular-nums">${pendingDisputes}</strong>
          </article>
        </div>

        <div class="ws-two-col">
          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Participant Management</h3>
                <p class="ws-card-subtitle">Approve or review onboarded stakeholder accounts</p>
              </div>
            </div>
            <div class="ws-table-wrap">
              <table class="ws-table">
                <thead>
                  <tr>
                    <th>Participant</th>
                    <th>Role</th>
                    <th>Organization</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.adminParticipants
                    .map(
                      (p) => `
                    <tr>
                      <td><strong>${escapeHtml(p.name)}</strong></td>
                      <td>${escapeHtml(p.role)}</td>
                      <td>${escapeHtml(p.org)}</td>
                      <td>${statusBadge(p.status)}</td>
                      <td>
                        <button type="button" class="btn btn-glass btn-xs" data-toggle-participant="${escapeHtml(p.id)}">
                          ${p.status === 'Approved' ? 'Mark Pending' : 'Approve'}
                        </button>
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>

          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Network Activity Analytics (Sample)</h3>
                <p class="ws-card-subtitle">Weekly verified trade &amp; invoice volume</p>
              </div>
            </div>
            <div class="ws-chart-bars" aria-label="Sample weekly trade volume bar chart">
              ${[
                { label: 'Mon', val: 48 },
                { label: 'Tue', val: 66 },
                { label: 'Wed', val: 58 },
                { label: 'Thu', val: 82 },
                { label: 'Fri', val: 94 },
                { label: 'Sat', val: 72 },
              ]
                .map(
                  (bar) => `
                <div class="ws-bar-col">
                  <div class="ws-bar-track">
                    <div class="ws-bar-fill" style="height: ${bar.val}%"></div>
                  </div>
                  <span class="ws-bar-label">${bar.label}</span>
                </div>
              `
                )
                .join('')}
            </div>
            ${
              state.duplicateAlerts.length
                ? `<div class="ws-alert-item ws-alert-item--warn">
                    <div class="ws-alert-head">
                      <strong>Duplicate Record Alert</strong>
                      ${statusBadge('Disputed')}
                    </div>
                    <p>${escapeHtml(state.duplicateAlerts[0].invoiceId)} flagged: ${escapeHtml(state.duplicateAlerts[0].reason)}</p>
                  </div>`
                : state.disputeVault.some((d) => String(d.status).toLowerCase() !== 'resolved')
                  ? `<div class="ws-alert-item ws-alert-item--warn">
                      <div class="ws-alert-head">
                        <strong>Active Dispute Watch</strong>
                        ${statusBadge('Open')}
                      </div>
                      <p>${escapeHtml(state.disputeVault.find((d) => String(d.status).toLowerCase() !== 'resolved')?.summary || 'Open dispute requires admin review.')}</p>
                    </div>`
                  : `<div class="ws-alert-item">
                      <div class="ws-alert-head">
                        <strong>Registry Integrity Nominal</strong>
                        ${statusBadge('Verified')}
                      </div>
                      <p>No duplicate invoice fingerprints or unresolved disputes in current registry.</p>
                    </div>`
            }
          </section>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Live Blockchain Audit Feed (${escapeHtml(shortChainLabel())})</h3>
              <p class="ws-card-subtitle">
                ${
                  state.blockchainStatus
                    ? escapeHtml(state.blockchainStatus.statusMessage || activeChainLabel())
                    : `Sign in with a demo backend role to inspect ${escapeHtml(activeChainLabel())} contract status, transaction hashes, and Cloud SQL audit records`
                }
              </p>
            </div>
            <button type="button" class="btn btn-sage btn-sm" data-jump-tab="blockchain">Open Blockchain Ledger</button>
          </div>
          ${
            !state.blockchainEvents.length
              ? '<p class="ws-empty-note">No blockchain anchors or workflow events have been recorded yet in this session.</p>'
              : `<div class="ws-table-wrap">
                  <table class="ws-table">
                    <thead>
                      <tr>
                        <th>Event</th>
                        <th>Entity</th>
                        <th>Actor</th>
                        <th>Tx Hash</th>
                        <th>Block</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${state.blockchainEvents
                        .slice(0, 8)
                        .map(
                          (ev) => `
                        <tr>
                          <td><strong>${escapeHtml(ev.event_type)}</strong></td>
                          <td class="tabular-nums">${escapeHtml(ev.entity_type)} · ${escapeHtml(ev.entity_id)}</td>
                          <td>${escapeHtml(ev.actor_name || 'Operator')}</td>
                          <td>
                            <div class="ws-hash-cell">
                              <span class="ws-mono-chip">${escapeHtml(shortHash(ev.transaction_hash))}</span>
                              ${explorerTxLink(ev.transaction_hash, state.blockchainStatus?.explorer, ev.chain_id)}
                            </div>
                          </td>
                          <td class="tabular-nums">${ev.block_number ?? '—'}</td>
                          <td>${statusBadge(formatStatusLabel(ev.status))}</td>
                        </tr>
                      `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
          }
        </section>
      `;
    }

    function renderBlockchainView() {
      const api = window.AgriSettleXAPI;
      const hasToken = Boolean(api && api.getToken());
      const bs = state.blockchainStatus;
      const localMode = isLocalChainMode();
      const metrics = bs?.metrics || {
        totalAnchoredDocuments: state.blockchainEvents.filter((e) => e.record_type === 'anchor' && String(e.status).toLowerCase() === 'confirmed').length,
        confirmedCount: state.blockchainEvents.filter((e) => String(e.status).toLowerCase() === 'confirmed').length,
        pendingCount: state.blockchainEvents.filter((e) => String(e.status).toLowerCase() === 'pending').length,
        failedCount: state.blockchainEvents.filter((e) => String(e.status).toLowerCase() === 'failed').length,
        unanchoredDocumentsCount: state.invoices.filter((i) => !i.txHash).length,
      };
      const explorerBase = localMode ? null : bs?.explorer || null;
      const filteredEvents = state.blockchainEvents.filter((ev) => {
        const st = String(ev.status || '').toLowerCase();
        const filterOk = blockchainFilter === 'All' || st === blockchainFilter.toLowerCase();
        return (
          filterOk &&
          matchesSearch([ev.event_type, ev.entity_type, ev.entity_id, ev.actor_name, ev.fingerprint, ev.transaction_hash, ev.status])
        );
      });

      const bannerTone = bs && bs.rpcConnected && bs.contractDeployed && bs.operatorAuthorized ? 'ws-chain-banner--ok' : 'ws-chain-banner--warn';
      const bannerTitle = !hasToken
        ? `Sign in to view ${shortChainLabel()} status`
        : bs?.rpcConnected && bs?.contractDeployed && bs?.operatorAuthorized
          ? localMode
            ? 'LOCAL BLOCKCHAIN DEMO · Hardhat EVM Active & Operator Authorized'
            : 'Polygon Amoy Registry Connected & Authorized'
          : `${shortChainLabel()} Configuration / RPC Attention Required`;

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">${escapeHtml(activeChainLabel())}</p>
            <h2 class="ws-heading">Blockchain Anchoring, Verification &amp; Audit Trail</h2>
            <p class="ws-subtext">
              ${
                localMode
                  ? 'Application records persist in Cloud SQL (PostgreSQL) · Simulated smart contract runs on local Hardhat EVM (no Polygon or mainnet transactions)'
                  : 'SHA-256 fingerprints and workflow attestations verified on AgriSettleXRegistry · Original files stay private'
              }
            </p>
          </div>
          <div class="ws-quick-actions">
            ${localMode ? statusBadge('LOCAL BLOCKCHAIN DEMO') : ''}
            <button type="button" class="btn btn-glass btn-sm" id="ws-refresh-blockchain">Refresh Network Status</button>
            <button type="button" class="btn btn-sage btn-sm" id="ws-open-record-event" ${hasToken ? '' : 'disabled'}>+ Record Workflow Event</button>
          </div>
        </div>

        <div class="ws-chain-banner ${bannerTone}">
          <div class="ws-alert-head">
            <strong>${escapeHtml(bannerTitle)}</strong>
            <div class="ws-row-actions">
              ${localMode ? statusBadge('LOCAL BLOCKCHAIN DEMO') : ''}
              ${statusBadge(bs?.rpcConnected ? (bs?.contractDeployed ? 'Connected' : 'Contract Missing') : hasToken ? 'Not Connected' : 'Sign In Required')}
            </div>
          </div>
          <p class="ws-card-subtitle">
            ${escapeHtml(
              !hasToken
                ? 'Sign in with a stakeholder button on the login modal to authenticate with JWT, inspect live local Hardhat contract status, anchor documents, and verify hashes.'
                : bs?.connectionError || bs?.statusMessage || 'Checking local Hardhat EVM and smart contract state...'
            )}
          </p>
          ${
            bs?.persistenceSummary
              ? `<p class="ws-card-subtitle"><strong>Data Separation:</strong> ${escapeHtml(bs.persistenceSummary)}</p>`
              : ''
          }
          ${
            bs
              ? `<div class="ws-hash-cell">
                  <span class="ws-mono-chip">Network: ${escapeHtml(bs.network || (localMode ? 'Hardhat Local EVM' : 'Polygon Amoy'))} (${escapeHtml(bs.chainId || (localMode ? 31337 : 80002))})</span>
                  <span class="ws-mono-chip">Latest Block: ${bs.latestBlock ?? 'Unavailable'}</span>
                  <span class="ws-mono-chip">On-Chain Records: ${bs.onChainRecordCount ?? 'Unavailable'}</span>
                  ${
                    bs.contractAddress
                      ? `<span class="ws-mono-chip">Local Contract: ${escapeHtml(bs.contractAddress)}</span>${copyBtnHtml(bs.contractAddress)}${explorerAddressLink(bs.contractAddress, explorerBase)}`
                      : '<span class="ws-mono-chip">Contract: Not Configured</span>'
                  }
                  ${
                    bs.operatorAddress
                      ? `<span class="ws-mono-chip">Dummy Operator: ${escapeHtml(shortHash(bs.operatorAddress, 8, 6))} (${bs.operatorAuthorized ? 'Authorized' : 'Unauthorized'})</span>`
                      : '<span class="ws-mono-chip">Operator Wallet: Not Configured</span>'
                  }
                  ${
                    bs.deployTxHash
                      ? `<span class="ws-mono-chip">Deploy Tx: ${escapeHtml(shortHash(bs.deployTxHash, 8, 6))}</span>${explorerTxLink(bs.deployTxHash, explorerBase, bs.chainId)}`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>

        <div class="ws-kpi-grid ws-kpi-grid--5">
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Anchored Documents</span>
            <strong class="ws-kpi-value tabular-nums">${metrics.totalAnchoredDocuments ?? 0}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Confirmed On-Chain</span>
            <strong class="ws-kpi-value tabular-nums">${metrics.confirmedCount ?? 0}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Pending Transactions</span>
            <strong class="ws-kpi-value tabular-nums">${metrics.pendingCount ?? 0}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Failed Transactions</span>
            <strong class="ws-kpi-value tabular-nums">${metrics.failedCount ?? 0}</strong>
          </article>
          <article class="glass-card ws-kpi-card">
            <span class="ws-kpi-label">Invoices Not Anchored</span>
            <strong class="ws-kpi-value tabular-nums">${metrics.unanchoredDocumentsCount ?? 0}</strong>
          </article>
        </div>

        <div class="ws-two-col">
          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Document On-Chain Verification</h3>
                <p class="ws-card-subtitle">Recalculate a file's SHA-256 fingerprint locally and verify directly against AgriSettleXRegistry</p>
              </div>
            </div>
            <form class="ws-verify-form" id="ws-verify-doc-form">
              <div class="form-field">
                <label class="form-label" for="ws-verify-file">Select Document File (stays local in browser)</label>
                <input type="file" id="ws-verify-file" class="form-input ws-file-input" />
              </div>
              <div class="form-field">
                <label class="form-label" for="ws-verify-hash">SHA-256 Fingerprint (0x + 64 hex characters)</label>
                <input type="text" id="ws-verify-hash" class="form-input mono" placeholder="0x..." value="${escapeHtml(verifyDocResult?.hash || '')}" required />
              </div>
              <div>
                <button type="submit" class="btn btn-sage btn-sm" ${hasToken ? '' : 'disabled'}>Verify Document On-Chain</button>
              </div>
            </form>
            ${
              verifyDocResult
                ? `<div class="ws-verify-result">
                    <div class="ws-chain-banner ${verifyDocResult.error ? 'ws-chain-banner--warn' : verifyDocResult.verifiedOnChain ? 'ws-chain-banner--ok' : 'ws-chain-banner--warn'}">
                      <div class="ws-alert-head">
                        <strong>${escapeHtml(verifyDocResult.headline)}</strong>
                        ${statusBadge(verifyDocResult.badge)}
                      </div>
                      <p class="ws-card-subtitle">${escapeHtml(verifyDocResult.message)}</p>
                      ${
                        verifyDocResult.anchor || verifyDocResult.layers
                          ? `<div class="ws-hash-cell">
                              ${verifyDocResult.layers?.dbLabel ? `<span class="ws-mono-chip">Cloud SQL: ${escapeHtml(verifyDocResult.layers.dbLabel)}</span>` : ''}
                              ${verifyDocResult.layers?.evmLabel ? `<span class="ws-mono-chip">Local EVM: ${escapeHtml(verifyDocResult.layers.evmLabel)}</span>` : ''}
                              ${verifyDocResult.layers?.receiptLabel ? `<span class="ws-mono-chip">Historical Receipt: ${escapeHtml(verifyDocResult.layers.receiptLabel)}</span>` : ''}
                              ${verifyDocResult.anchor ? `<span class="ws-mono-chip">Entity: ${escapeHtml(verifyDocResult.anchor.entity_type)} · ${escapeHtml(verifyDocResult.anchor.entity_id)}</span>` : ''}
                              ${verifyDocResult.anchor ? `<span class="ws-mono-chip">Block: ${verifyDocResult.anchor.block_number ?? '—'}</span>` : ''}
                              ${verifyDocResult.anchor ? explorerTxLink(verifyDocResult.anchor.transaction_hash, explorerBase, verifyDocResult.anchor.chain_id) : ''}
                            </div>`
                          : ''
                      }
                    </div>
                  </div>`
                : ''
            }
          </section>

          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div>
                <h3 class="ws-card-title">Workflow Event Verification</h3>
                <p class="ws-card-subtitle">Query a canonical workflow event hash recorded on ${escapeHtml(shortChainLabel())}</p>
              </div>
            </div>
            <form class="ws-verify-form" id="ws-verify-event-form">
              <div class="form-field">
                <label class="form-label" for="ws-verify-event-hash">Event Fingerprint (0x + 64 hex characters)</label>
                <input type="text" id="ws-verify-event-hash" class="form-input mono" placeholder="0x..." value="${escapeHtml(verifyEventResult?.hash || '')}" required />
              </div>
              <div>
                <button type="submit" class="btn btn-glass btn-sm" ${hasToken ? '' : 'disabled'}>Verify Event On-Chain</button>
              </div>
            </form>
            ${
              verifyEventResult
                ? `<div class="ws-verify-result">
                    <div class="ws-chain-banner ${verifyEventResult.error ? 'ws-chain-banner--warn' : verifyEventResult.verifiedOnChain ? 'ws-chain-banner--ok' : 'ws-chain-banner--warn'}">
                      <div class="ws-alert-head">
                        <strong>${escapeHtml(verifyEventResult.headline)}</strong>
                        ${statusBadge(verifyEventResult.badge)}
                      </div>
                      <p class="ws-card-subtitle">${escapeHtml(verifyEventResult.message)}</p>
                      ${
                        verifyEventResult.event || verifyEventResult.layers
                          ? `<div class="ws-hash-cell">
                              ${verifyEventResult.layers?.dbLabel ? `<span class="ws-mono-chip">Cloud SQL: ${escapeHtml(verifyEventResult.layers.dbLabel)}</span>` : ''}
                              ${verifyEventResult.layers?.evmLabel ? `<span class="ws-mono-chip">Local EVM: ${escapeHtml(verifyEventResult.layers.evmLabel)}</span>` : ''}
                              ${verifyEventResult.layers?.receiptLabel ? `<span class="ws-mono-chip">Historical Receipt: ${escapeHtml(verifyEventResult.layers.receiptLabel)}</span>` : ''}
                              ${verifyEventResult.event ? `<span class="ws-mono-chip">${escapeHtml(verifyEventResult.event.event_type)} · ${escapeHtml(verifyEventResult.event.entity_id)}</span>` : ''}
                              ${verifyEventResult.event ? `<span class="ws-mono-chip">Block: ${verifyEventResult.event.block_number ?? '—'}</span>` : ''}
                              ${verifyEventResult.event ? explorerTxLink(verifyEventResult.event.transaction_hash, explorerBase, verifyEventResult.event.chain_id) : ''}
                            </div>`
                          : ''
                      }
                    </div>
                  </div>`
                : ''
            }
          </section>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">Chronological Blockchain Audit Trail</h3>
              <p class="ws-card-subtitle">
                ${currentUser.role === 'admin' ? 'Full network ledger across all stakeholders' : 'Role-scoped anchors and workflow attestations for your account'}
              </p>
            </div>
            <div class="ws-filter-pills">
              ${['All', 'Confirmed', 'Pending', 'Failed']
                .map(
                  (st) => `
                <button type="button" class="ws-filter-pill ${blockchainFilter === st ? 'is-active' : ''}" data-bc-filter="${st}">
                  ${st}
                </button>
              `
                )
                .join('')}
            </div>
          </div>
          ${
            !filteredEvents.length
              ? '<p class="ws-empty-note">No blockchain transactions or anchors found for the selected filter.</p>'
              : `<div class="ws-table-wrap">
                  <table class="ws-table">
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Event Type</th>
                        <th>Entity</th>
                        <th>Actor</th>
                        <th>Fingerprint</th>
                        <th>Transaction Hash</th>
                        <th>Block</th>
                        <th>Network</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filteredEvents
                        .map(
                          (ev) => `
                        <tr>
                          <td class="tabular-nums">${escapeHtml(ev.created_at ? String(ev.created_at).slice(0, 19).replace('T', ' ') : '—')}</td>
                          <td><strong>${escapeHtml(ev.event_type)}</strong></td>
                          <td class="tabular-nums">${escapeHtml(ev.entity_type)} · ${escapeHtml(ev.entity_id)}</td>
                          <td>${escapeHtml(ev.actor_name || 'User #' + (ev.actor_user_id || ''))}</td>
                          <td>
                            ${
                              ev.fingerprint
                                ? `<div class="ws-hash-cell"><span class="ws-mono-chip">${escapeHtml(shortHash(ev.fingerprint, 8, 6))}</span>${copyBtnHtml(ev.fingerprint)}<button type="button" class="ws-copy-btn" data-verify-row-hash="${escapeHtml(ev.fingerprint)}" data-verify-row-kind="${escapeHtml(ev.record_type || 'anchor')}">Verify</button></div>`
                                : '—'
                            }
                          </td>
                          <td>
                            ${
                              ev.transaction_hash
                                ? `<div class="ws-hash-cell"><span class="ws-mono-chip">${escapeHtml(shortHash(ev.transaction_hash, 8, 6))}</span>${copyBtnHtml(ev.transaction_hash)}${explorerTxLink(ev.transaction_hash, explorerBase, ev.chain_id)}</div>`
                                : '—'
                            }
                          </td>
                          <td class="tabular-nums">${ev.block_number ?? '—'}</td>
                          <td>${escapeHtml(ev.network_name || (localMode ? 'Hardhat Local EVM (31337)' : 'Polygon Amoy'))}</td>
                          <td>${statusBadge(formatStatusLabel(ev.status))}</td>
                        </tr>
                      `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
          }
        </section>
      `;
    }

    function renderCropListingsTable(listings, mode) {
      if (!listings.length) {
        return '<p class="ws-empty-note">No crop listings match your current search.</p>';
      }
      return `
        <div class="ws-table-wrap">
          <table class="ws-table">
            <thead>
              <tr>
                <th>Lot ID</th>
                <th>Crop</th>
                <th class="num">Quantity</th>
                <th>Quality Grade</th>
                <th>Location</th>
                <th class="num">Expected Price</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
                ${listings
                .map(
                  (c) => `
                <tr>
                  <td class="tabular-nums"><strong>${escapeHtml(c.id)}</strong></td>
                  <td>
                    <div class="ws-crop-cell">
                      <img
                        src="${escapeHtml(getCropImage(c.crop))}"
                        alt="${escapeHtml(c.crop)}"
                        class="ws-crop-thumb"
                        loading="lazy"
                        referrerpolicy="no-referrer"
                        onerror="this.style.display='none'"
                      />
                      <span>${escapeHtml(c.crop)}</span>
                    </div>
                  </td>
                  <td class="num tabular-nums">${c.quantity} ${escapeHtml(c.unit)}</td>
                  <td>${escapeHtml(c.grade)}</td>
                  <td>${escapeHtml(c.location)}</td>
                  <td class="num tabular-nums">${formatCurrency(c.pricePerMt)}/${escapeHtml(c.unit)}</td>
                  <td>${statusBadge(c.status)}</td>
                  <td>
                    <div class="ws-row-actions">
                      <button type="button" class="btn btn-glass btn-xs" data-view-crop="${escapeHtml(c.id)}">View Details</button>
                      ${
                        mode === 'buyer'
                          ? `<button type="button" class="btn btn-sage btn-xs" data-create-po="${escapeHtml(c.id)}">Create PO</button>`
                          : ''
                      }
                    </div>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    function renderInvoicesTable(invoices, mode) {
      if (!invoices.length) {
        return '<p class="ws-empty-note">No invoices match the selected filter.</p>';
      }
      const explorerBase = isLocalChainMode() ? null : state.blockchainStatus?.explorer || null;
      const canAnchor = currentUser && (currentUser.role === 'farmer' || currentUser.role === 'admin');
      return `
        <div class="ws-table-wrap">
          <table class="ws-table">
            <thead>
              <tr>
                <th>Invoice ID</th>
                <th>${mode === 'buyer' ? 'Farmer' : 'Buyer'}</th>
                <th class="num">Amount</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Blockchain Proof</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${invoices
                .map((inv) => {
                  const chainState = inv.blockchainStatus || (inv.txHash ? 'Confirmed' : 'Not Anchored');
                  const needsAnchor =
                    canAnchor &&
                    inv.hash &&
                    /^0x[0-9a-fA-F]{64}$/.test(inv.hash) &&
                    (!inv.txHash || ['not anchored', 'failed'].includes(String(chainState).toLowerCase()));
                  return `
                <tr>
                  <td class="tabular-nums">
                    <strong>${escapeHtml(inv.id)}</strong>
                    ${inv.duplicateFlag ? '<span class="ws-flag-inline">Duplicate Alert</span>' : ''}
                  </td>
                  <td>${escapeHtml(mode === 'buyer' ? inv.farmer : inv.buyer)}</td>
                  <td class="num tabular-nums">${formatCurrency(inv.amount)}</td>
                  <td class="tabular-nums">${escapeHtml(inv.dueDate || '—')}</td>
                  <td>${statusBadge(inv.status)}</td>
                  <td>
                    <div class="ws-hash-cell">
                      ${statusBadge(chainState)}
                      ${inv.txHash ? explorerTxLink(inv.txHash, explorerBase, inv.chainId) : ''}
                    </div>
                  </td>
                  <td>
                    <div class="ws-row-actions">
                      <button type="button" class="btn btn-glass btn-xs" data-view-invoice="${escapeHtml(inv.id)}">Details</button>
                      ${
                        needsAnchor
                          ? `<button type="button" class="btn btn-sage btn-xs" data-anchor-invoice="${escapeHtml(inv.id)}">Anchor</button>`
                          : ''
                      }
                      ${
                        mode === 'buyer' && inv.status === 'Pending'
                          ? `<button type="button" class="btn btn-sage btn-xs" data-approve-invoice="${escapeHtml(inv.id)}">Approve</button>
                             <button type="button" class="btn btn-glass btn-xs" data-dispute-invoice="${escapeHtml(inv.id)}">Dispute</button>`
                          : ''
                      }
                    </div>
                  </td>
                </tr>
              `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    function renderTransactionsView() {
      const filteredTxns = state.transactions.filter((t) =>
        matchesSearch([t.id, t.crop, t.parties, t.status])
      );

      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">End-to-End Trade Lifecycle</p>
            <h2 class="ws-heading">My Transactions &amp; Crop-to-Cash Timeline</h2>
            <p class="ws-subtext">Track each trade from Crop Listed through Agreement, Shipment, Delivery, Invoice, and Settlement</p>
          </div>
        </div>

        ${
          state.transactions.length
            ? `<section class="glass-panel ws-section-card">
                <div class="ws-card-header">
                  <div>
                    <h3 class="ws-card-title">Featured Trade Journey: ${escapeHtml(state.transactions[0].id)} (${escapeHtml(state.transactions[0].crop)})</h3>
                    <p class="ws-card-subtitle">${escapeHtml(state.transactions[0].parties)}</p>
                  </div>
                  ${statusBadge(state.transactions[0].status)}
                </div>
                ${renderTimelineStepper(state.transactions[0].stageIndex)}
              </section>`
            : '<section class="glass-panel ws-section-card"><p class="ws-empty-note">No active trade journeys recorded yet. Create a purchase agreement or upload an invoice to begin tracking.</p></section>'
        }

        <section class="glass-panel ws-section-card">
          <div class="ws-card-header">
            <div>
              <h3 class="ws-card-title">All Transaction Records</h3>
              <p class="ws-card-subtitle">Select any trade to inspect its milestone timeline</p>
            </div>
          </div>
          ${
            !filteredTxns.length
              ? '<p class="ws-empty-note">No transactions match your search.</p>'
              : `<div class="ws-table-wrap">
                  <table class="ws-table">
                    <thead>
                      <tr>
                        <th>Trade ID</th>
                        <th>Crop</th>
                        <th>Participants</th>
                        <th class="num">Value</th>
                        <th>Current Stage</th>
                        <th>Status</th>
                        <th>Inspect</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filteredTxns
                        .map(
                          (t) => `
                        <tr>
                          <td class="tabular-nums"><strong>${escapeHtml(t.id)}</strong></td>
                          <td>${escapeHtml(t.crop)}</td>
                          <td>${escapeHtml(t.parties)}</td>
                          <td class="num tabular-nums">${formatCurrency(t.amount)}</td>
                          <td>${escapeHtml(TIMELINE_STEPS[t.stageIndex] || 'In Progress')}</td>
                          <td>${statusBadge(t.status)}</td>
                          <td><button type="button" class="btn btn-glass btn-xs" data-view-txn="${escapeHtml(t.id)}">Timeline</button></td>
                        </tr>
                      `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
          }
        </section>
      `;
    }

    function renderDisputesView() {
      const isAdmin = currentUser && currentUser.role === 'admin';
      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Immutable Chronological Audit Trail</p>
            <h2 class="ws-heading">Dispute Evidence Vault</h2>
            <p class="ws-subtext">Agreement records, delivery acknowledgements, quality reports, invoice approvals, and on-chain dispute updates</p>
          </div>
          <div class="ws-quick-actions">
            <button type="button" class="btn btn-sage btn-sm" id="ws-add-evidence-btn">+ Raise Dispute / Evidence</button>
          </div>
        </div>

        <section class="glass-panel ws-section-card">
          <div class="ws-vault-list">
            ${state.disputeVault
              .filter((item) => matchesSearch([item.category, item.ref, item.summary, item.status]))
              .map(
                (item) => `
              <article class="ws-vault-item">
                <div class="ws-vault-meta">
                  <span class="tabular-nums">${escapeHtml(item.timestamp)}</span>
                  <strong>${escapeHtml(item.category)}</strong>
                  <span class="ws-vault-ref tabular-nums">${escapeHtml(item.ref)}</span>
                  ${statusBadge(item.status)}
                  ${
                    isAdmin && item.dbId && String(item.status).toLowerCase() !== 'resolved'
                      ? `<button type="button" class="btn btn-sage btn-xs" data-resolve-dispute="${escapeHtml(item.dbId)}">Resolve Dispute</button>`
                      : ''
                  }
                </div>
                <p class="ws-vault-summary">${escapeHtml(item.summary)}</p>
              </article>
            `
              )
              .join('')}
          </div>
        </section>
      `;
    }

    function renderPassportView() {
      const roleCfg = ROLE_CONFIG[currentUser.role] || ROLE_CONFIG.farmer;
      const agreements = Array.isArray(state.agreements) ? state.agreements : [];
      const invoices = Array.isArray(state.invoices) ? state.invoices : [];
      const shipments = Array.isArray(state.shipments) ? state.shipments : [];
      const listings = Array.isArray(state.cropListings) ? state.cropListings : [];
      const receipts = Array.isArray(state.warehouseReceipts) ? state.warehouseReceipts : [];
      const batches = Array.isArray(state.settlementBatches) ? state.settlementBatches : [];
      const chainEvents = Array.isArray(state.blockchainEvents) ? state.blockchainEvents : [];

      const totalTrades = agreements.length;
      const acceptedInvoices = invoices.filter((i) => i.buyerAccepted || String(i.status || '').toLowerCase() === 'paid');
      const acceptedCount = acceptedInvoices.length;
      const verifiedVolume = acceptedInvoices.reduce((sum, i) => sum + Number(i.amount || 0), 0);
      const anchoredInvoices = invoices.filter((i) => String(i.blockchainStatus || '').toLowerCase() === 'confirmed');
      const anchoredProofs = anchoredInvoices.length;
      const confirmedChainCount = chainEvents.filter((e) => String(e.status || '').toLowerCase() === 'confirmed').length;
      const totalConfirmedDigital = Math.max(anchoredProofs, confirmedChainCount);
      const completedShipments = Math.max(
        shipments.filter((x) => /deliver|complete|received/i.test(String(x.status || x.deliveryStatus || ''))).length,
        agreements.filter((a) => a.deliveryConfirmed || /deliver|complete/i.test(String(a.deliveryStatus || ''))).length
      );
      const pendingInvoices = invoices.filter((i) => !i.buyerAccepted && String(i.status || '').toLowerCase() !== 'paid').length;

      // Indicative activity index (preserves existing transparent formula — NOT a credit score)
      const readinessScore = Math.min(100, totalTrades * 10 + acceptedCount * 12 + anchoredProofs * 8 + completedShipments * 5);
      const arcRadius = 78;
      const arcCircumference = Math.PI * arcRadius;
      const arcOffset = arcCircumference * (1 - readinessScore / 100);

      const displayName = currentUser.name || currentUser.fullName || 'AgriSettleX Member';
      const roleLabel = String(roleCfg.label || currentUser.role || 'Member').replace(/-/g, ' ');
      const orgName = currentUser.organization || currentUser.org || roleCfg.org || '';
      const locationText = currentUser.address || currentUser.location || (listings[0]?.location || '');
      const initials = String(displayName).split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase() || 'AX';
      const profileId = String(currentUser.id || currentUser.userId || 'LOCAL-PROFILE').slice(0, 14).toUpperCase();
      const memberSince = currentUser.createdAt
        ? new Date(currentUser.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
        : 'Active profile';
      const portraitUrl = getUserPortrait(currentUser.role);

      // Extract real timestamps when available
      const latestInvoiceDate = acceptedInvoices.map((i) => i.createdAt || i.dueDate).filter(Boolean).sort().pop() || null;
      const latestDeliveryDate = shipments.filter((s) => s.confirmed || /deliver/i.test(String(s.status || ''))).map((s) => s.deliveryDate || s.createdAt).filter(Boolean).sort().pop() || null;
      const latestAnchorDate = anchoredInvoices.map((i) => i.createdAt || i.dueDate).filter(Boolean).sort().pop() || chainEvents.find((e) => String(e.status || '').toLowerCase() === 'confirmed')?.created_at || null;

      // Build chronological agricultural trade history ONLY from actual records in state
      const timelineItems = [];
      listings.forEach((l) => {
        timelineItems.push({
          sortKey: l.createdAt || '2026-11-20',
          dateLabel: l.createdAt ? formatShortDate(l.createdAt) : 'Recorded lot',
          title: 'Crop listing created',
          ref: `${l.id} · ${l.crop} (${l.quantity} ${l.unit || 'MT'})`,
          detail: l.location ? `${l.location} · ${l.grade || ''}` : (l.grade || 'Harvest lot registered'),
          verification: 'Platform record',
          isChain: false,
          icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 20V8M12 14c-3.5-1-6-4-7-7.5 3.5 0 6 2 7 5.5M12 14c3.5-1 6-4 7-7.5-3.5 0-6 2-7 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        });
      });
      agreements.forEach((a) => {
        timelineItems.push({
          sortKey: a.createdAt || '2026-11-24',
          dateLabel: a.createdAt ? formatShortDate(a.createdAt) : `${a.status} agreement`,
          title: String(a.status || '').toLowerCase() === 'approved' ? 'Purchase agreement accepted' : 'Purchase agreement recorded',
          ref: `${a.id} · ${a.crop}`,
          detail: `${a.quantity} MT · ${formatCurrency(a.priceTotal)}`,
          verification: 'Platform record',
          isChain: false,
          icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 4h8l4 4v12H8V4Z" stroke-linejoin="round"/><path d="M12 13l2 2 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        });
      });
      shipments.forEach((s) => {
        const isDelivered = /deliver|complete/i.test(String(s.status || '')) || s.confirmed;
        timelineItems.push({
          sortKey: s.deliveryDate || s.createdAt || '2026-11-26',
          dateLabel: s.deliveryDate ? formatShortDate(s.deliveryDate) : 'Shipment update',
          title: isDelivered ? 'Delivery confirmed' : 'Shipment dispatched',
          ref: `${s.id} · ${s.crop}`,
          detail: `${s.pickup || 'Origin'} → ${s.destination || 'Destination'}`,
          verification: isDelivered ? 'Platform verified' : 'In progress',
          isChain: false,
          icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6Z" stroke-linejoin="round"/><circle cx="7.5" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/></svg>`,
        });
      });
      receipts.forEach((r) => {
        timelineItems.push({
          sortKey: r.recordedAt || '2026-11-26',
          dateLabel: r.recordedAt ? formatShortDate(r.recordedAt) : 'Quality log',
          title: 'Quality assessment recorded',
          ref: `${r.receiptId} · ${r.crop}`,
          detail: `Moisture ${r.moisture || 'recorded'} · ${r.quantity || ''}`,
          verification: 'Platform record',
          isChain: false,
          icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M9 3h6m-5 0v5l-4.5 9a2 2 0 0 0 1.8 2.9h9.4a2 2 0 0 0 1.8-2.9L14 8V3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        });
      });
      invoices.forEach((inv) => {
        const isChain = String(inv.blockchainStatus || '').toLowerCase() === 'confirmed';
        const isAccepted = inv.buyerAccepted || String(inv.status || '').toLowerCase() === 'paid';
        timelineItems.push({
          sortKey: inv.createdAt || inv.dueDate || '2026-11-27',
          dateLabel: inv.createdAt ? formatShortDate(inv.createdAt) : (inv.dueDate ? `Due ${formatShortDate(inv.dueDate)}` : 'Invoice record'),
          title: isChain
            ? 'Document fingerprint anchored on blockchain'
            : isAccepted
              ? 'Invoice accepted'
              : `Invoice ${String(inv.status || 'recorded').toLowerCase()}`,
          ref: `${inv.invoiceNumber || inv.id} · ${inv.crop || inv.buyer || 'Trade invoice'}`,
          detail: formatCurrency(Number(inv.amount || 0)),
          verification: isChain ? 'Blockchain confirmed' : 'Platform record',
          isChain,
          icon: isChain
            ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3l7 3v5c0 4.8-3 8.6-7 10-4-1.4-7-5.2-7-10V6l7-3Z" stroke-linejoin="round"/><path d="M9.5 12l1.8 1.8 3.7-3.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
            : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 9h8M8 13h5M8 17h3" stroke-linecap="round"/></svg>`,
        });
      });
      batches.forEach((b) => {
        const isDone = /complete|settled/i.test(String(b.status || ''));
        timelineItems.push({
          sortKey: b.created || b.createdAt || '2026-11-27',
          dateLabel: b.created ? formatShortDate(b.created) : 'Settlement batch',
          title: isDone ? 'Settlement completed' : 'Settlement batch proposed',
          ref: `${b.id || b.batch_id || 'SET'} · ${formatCurrency(b.netAmount ?? b.total_amount ?? 0)}`,
          detail: b.participants || b.participants_summary || 'Multilateral clearing record',
          verification: isDone ? 'Platform settled' : 'Pending approval',
          isChain: false,
          icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 10h10M7 14h6M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" stroke-linecap="round"/></svg>`,
        });
      });
      chainEvents
        .filter((e) => String(e.status || '').toLowerCase() === 'confirmed')
        .slice(0, 4)
        .forEach((e) => {
          timelineItems.push({
            sortKey: e.created_at || '2026-11-28',
            dateLabel: e.created_at ? formatShortDate(e.created_at) : 'On-chain event',
            title: String(e.event_type || 'On-chain record confirmed').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()),
            ref: `${e.entity_type || 'record'} · ${e.entity_id || '—'}`,
            detail: e.transaction_hash ? `Tx ${shortHash(e.transaction_hash, 8, 6)}` : (e.network_name || 'Confirmed proof'),
            verification: 'Blockchain confirmed',
            isChain: true,
            icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1" stroke-linecap="round"/></svg>`,
          });
        });

      const sortedTimeline = timelineItems
        .sort((a, b) => String(b.sortKey).localeCompare(String(a.sortKey)))
        .slice(0, 10);

      const timelineHtml = sortedTimeline.length
        ? sortedTimeline.map((item) => `
          <div class="axp-tl-item ${item.isChain ? 'is-chain' : ''}">
            <div class="axp-tl-marker" aria-hidden="true">${item.icon}</div>
            <div class="axp-tl-content">
              <div class="axp-tl-head">
                <strong>${escapeHtml(item.title)}</strong>
                <span class="axp-tl-badge ${item.isChain ? 'is-chain' : ''}">${escapeHtml(item.verification)}</span>
              </div>
              <div class="axp-tl-meta">
                <span>${escapeHtml(item.ref)}</span>
                <span aria-hidden="true">&middot;</span>
                <span class="tabular-nums">${escapeHtml(item.dateLabel)}</span>
              </div>
              ${item.detail ? `<p class="axp-tl-detail">${escapeHtml(item.detail)}</p>` : ''}
            </div>
          </div>
        `).join('')
        : `<div class="axp-empty-state">No trade history events are recorded yet. Crop listings, agreements, deliveries, invoices, and blockchain proofs will appear chronologically as they are created.</div>`;

      // Recent transactions table rows from real workspace invoices
      const recentInvoices = [...invoices]
        .sort((a, b) => String(b.createdAt || b.dueDate || '').localeCompare(String(a.createdAt || a.dueDate || '')))
        .slice(0, 6);

      const recentTableHtml = recentInvoices.length
        ? `
          <div class="ws-table-wrap">
            <table class="ws-table axp-table">
              <thead>
                <tr>
                  <th>Invoice / Ref ID</th>
                  <th>Crop / Counterparty</th>
                  <th class="num">Amount</th>
                  <th>Status</th>
                  <th>Verification</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                ${recentInvoices.map((i) => {
                  const status = String(i.status || (i.buyerAccepted ? 'Accepted' : 'Pending'));
                  const confirmed = String(i.blockchainStatus || '').toLowerCase() === 'confirmed';
                  const ag = agreements.find((a) => a.id === i.agreementId);
                  const cropLabel = i.crop || i.commodity || ag?.crop || i.buyer || 'Agricultural trade';
                  return `
                    <tr>
                      <td class="tabular-nums"><strong>${escapeHtml(i.invoiceNumber || i.id || 'Record')}</strong></td>
                      <td>${escapeHtml(cropLabel)}</td>
                      <td class="num tabular-nums"><strong>${formatCurrency(Number(i.amount || 0))}</strong></td>
                      <td>${statusBadge(status)}</td>
                      <td>
                        <span class="axp-ver-pill ${confirmed ? 'is-chain' : 'is-platform'}">
                          ${confirmed ? 'Blockchain confirmed' : 'Platform record'}
                        </span>
                      </td>
                      <td class="tabular-nums">${escapeHtml(formatShortDate(i.createdAt || i.dueDate))}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `
        : `<div class="axp-empty-state">Your recent invoice and settlement transactions will appear here once recorded in your workspace.</div>`;

      // Verification card states
      const invState = acceptedCount > 0 ? 'verified' : invoices.length > 0 ? 'pending' : 'unavailable';
      const delState = completedShipments > 0 ? 'verified' : shipments.length > 0 ? 'pending' : 'unavailable';
      const chainState = anchoredProofs > 0 ? 'verified' : invoices.length > 0 ? 'pending' : 'unavailable';

      return `
        <div class="axp-document" id="axp-document">
          <!-- A. Premium Passport Cover -->
          <section class="axp-cover" aria-label="Farmer Financial Passport Identity Cover">
            <img
              src="/src/assets/images/passport_field_cover_1798097740171.jpg"
              alt=""
              class="axp-cover-bg"
              aria-hidden="true"
              referrerpolicy="no-referrer"
            />
            <div class="axp-cover-scrim" aria-hidden="true"></div>
            <div class="axp-cover-frame" aria-hidden="true"></div>

            <div class="axp-cover-top">
              <div class="axp-cover-brand">
                <img src="/src/assets/images/agrisettlex-logo.png" alt="AgriSettleX" class="axp-brand-logo" />
                <div>
                  <span class="axp-brand-title">AgriSettleX</span>
                  <span class="axp-brand-sub">Digital Agricultural Financial Identity</span>
                </div>
              </div>
              <div class="axp-cover-status">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span>Active Verification</span>
              </div>
            </div>

            <div class="axp-cover-body">
              <div class="axp-avatar-wrap">
                ${
                  portraitUrl
                    ? `<img src="${portraitUrl}" alt="Portrait of ${escapeHtml(displayName)}" class="axp-avatar-photo" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false;" /><div class="axp-avatar-fallback" hidden>${escapeHtml(initials)}</div>`
                    : `<div class="axp-avatar-fallback">${escapeHtml(initials)}</div>`
                }
              </div>

              <div class="axp-identity-copy">
                <p class="axp-doc-type">Farmer Financial Passport</p>
                <h2 class="axp-holder-name">${escapeHtml(displayName)}</h2>
                <div class="axp-identity-meta">
                  <span>${escapeHtml(roleLabel)}</span>
                  ${orgName ? `<span aria-hidden="true">&middot;</span><span>${escapeHtml(orgName)}</span>` : ''}
                  ${locationText ? `<span aria-hidden="true">&middot;</span><span>${escapeHtml(locationText)}</span>` : ''}
                </div>
                <div class="axp-id-strip">
                  <div>
                    <span class="axp-id-label">Farmer / Profile ID</span>
                    <strong class="axp-id-value tabular-nums">${escapeHtml(profileId)}</strong>
                  </div>
                  <div>
                    <span class="axp-id-label">Member Since</span>
                    <strong class="axp-id-value tabular-nums">${escapeHtml(memberSince)}</strong>
                  </div>
                  <div>
                    <span class="axp-id-label">Blockchain Proofs</span>
                    <strong class="axp-id-value tabular-nums">${anchoredProofs} Confirmed</strong>
                  </div>
                </div>
              </div>

              <div class="axp-seal" aria-label="AgriSettleX digital identity seal">
                <svg viewBox="0 0 112 112" fill="none" class="axp-seal-svg" aria-hidden="true">
                  <circle cx="56" cy="56" r="52" stroke="currentColor" stroke-width="1.1" stroke-dasharray="3 3" opacity="0.7" />
                  <circle cx="56" cy="56" r="44" stroke="currentColor" stroke-width="1.4" />
                  <circle cx="56" cy="56" r="35" stroke="currentColor" stroke-width="0.75" opacity="0.55" />
                  <path d="M56 26C48 34 46 46 52 56C54 59 56 61 56 61C56 61 58 59 60 56C66 46 64 34 56 26Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
                  <path d="M56 61V36M56 50C50 48 45 44 43 39C48 39 53 42 56 46M56 50C62 48 67 44 69 39C64 39 59 42 56 46" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span class="axp-seal-text">VERIFIED<br/>IDENTITY</span>
              </div>
            </div>

            <div class="axp-cover-footer">
              <span>Portable record of verified agricultural trade activity · Personal documents remain private off-chain</span>
              <span class="tabular-nums">Issued · ${escapeHtml(new Date().toLocaleDateString(undefined, { month: 'short', year: 'numeric' }))}</span>
            </div>
          </section>

          <!-- H. Passport Actions Bar -->
          <div class="axp-actions-bar">
            <div class="axp-actions-title">
              <p class="ws-kicker">Portable Trade Credential</p>
              <h3>Financial Passport Overview</h3>
            </div>
            <div class="axp-action-buttons">
              <button type="button" class="btn btn-sage btn-sm" onclick="window.print()">Download / Print Passport</button>
              <button type="button" class="btn btn-glass btn-sm" data-jump-tab="blockchain">Verification Details</button>
              <button type="button" class="btn btn-glass btn-sm" data-jump-tab="transactions">Transaction History</button>
              <button type="button" class="btn btn-glass btn-sm" data-scroll-privacy>Manage Data Sharing</button>
            </div>
          </div>

          <!-- B. Financial Overview (5 metrics) -->
          <section class="axp-metrics" aria-label="Financial Overview Metrics">
            <article class="axp-metric-card">
              <span class="axp-metric-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 7h12M8 12h12M8 17h8M4 7h.01M4 12h.01M4 17h.01" stroke-linecap="round"/></svg>
              </span>
              <div>
                <small>Total Trade Agreements</small>
                <strong class="tabular-nums">${totalTrades}</strong>
                <em>Recorded on AgriSettleX</em>
              </div>
            </article>

            <article class="axp-metric-card">
              <span class="axp-metric-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3v18M16.5 7.5C16.5 5.8 14.5 5 12 5s-4.5.8-4.5 2.5S9.5 10 12 10s4.5.8 4.5 2.5S14.5 15 12 15s-4.5-.8-4.5-2.5" stroke-linecap="round"/></svg>
              </span>
              <div>
                <small>Verified Invoice Value</small>
                <strong class="tabular-nums">${formatCurrency(verifiedVolume)}</strong>
                <em>Accepted and paid invoices</em>
              </div>
            </article>

            <article class="axp-metric-card">
              <span class="axp-metric-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 4h8l4 4v12H7V4Z" stroke-linejoin="round"/><path d="M10 13l2 2 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </span>
              <div>
                <small>Accepted Invoices</small>
                <strong class="tabular-nums">${acceptedCount}</strong>
                <em>${pendingInvoices} awaiting acceptance</em>
              </div>
            </article>

            <article class="axp-metric-card">
              <span class="axp-metric-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6Z" stroke-linejoin="round"/><circle cx="7.5" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/></svg>
              </span>
              <div>
                <small>Completed Deliveries</small>
                <strong class="tabular-nums">${completedShipments}</strong>
                <em>${shipments.length} tracked shipments</em>
              </div>
            </article>

            <article class="axp-metric-card axp-metric-card--accent">
              <span class="axp-metric-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3l7 3v5c0 4.8-3 8.6-7 10-4-1.4-7-5.2-7-10V6l7-3Z" stroke-linejoin="round"/><path d="M9.5 12l1.8 1.8 3.7-3.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </span>
              <div>
                <small>Confirmed Blockchain Proofs</small>
                <strong class="tabular-nums">${anchoredProofs}</strong>
                <em>Anchored document hashes</em>
              </div>
            </article>
          </section>

          <!-- C & D. Trade Readiness Gauge + Verification & Trust Overview -->
          <div class="axp-two-col">
            <section class="glass-panel axp-card axp-readiness-card">
              <div class="axp-card-head">
                <div>
                  <p class="ws-kicker">Activity Snapshot</p>
                  <h3>Trade Readiness</h3>
                </div>
                <span class="axp-pill-subtle">Indicative Index</span>
              </div>

              <div class="axp-gauge-wrap">
                <svg viewBox="0 0 200 116" class="axp-gauge-svg" role="img" aria-label="Indicative trade readiness activity index ${readinessScore} out of 100">
                  <defs>
                    <linearGradient id="axpGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stop-color="#82977A" />
                      <stop offset="65%" stop-color="#B8C7A9" />
                      <stop offset="100%" stop-color="#D9BE7A" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 22 100 A ${arcRadius} ${arcRadius} 0 0 1 178 100"
                    fill="none"
                    stroke="rgba(233, 223, 204, 0.14)"
                    stroke-width="14"
                    stroke-linecap="round"
                  />
                  <path
                    d="M 22 100 A ${arcRadius} ${arcRadius} 0 0 1 178 100"
                    fill="none"
                    stroke="url(#axpGaugeGrad)"
                    stroke-width="14"
                    stroke-linecap="round"
                    stroke-dasharray="${arcCircumference.toFixed(1)}"
                    stroke-dashoffset="${arcOffset.toFixed(1)}"
                    class="axp-gauge-arc"
                  />
                </svg>
                <div class="axp-gauge-center">
                  <strong class="tabular-nums">${readinessScore}</strong>
                  <span>of 100 · Activity index</span>
                </div>
              </div>

              <div class="axp-signal-grid">
                <div><span>Agreements created</span><b class="tabular-nums">${totalTrades}</b></div>
                <div><span>Completed deliveries</span><b class="tabular-nums">${completedShipments}</b></div>
                <div><span>Accepted invoices</span><b class="tabular-nums">${acceptedCount}</b></div>
                <div><span>Pending invoices</span><b class="tabular-nums">${pendingInvoices}</b></div>
                <div><span>Confirmed digital records</span><b class="tabular-nums">${totalConfirmedDigital}</b></div>
              </div>

              <p class="axp-disclaimer">
                This indicative activity index reflects recorded platform trade history only. It is not an official credit score, credit approval, or guarantee of repayment.
              </p>
            </section>

            <section class="glass-panel axp-card axp-trust-card">
              <div class="axp-card-head">
                <div>
                  <p class="ws-kicker">Trust &amp; Transparency</p>
                  <h3>Verification Overview</h3>
                </div>
                <span class="axp-legend-compact">Platform vs. On-Chain</span>
              </div>

              <div class="axp-ver-list">
                <article class="axp-ver-item is-verified">
                  <div class="axp-ver-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3.5"/><path d="M5 19c.9-3.6 3.7-5.5 7-5.5s6.1 1.9 7 5.5" stroke-linecap="round"/></svg>
                  </div>
                  <div class="axp-ver-copy">
                    <div class="axp-ver-title-row">
                      <strong>Platform Profile</strong>
                      <span class="axp-state-badge is-verified">Verified</span>
                    </div>
                    <p>Active AgriSettleX account · Platform-recorded identity</p>
                    <small class="tabular-nums">${escapeHtml(memberSince)}</small>
                  </div>
                </article>

                <article class="axp-ver-item is-${invState}">
                  <div class="axp-ver-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4h8l4 4v12H7V4Z" stroke-linejoin="round"/><path d="M10 13l2 2 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </div>
                  <div class="axp-ver-copy">
                    <div class="axp-ver-title-row">
                      <strong>Invoice Acceptance</strong>
                      <span class="axp-state-badge is-${invState}">${invState === 'verified' ? 'Verified' : invState === 'pending' ? 'Pending' : 'Not yet available'}</span>
                    </div>
                    <p>${acceptedCount} accepted invoice record(s) · ${pendingInvoices} pending review</p>
                    <small class="tabular-nums">${latestInvoiceDate ? `Latest · ${escapeHtml(formatShortDate(latestInvoiceDate))}` : 'Platform-recorded billing status'}</small>
                  </div>
                </article>

                <article class="axp-ver-item is-${delState}">
                  <div class="axp-ver-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6Z" stroke-linejoin="round"/><circle cx="7.5" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/></svg>
                  </div>
                  <div class="axp-ver-copy">
                    <div class="axp-ver-title-row">
                      <strong>Delivery Records</strong>
                      <span class="axp-state-badge is-${delState}">${delState === 'verified' ? 'Verified' : delState === 'pending' ? 'Pending' : 'Not yet available'}</span>
                    </div>
                    <p>${completedShipments} completed delivery confirmation(s) · ${shipments.length} tracked</p>
                    <small class="tabular-nums">${latestDeliveryDate ? `Latest · ${escapeHtml(formatShortDate(latestDeliveryDate))}` : 'Platform-recorded logistics handoff'}</small>
                  </div>
                </article>

                <article class="axp-ver-item is-${chainState}">
                  <div class="axp-ver-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l7 3v5c0 4.8-3 8.6-7 10-4-1.4-7-5.2-7-10V6l7-3Z" stroke-linejoin="round"/><path d="M9.5 12l1.8 1.8 3.7-3.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </div>
                  <div class="axp-ver-copy">
                    <div class="axp-ver-title-row">
                      <strong>Blockchain Anchoring</strong>
                      <span class="axp-state-badge is-${chainState}">${chainState === 'verified' ? 'Confirmed' : chainState === 'pending' ? 'Pending' : 'Not yet available'}</span>
                    </div>
                    <p>${anchoredProofs} document hash(es) confirmed on-chain · ${confirmedChainCount} workflow event(s)</p>
                    <small class="tabular-nums">${latestAnchorDate ? `Latest · ${escapeHtml(formatShortDate(latestAnchorDate))}` : 'Cryptographic proof only · Files stay private'}</small>
                  </div>
                </article>
              </div>

              <div class="axp-trust-key">
                <span><i class="axp-key-dot is-platform"></i>Platform-recorded: stored in application database</span>
                <span><i class="axp-key-dot is-chain"></i>Blockchain-confirmed: verified SHA-256 fingerprint</span>
              </div>
            </section>
          </div>

          <!-- E. Agricultural Trade History Timeline -->
          <section class="glass-panel axp-card axp-timeline-card">
            <div class="axp-card-head">
              <div>
                <p class="ws-kicker">Chronological Activity</p>
                <h3>Agricultural Trade History</h3>
                <p class="ws-card-subtitle">Verified events sourced directly from your recorded listings, agreements, shipments, quality checks, invoices, and blockchain proofs.</p>
              </div>
              <span class="axp-pill-subtle tabular-nums">${sortedTimeline.length} Events</span>
            </div>
            <div class="axp-timeline">${timelineHtml}</div>
          </section>

          <!-- F. Recent Transactions -->
          <section class="glass-panel axp-card axp-tx-card">
            <div class="axp-card-head">
              <div>
                <p class="ws-kicker">Ledger Summary</p>
                <h3>Recent Transactions</h3>
                <p class="ws-card-subtitle">Latest invoice records linked to your AgriSettleX profile</p>
              </div>
              <button type="button" class="btn btn-glass btn-sm" data-jump-tab="transactions">View Complete History &rarr;</button>
            </div>
            ${recentTableHtml}
          </section>

          <!-- G. Passport Sharing & Privacy -->
          <section class="axp-privacy-card" id="axp-privacy-section">
            <div class="axp-privacy-media">
              <img
                src="/src/assets/images/workspace/farmer-finance-review.webp"
                alt="Farmer and financial advisor discussing consent-based agricultural trade records"
                class="axp-privacy-photo"
                loading="lazy"
                referrerpolicy="no-referrer"
              />
              <div class="axp-privacy-scrim" aria-hidden="true"></div>
            </div>
            <div class="axp-privacy-content">
              <p class="axp-doc-type">Privacy &amp; Consent Controls</p>
              <h3>Your Data Stays in Your Hands</h3>
              <p class="axp-privacy-lead">
                AgriSettleX is designed for farmer-controlled, consent-based sharing. Personal contact details, invoice PDFs, and supporting documents remain private off-chain and are never published directly to the blockchain.
              </p>

              <div class="axp-privacy-grid">
                <div class="axp-privacy-row">
                  <span class="axp-privacy-label">Farmer-Controlled Sharing</span>
                  <strong>Active Policy</strong>
                  <small>You choose when to print or share your passport summary</small>
                </div>
                <div class="axp-privacy-row">
                  <span class="axp-privacy-label">Participating Financier Access</span>
                  <strong>Consent Required</strong>
                  <small>External consent grants &amp; revocation appear once connected to the consent service</small>
                </div>
                <div class="axp-privacy-row">
                  <span class="axp-privacy-label">Active Shared Grants</span>
                  <strong class="tabular-nums">0 Active</strong>
                  <small>No third-party access grant is currently persisted on this profile</small>
                </div>
                <div class="axp-privacy-row">
                  <span class="axp-privacy-label">Blockchain Privacy</span>
                  <strong>Hash-Only Anchoring</strong>
                  <small>Only cryptographic SHA-256 fingerprints are anchored on-chain</small>
                </div>
              </div>

              <div class="axp-privacy-actions">
                <button type="button" class="btn btn-sage btn-sm" data-jump-tab="blockchain">Explore Blockchain Proofs</button>
                <button type="button" class="btn btn-glass btn-sm" onclick="window.print()">Export Printable Copy</button>
              </div>
            </div>
          </section>
        </div>
      `;
    }

    function renderSettingsView() {
      const roleCfg = ROLE_CONFIG[currentUser.role] || ROLE_CONFIG.farmer;
      const portraitUrl = getUserPortrait(currentUser.role);
      const initials = String(currentUser.name || 'AX').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase();
      return `
        <div class="ws-welcome-banner glass-panel">
          <div>
            <p class="ws-kicker">Demo Workspace Preferences</p>
            <h2 class="ws-heading">Profile &amp; Settings</h2>
            <p class="ws-subtext">Signed in as ${escapeHtml(currentUser.name)} (${escapeHtml(roleCfg.label)})</p>
          </div>
          <div class="ws-quick-actions">
            <button type="button" class="btn btn-glass btn-sm" id="ws-settings-logout">Logout</button>
          </div>
        </div>

        <div class="ws-two-col">
          <section class="glass-panel ws-section-card">
            <div class="ws-settings-identity">
              ${
                portraitUrl
                  ? `<img src="${portraitUrl}" alt="Portrait of ${escapeHtml(currentUser.name)}" class="ws-settings-avatar" referrerpolicy="no-referrer" onerror="this.style.display='none'" />`
                  : `<span class="ws-settings-avatar ws-settings-avatar--initials">${escapeHtml(initials)}</span>`
              }
              <div>
                <h3 class="ws-card-title">${escapeHtml(currentUser.name)}</h3>
                <p class="ws-card-subtitle">${escapeHtml(roleCfg.org)}</p>
              </div>
            </div>
            <div class="ws-profile-rows">
              <div><span>Full Name</span><strong>${escapeHtml(currentUser.name)}</strong></div>
              <div><span>Email</span><strong>${escapeHtml(currentUser.email)}</strong></div>
              <div><span>Active Role</span><strong>${escapeHtml(roleCfg.label)}</strong></div>
              <div><span>Organization</span><strong>${escapeHtml(roleCfg.org)}</strong></div>
            </div>
          </section>

          <section class="glass-panel ws-section-card">
            <h3 class="ws-card-title">Switch Stakeholder Role (Demo)</h3>
            <p class="ws-card-subtitle">Preview how navigation and modules adapt for other AgriSettleX participants.</p>
            <div class="ws-role-switch-grid">
              ${Object.values(ROLE_CONFIG)
                .map(
                  (r) => `
                <button type="button" class="btn ${r.key === currentUser.role ? 'btn-sage' : 'btn-glass'} btn-sm" data-switch-role="${escapeHtml(r.key)}">
                  ${escapeHtml(r.label)}
                </button>
              `
                )
                .join('')}
            </div>
          </section>
        </div>
      `;
    }

    function renderMain() {
      if (!currentUser || !elements.mainContent) {
        return;
      }

      let html = '';
      if (currentTab === 'overview') {
        if (currentUser.role === 'farmer') {
          html = renderFarmerOverview();
        } else if (currentUser.role === 'buyer') {
          html = renderBuyerOverview();
        } else if (currentUser.role === 'transporter' || currentUser.role === 'warehouse') {
          html = renderTransporterWarehouseOverview();
        } else if (currentUser.role === 'financier') {
          html = renderFinancierOverview();
        } else if (currentUser.role === 'insurer') {
          html = renderWeatherInsuranceWorkspace();
        } else if (currentUser.role === 'admin') {
          html = renderAdminOverview();
        }
      } else if (currentTab === 'listings') {
        const filtered = state.cropListings.filter((c) =>
          matchesSearch([c.id, c.crop, c.grade, c.location, c.farmer])
        );
        html = `
          <div class="ws-welcome-banner glass-panel">
            <div>
              <p class="ws-kicker">Harvest Marketplace</p>
              <h2 class="ws-heading">Crop Listings</h2>
              <p class="ws-subtext">Browse or manage verified crop harvests</p>
            </div>
            ${
              currentUser.role === 'farmer'
                ? '<button type="button" class="btn btn-sage btn-sm" id="ws-open-add-listing">+ Add Crop Listing</button>'
                : ''
            }
          </div>
          <section class="glass-panel ws-section-card">
            ${renderCropListingsTable(filtered, currentUser.role === 'buyer' ? 'buyer' : 'farmer')}
          </section>
        `;
      } else if (currentTab === 'agreements') {
        const filtered = state.agreements.filter((a) =>
          matchesSearch([a.id, a.crop, a.farmer, a.buyer, a.status])
        );
        html = `
          <div class="ws-welcome-banner glass-panel">
            <div>
              <p class="ws-kicker">Trade Commitments</p>
              <h2 class="ws-heading">Purchase Agreements</h2>
              <p class="ws-subtext">Agreed quantities, pricing, and delivery confirmations</p>
            </div>
          </div>
          <section class="glass-panel ws-section-card">
            <div class="ws-table-wrap">
              <table class="ws-table">
                <thead>
                  <tr>
                    <th>Agreement #</th>
                    <th>Farmer</th>
                    <th>Buyer</th>
                    <th>Crop</th>
                    <th class="num">Agreed Qty</th>
                    <th class="num">Total Value</th>
                    <th>Agreement Status</th>
                    <th>Delivery</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map(
                      (a) => `
                    <tr>
                      <td class="tabular-nums"><strong>${escapeHtml(a.id)}</strong></td>
                      <td>${escapeHtml(a.farmer)}</td>
                      <td>${escapeHtml(a.buyer)}</td>
                      <td>${escapeHtml(a.crop)}</td>
                      <td class="num tabular-nums">${a.quantity} MT</td>
                      <td class="num tabular-nums">${formatCurrency(a.priceTotal)}</td>
                      <td>${statusBadge(a.status)}</td>
                      <td>${statusBadge(a.deliveryStatus)}</td>
                      <td>
                        <div class="ws-row-actions">
                          ${(() => {
                            const st = String(a.status).toLowerCase();
                            if (st === 'approved') return '<button type="button" class="btn btn-sage btn-xs" disabled>Accepted</button>';
                            const canAccept = currentUser && ['farmer', 'admin'].includes(currentUser.role) && st === 'pending';
                            return canAccept
                              ? `<button type="button" class="btn btn-sage btn-xs" data-accept-agreement="${escapeHtml(a.id)}">Accept</button>`
                              : `<span class="ws-muted">${st === 'pending' ? 'Awaiting farmer' : '&mdash;'}</span>`;
                          })()}
                        </div>
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>
        `;
      } else if (currentTab === 'invoices') {
        const filtered = state.invoices.filter((inv) => {
          const statusOk = invoiceFilter === 'All' || inv.status === invoiceFilter;
          return statusOk && matchesSearch([inv.id, inv.farmer, inv.buyer, inv.status, inv.blockchainStatus]);
        });
        const canUpload = currentUser.role === 'farmer' || currentUser.role === 'admin';
        html = `
          <div class="ws-welcome-banner glass-panel">
            <div>
              <p class="ws-kicker">Digital Trade Billing &amp; On-Chain Anchoring · ${escapeHtml(activeChainLabel())}</p>
              <h2 class="ws-heading">Invoices</h2>
              <p class="ws-subtext">Upload private invoice files, anchor SHA-256 hashes on ${escapeHtml(activeChainLabel())}, and verify buyer acceptance</p>
            </div>
            ${
              canUpload
                ? `<div class="ws-quick-actions"><button type="button" class="btn btn-sage btn-sm" id="ws-open-upload-invoice">+ Upload &amp; Anchor Invoice</button></div>`
                : ''
            }
          </div>
          <section class="glass-panel ws-section-card">
            <div class="ws-card-header">
              <div class="ws-filter-pills">
                ${['All', 'Pending', 'Accepted', 'Paid', 'Disputed']
                  .map(
                    (st) => `
                  <button type="button" class="ws-filter-pill ${invoiceFilter === st ? 'is-active' : ''}" data-inv-filter="${st}">
                    ${st}
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>
            ${renderInvoicesTable(filtered, currentUser.role === 'buyer' ? 'buyer' : 'farmer')}
          </section>
        `;
      } else if (currentTab === 'settlement') {
        html = renderSmartSettlementWorkspace();
      } else if (currentTab === 'blockchain') {
        html = renderBlockchainView();
      } else if (currentTab === 'weather-insurance') {
        html = renderWeatherInsuranceWorkspace();
      } else if (currentTab === 'passport') {
        html = renderPassportView();
      } else if (currentTab === 'transactions') {
        html = renderTransactionsView();
      } else if (currentTab === 'disputes') {
        html = renderDisputesView();
      } else if (currentTab === 'settings') {
        html = renderSettingsView();
      }

      elements.mainContent.innerHTML = html;
      elements.mainContent.dataset.activeTab = currentTab;
      elements.mainContent.dataset.activeRole = currentUser.role;
      bindMainInteractions();
      if (currentTab === 'weather-insurance' || (currentTab === 'overview' && currentUser.role === 'insurer')) loadLiveWeather();
    }

    async function loadLiveWeather() {
      const panel = document.getElementById('ax-live-weather');
      if (!panel || panel.dataset.loaded === 'true' || panel.dataset.loading === 'true') return;
      panel.dataset.loading = 'true';
      const fail = (message) => {
        if (!panel.isConnected) return;
        panel.dataset.loading = 'false';
        panel.innerHTML = `<div class="ax-weather-layout"><img class="ax-weather-photo" src="/src/assets/images/workspace/storm-monitoring.webp" alt="Agricultural farmland monitored for rainfall and wind conditions" referrerpolicy="no-referrer"/><div class="ax-weather-main"><div class="ws-card-header"><div><h3 class="ws-card-title">Live Weather</h3><p class="ws-card-subtitle">${escapeHtml(message)}</p></div><span class="status-badge status-badge--disputed">Unavailable</span></div><button class="btn btn-glass btn-sm" type="button" id="ax-weather-retry">Try again</button></div></div>`;
        panel.querySelector('#ax-weather-retry')?.addEventListener('click', () => { panel.dataset.loading = 'false'; panel.dataset.loaded = 'false'; panel.innerHTML = '<div class="ax-weather-layout"><img class="ax-weather-photo" src="/src/assets/images/workspace/storm-monitoring.webp" alt="Agricultural farmland monitored for rainfall and wind conditions" referrerpolicy="no-referrer"/><div class="ax-weather-main"><div class="ax-weather-loading">Connecting to weather service…</div></div></div>'; loadLiveWeather(); });
      };
      if (!navigator.geolocation) { fail('Location access is unavailable in this browser. Enable location services and try again.'); return; }
      navigator.geolocation.getCurrentPosition(async (position) => {
        try {
          const lat = position.coords.latitude, lon = position.coords.longitude;
          const url = new URL('https://api.open-meteo.com/v1/forecast');
          url.search = new URLSearchParams({ latitude: String(lat), longitude: String(lon), current: 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m', daily: 'precipitation_sum,temperature_2m_max,temperature_2m_min', timezone: 'auto', forecast_days: '3' });
          const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
          if (!response.ok) throw new Error('Weather provider returned an error.');
          const data = await response.json();
          if (!panel.isConnected) return;
          const c = data.current || {}, d = data.daily || {};
          panel.dataset.loading = 'false'; panel.dataset.loaded = 'true';
          panel.innerHTML = `<div class="ax-weather-layout"><img class="ax-weather-photo" src="/src/assets/images/workspace/storm-monitoring.webp" alt="Monsoon weather and rainfall observation over agricultural fields" referrerpolicy="no-referrer"/><div class="ax-weather-main"><div class="ws-card-header"><div><h3 class="ws-card-title">Live Weather Near You</h3><p class="ws-card-subtitle">Open-Meteo · Updated ${escapeHtml(new Date(c.time || Date.now()).toLocaleString())}</p></div><span class="status-badge status-badge--approved">Live</span></div><strong class="ax-weather-temp tabular-nums">${Math.round(Number(c.temperature_2m))}°C</strong><div class="ax-weather-stats"><span>Humidity <b class="tabular-nums">${escapeHtml(c.relative_humidity_2m)}%</b></span><span>Rainfall <b class="tabular-nums">${escapeHtml(c.precipitation)} mm</b></span><span>Wind <b class="tabular-nums">${escapeHtml(c.wind_speed_10m)} km/h</b></span></div></div></div><div class="ax-weather-forecast">${(d.time || []).map((day, i) => `<div><b>${escapeHtml(new Date(day + 'T12:00:00').toLocaleDateString(undefined,{weekday:'short'}))}</b><span class="tabular-nums">${escapeHtml(d.temperature_2m_max?.[i])}° / ${escapeHtml(d.temperature_2m_min?.[i])}°C</span><small class="tabular-nums">Rain ${escapeHtml(d.precipitation_sum?.[i])} mm</small></div>`).join('')}</div><p class="ws-card-subtitle">Weather indicators are informational and do not automatically trigger insurance claims or credit decisions.</p>`;
        } catch (error) { fail(error.message || 'Could not load live weather.'); }
      }, () => fail('Location permission was denied or unavailable. Allow location access in your browser to view live local weather.'), { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
    }

    function bindMainInteractions() {
      const root = elements.mainContent;
      if (!root) {
        return;
      }

      root.querySelectorAll('[data-jump-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentTab = btn.getAttribute('data-jump-tab');
          renderSidebar();
          renderMain();
        });
      });

      root.querySelectorAll('[data-scroll-privacy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = root.querySelector('#axp-privacy-section');
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      root.querySelectorAll('[data-inv-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          invoiceFilter = btn.getAttribute('data-inv-filter');
          renderMain();
        });
      });

      root.querySelectorAll('[data-bc-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          blockchainFilter = btn.getAttribute('data-bc-filter');
          renderMain();
        });
      });

      root.querySelectorAll('[data-copy-text]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const val = btn.getAttribute('data-copy-text');
          if (!val) return;
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(val);
              showToast('Copied value to clipboard.');
              return;
            }
          } catch {
            /* fallback to execCommand copy below */
          }
          try {
            const ta = document.createElement('textarea');
            ta.value = val;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            showToast('Copied value to clipboard.');
          } catch {
            showToast('Copy unavailable in this browser context.');
          }
        });
      });

      // Blockchain view interactions
      const refreshBcBtn = document.getElementById('ws-refresh-blockchain');
      if (refreshBcBtn) {
        refreshBcBtn.addEventListener('click', async () => {
          refreshBcBtn.disabled = true;
          refreshBcBtn.textContent = 'Refreshing...';
          try {
            await refreshBlockchainData();
            renderMain();
            showToast(`${shortChainLabel()} status and audit ledger refreshed.`);
          } catch (err) {
            showToast(err.message || 'Unable to refresh blockchain status.');
            renderMain();
          }
        });
      }

      root.querySelectorAll('[data-view-receipt]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const txHash = btn.getAttribute('data-view-receipt');
          const api = window.AgriSettleXAPI;
          if (!txHash || !api || !api.getToken()) {
            showToast('Sign in to inspect live EVM transaction receipts.');
            return;
          }
          const prevLabel = btn.textContent;
          btn.disabled = true;
          btn.textContent = '...';
          try {
            const { receipt } = await api.blockchainReceipt(txHash);
            openWsModal(
              receipt.isLocalDemo ? 'LOCAL BLOCKCHAIN DEMO · EVM Receipt' : 'EVM Transaction Receipt',
              shortHash(receipt.transactionHash, 12, 10),
              `
                <div class="ws-profile-rows">
                  <div><span>Network</span><strong>${escapeHtml(receipt.network)} (Chain ID ${escapeHtml(receipt.chainId)})</strong></div>
                  <div><span>Mode</span>${statusBadge(receipt.isLocalDemo ? 'LOCAL BLOCKCHAIN DEMO' : 'Testnet')}</div>
                  <div><span>Status</span>${statusBadge(receipt.statusLabel || 'Confirmed')}</div>
                  <div><span>Transaction Hash</span><span class="ws-mono-chip">${escapeHtml(receipt.transactionHash)}</span></div>
                  <div><span>Block Number</span><strong class="tabular-nums">${escapeHtml(receipt.blockNumber)}</strong></div>
                  <div><span>Block Hash</span><span class="ws-mono-chip">${escapeHtml(receipt.blockHash || '—')}</span></div>
                  <div><span>From (Signer)</span><span class="ws-mono-chip">${escapeHtml(receipt.from || '—')}</span></div>
                  <div><span>To (Contract)</span><span class="ws-mono-chip">${escapeHtml(receipt.to || receipt.contractAddress || '—')}</span></div>
                  <div><span>Gas Used</span><strong class="tabular-nums">${escapeHtml(receipt.gasUsed || '—')}</strong></div>
                  <div><span>EVM Logs Emitted</span><strong class="tabular-nums">${escapeHtml(receipt.logsCount ?? 0)}</strong></div>
                </div>
                <div class="modal-footer">
                  <button type="button" class="btn btn-sage" id="ws-modal-ok">Close</button>
                </div>
              `,
              (body) => {
                body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal);
              }
            );
          } catch (err) {
            const msg = String(err.message || 'Unable to retrieve transaction receipt.');
            if (isLocalChainMode() && /not found in the active local hardhat evm session/i.test(msg)) {
              openWsModal(
                'LOCAL BLOCKCHAIN DEMO · Historical Receipt Unavailable',
                shortHash(txHash, 12, 10),
                `
                  <div class="ws-chain-banner ws-chain-banner--warn">
                    <strong>Historical EVM Receipt Unavailable After Restart</strong>
                    <p class="ws-card-subtitle">${escapeHtml(msg)}</p>
                  </div>
                  <div class="ws-profile-rows">
                    <div><span>Persistent Cloud SQL</span>${statusBadge('Confirmed')} (Tx hash stored in ledger)</div>
                    <div><span>Current Local EVM</span><span>Use <strong>Verify On-Chain</strong> to verify current smart contract state</span></div>
                    <div><span>Historical EVM Receipt</span>${statusBadge('Not Found')} (Pre-restart Hardhat EVM memory reset)</div>
                    <div><span>Transaction Hash</span><span class="ws-mono-chip">${escapeHtml(txHash)}</span></div>
                  </div>
                  <div class="modal-footer">
                    <button type="button" class="btn btn-sage" id="ws-modal-ok">Close</button>
                  </div>
                `,
                (body) => {
                  body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal);
                }
              );
            } else {
              showToast(msg);
            }
          } finally {
            btn.disabled = false;
            btn.textContent = prevLabel;
          }
        });
      });

      const verifyFileInput = document.getElementById('ws-verify-file');
      if (verifyFileInput) {
        verifyFileInput.addEventListener('change', async () => {
          const file = verifyFileInput.files && verifyFileInput.files[0];
          const hashInput = document.getElementById('ws-verify-hash');
          if (!file || !hashInput) return;
          try {
            hashInput.value = await computeFileSha256(file);
            showToast(`Computed SHA-256 fingerprint for ${file.name}.`);
          } catch (err) {
            showToast(err.message || 'Failed to hash file.');
          }
        });
      }

      const verifyDocForm = document.getElementById('ws-verify-doc-form');
      if (verifyDocForm) {
        verifyDocForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const api = window.AgriSettleXAPI;
          const hashInput = document.getElementById('ws-verify-hash');
          const hash = (hashInput ? hashInput.value.trim() : '').toLowerCase();
          if (!/^0x[0-9a-f]{64}$/.test(hash)) {
            showToast('Enter a valid 0x + 64-character SHA-256 fingerprint.');
            return;
          }
          if (!api || !api.getToken()) {
            showToast('Sign in to run live on-chain verification.');
            return;
          }
          const btn = verifyDocForm.querySelector('button[type="submit"]');
          if (btn) {
            btn.disabled = true;
            btn.textContent = `Querying ${shortChainLabel()}...`;
          }
          try {
            const res = await api.verifyBlockchainDocument(hash);
            const layers = {
              dbLabel: res.recordedInDatabase ? 'Recorded' : 'None',
              evmLabel: res.verifiedOnChain ? 'Verified' : 'Not Found',
              receiptLabel: res.historicalReceiptAvailable
                ? 'Available'
                : res.recordedInDatabase
                  ? 'Unavailable (pre-restart session)'
                  : 'None',
            };
            if (res.verifiedOnChain) {
              verifyDocResult = {
                hash,
                verifiedOnChain: true,
                error: false,
                headline: `Verified On-Chain (${shortChainLabel()})`,
                badge: 'Verified',
                message: `Document SHA-256 fingerprint exists in AgriSettleXRegistry on ${shortChainLabel()}.`,
                anchor: res.anchor,
                layers,
              };
            } else {
              verifyDocResult = {
                hash,
                verifiedOnChain: false,
                error: false,
                headline: 'Not Found On-Chain',
                badge: 'Not Found',
                message: res.recordedInDatabase
                  ? 'Warning: A metadata row exists in Cloud SQL, but this fingerprint was NOT found on the active contract.'
                  : 'This document SHA-256 fingerprint was not found on the smart contract.',
                anchor: res.anchor,
                layers,
              };
            }
          } catch (err) {
            verifyDocResult = {
              hash,
              verifiedOnChain: false,
              error: true,
              headline: 'Verification Error',
              badge: 'Failed',
              message: err.message || 'Unable to reach smart contract for verification.',
              anchor: null,
            };
          }
          renderMain();
        });
      }

      const verifyEventForm = document.getElementById('ws-verify-event-form');
      if (verifyEventForm) {
        verifyEventForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const api = window.AgriSettleXAPI;
          const hashInput = document.getElementById('ws-verify-event-hash');
          const hash = (hashInput ? hashInput.value.trim() : '').toLowerCase();
          if (!/^0x[0-9a-f]{64}$/.test(hash)) {
            showToast('Enter a valid 0x + 64-character event fingerprint.');
            return;
          }
          if (!api || !api.getToken()) {
            showToast('Sign in to verify workflow events.');
            return;
          }
          const btn = verifyEventForm.querySelector('button[type="submit"]');
          if (btn) {
            btn.disabled = true;
              btn.textContent = `Querying ${shortChainLabel()}...`;
          }
          try {
            const res = await api.verifyBlockchainEvent(hash);
            const layers = {
              dbLabel: res.recordedInDatabase ? 'Recorded' : 'None',
              evmLabel: res.verifiedOnChain ? 'Verified' : 'Not Found',
              receiptLabel: res.historicalReceiptAvailable
                ? 'Available'
                : res.recordedInDatabase
                  ? 'Unavailable (pre-restart session)'
                  : 'None',
            };
            verifyEventResult = res.verifiedOnChain
              ? {
                  hash,
                  verifiedOnChain: true,
                  error: false,
                  headline: `Workflow Event Verified (${shortChainLabel()})`,
                  badge: 'Verified',
                  message: 'Canonical workflow event hash exists on AgriSettleXRegistry.',
                  event: res.event,
                  layers,
                }
              : {
                  hash,
                  verifiedOnChain: false,
                  error: false,
                  headline: 'Event Not Found On-Chain',
                  badge: 'Not Found',
                  message: res.recordedInDatabase
                    ? `Event exists in Cloud SQL DB log, but was NOT found on the active ${shortChainLabel()} smart contract.`
                    : 'No matching workflow event hash was found on-chain.',
                  event: res.event,
                  layers,
                };
          } catch (err) {
            verifyEventResult = {
              hash,
              verifiedOnChain: false,
              error: true,
              headline: 'Event Verification Error',
              badge: 'Failed',
              message: err.message || 'Unable to verify workflow event on-chain.',
              event: null,
            };
          }
          renderMain();
        });
      }

      root.querySelectorAll('[data-verify-row-hash]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const api = window.AgriSettleXAPI;
          const hash = String(btn.getAttribute('data-verify-row-hash') || '').toLowerCase();
          const kind = btn.getAttribute('data-verify-row-kind') || 'anchor';
          if (!api || !api.getToken() || !/^0x[0-9a-f]{64}$/.test(hash)) return;
          btn.disabled = true;
          btn.textContent = '...';
          try {
            if (kind === 'workflow_event') {
              const res = await api.verifyBlockchainEvent(hash);
              const layers = {
                dbLabel: res.recordedInDatabase ? 'Recorded' : 'None',
                evmLabel: res.verifiedOnChain ? 'Verified' : 'Not Found',
                receiptLabel: res.historicalReceiptAvailable
                  ? 'Available'
                  : res.recordedInDatabase
                    ? 'Unavailable (pre-restart session)'
                    : 'None',
              };
              verifyEventResult = res.verifiedOnChain
                ? {
                    hash,
                    verifiedOnChain: true,
                    error: false,
                    headline: `Workflow Event Verified (${shortChainLabel()})`,
                    badge: 'Verified',
                    message: 'Canonical workflow event hash exists on AgriSettleXRegistry.',
                    event: res.event,
                    layers,
                  }
                : {
                    hash,
                    verifiedOnChain: false,
                    error: false,
                    headline: 'Event Not Found On-Chain',
                    badge: 'Not Found',
                    message: res.recordedInDatabase
                      ? `Event exists in Cloud SQL DB log, but was NOT found on the active ${shortChainLabel()} smart contract.`
                      : 'No matching workflow event hash was found on-chain.',
                    event: res.event,
                    layers,
                  };
            } else {
              const res = await api.verifyBlockchainDocument(hash);
              const layers = {
                dbLabel: res.recordedInDatabase ? 'Recorded' : 'None',
                evmLabel: res.verifiedOnChain ? 'Verified' : 'Not Found',
                receiptLabel: res.historicalReceiptAvailable
                  ? 'Available'
                  : res.recordedInDatabase
                    ? 'Unavailable (pre-restart session)'
                    : 'None',
              };
              verifyDocResult = res.verifiedOnChain
                ? {
                    hash,
                    verifiedOnChain: true,
                    error: false,
                    headline: `Verified On-Chain (${shortChainLabel()})`,
                    badge: 'Verified',
                    message: `Document SHA-256 fingerprint exists in AgriSettleXRegistry on ${shortChainLabel()}.`,
                    anchor: res.anchor,
                    layers,
                  }
                : {
                    hash,
                    verifiedOnChain: false,
                    error: false,
                    headline: 'Not Found On-Chain',
                    badge: 'Not Found',
                    message: res.recordedInDatabase
                      ? 'Warning: A metadata row exists in Cloud SQL, but this fingerprint was NOT found on-chain.'
                      : 'This document SHA-256 fingerprint was not found on the smart contract.',
                    anchor: res.anchor,
                    layers,
                  };
            }
          } catch (err) {
            const failObj = {
              hash,
              verifiedOnChain: false,
              error: true,
              headline: 'Verification Error',
              badge: 'Failed',
              message: err.message || 'Unable to verify on-chain.',
            };
            if (kind === 'workflow_event') verifyEventResult = { ...failObj, event: null };
            else verifyDocResult = { ...failObj, anchor: null };
          }
          renderMain();
          showToast('Live on-chain verification updated.');
        });
      });

      const openRecordEventBtn = document.getElementById('ws-open-record-event');
      if (openRecordEventBtn) {
        openRecordEventBtn.addEventListener('click', () => {
          const api = window.AgriSettleXAPI;
          if (!api || !api.getToken()) {
            showToast('Sign in to record blockchain workflow events.');
            return;
          }
          openWsModal(
            'Workflow Attestation',
            'Record Workflow Event On-Chain',
            `
              <form class="ws-modal-form" id="ws-record-event-form">
                <div class="ws-form-row">
                  <div class="form-field">
                    <label class="form-label" for="ev-entity-type">Entity Type</label>
                    <select class="form-input" id="ev-entity-type">
                      <option value="agreement">agreement</option>
                      <option value="shipment">shipment</option>
                      <option value="invoice">invoice</option>
                      ${currentUser && currentUser.role === 'admin' ? '<option value="settlement_batch">settlement_batch</option><option value="dispute">dispute</option>' : ''}
                    </select>
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="ev-entity-id">Entity ID</label>
                    <input class="form-input" id="ev-entity-id" required placeholder="e.g. AGR-1 or INV-2026-101" />
                  </div>
                </div>
                <div class="form-field">
                  <label class="form-label" for="ev-type">Event Type</label>
                  <select class="form-input" id="ev-type"></select>
                </div>
                <div class="form-field">
                  <label class="form-label" for="ev-note">Attestation Note (hashed canonically, not stored raw on-chain)</label>
                  <input class="form-input" id="ev-note" placeholder="Inspection passed" />
                </div>
                <div id="ws-event-submit-feedback"></div>
                <div class="modal-footer">
                  <button type="button" class="btn btn-glass" id="ws-modal-cancel">Cancel</button>
                  <button type="submit" class="btn btn-sage" id="ws-event-submit-btn">Anchor Event On-Chain</button>
                </div>
              </form>
            `,
            (body) => {
              body.querySelector('#ws-modal-cancel').addEventListener('click', closeWsModal);
              // Event types valid per entity type (mirrors server/src/services/entity-access.js).
              const EVENT_TYPES_BY_ENTITY = {
                agreement: ['AGREEMENT_ACCEPTED', 'DELIVERY_CONFIRMED'],
                shipment: ['SHIPMENT_DISPATCHED', 'SHIPMENT_IN_TRANSIT', 'SHIPMENT_DELIVERED'],
                invoice: ['INVOICE_ACCEPTED', 'INVOICE_DISPUTED', 'INVOICE_REJECTED'],
                settlement_batch: ['SETTLEMENT_BATCH_CREATED', 'SETTLEMENT_APPROVED', 'SETTLEMENT_PARTICIPANT_APPROVED', 'SETTLEMENT_COMPLETED'],
                dispute: ['DISPUTE_RAISED', 'DISPUTE_RESOLVED'],
              };
              const evEntitySel = body.querySelector('#ev-entity-type');
              const evTypeSel = body.querySelector('#ev-type');
              const fillEventTypes = () => {
                evTypeSel.innerHTML = (EVENT_TYPES_BY_ENTITY[evEntitySel.value] || [])
                  .map((t) => `<option value="${t}">${t}</option>`)
                  .join('');
              };
              evEntitySel.addEventListener('change', fillEventTypes);
              fillEventTypes();
              body.querySelector('#ws-record-event-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const submitBtn = body.querySelector('#ws-event-submit-btn');
                const feedback = body.querySelector('#ws-event-submit-feedback');
                submitBtn.disabled = true;
                submitBtn.textContent = 'Awaiting Confirmation...';
                feedback.innerHTML = '';
                try {
                  const res = await api.recordBlockchainEvent({
                    entityType: body.querySelector('#ev-entity-type').value,
                    entityId: body.querySelector('#ev-entity-id').value.trim(),
                    eventType: body.querySelector('#ev-type').value,
                    details: { note: body.querySelector('#ev-note').value.trim() },
                  });
                  await refreshBlockchainData();
                  pushNotification('Blockchain Event', `Confirmed ${res.event.eventType} (${shortHash(res.event.transactionHash)}).`);
                  closeWsModal();
                  renderMain();
                  showToast(`Confirmed on ${shortChainLabel()}: ${shortHash(res.event.transactionHash)}`);
                } catch (err) {
                  await refreshBlockchainData().catch(() => {});
                  feedback.innerHTML = `<div class="ws-chain-banner ws-chain-banner--warn"><strong>Transaction Failed</strong><p class="ws-card-subtitle">${escapeHtml(err.message)}</p></div>`;
                  submitBtn.disabled = false;
                  submitBtn.textContent = 'Retry Anchor Event';
                }
              });
            }
          );
        });
      }

      // Invoice Private Upload + SHA-256 + Anchor Modal
      const openUploadInvoiceBtn = document.getElementById('ws-open-upload-invoice');
      if (openUploadInvoiceBtn) {
        openUploadInvoiceBtn.addEventListener('click', () => {
          const api = window.AgriSettleXAPI;
          if (!api || !api.getToken()) {
            showToast('Sign in with a Farmer or Admin demo account to upload private invoices.');
            return;
          }
          const agrOptions = state.agreements
            .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.id)} · ${escapeHtml(a.crop)} (${escapeHtml(a.buyer)})</option>`)
            .join('');
          openWsModal(
            `Private Invoice Storage + ${activeChainLabel()}`,
            'Upload Invoice & Anchor SHA-256',
            `
              <form class="ws-modal-form" id="ws-upload-invoice-form">
                <div class="ws-form-row">
                  <div class="form-field">
                    <label class="form-label" for="inv-up-agr">Purchase Agreement</label>
                    <select class="form-input" id="inv-up-agr" required>${agrOptions || '<option value="" disabled selected>No purchase agreements available</option>'}</select>
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="inv-up-number">Invoice Number</label>
                    <input class="form-input" id="inv-up-number" required value="INV-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900 + 100))}" />
                  </div>
                </div>
                <div class="ws-form-row">
                  <div class="form-field">
                    <label class="form-label" for="inv-up-amount">Amount (USD)</label>
                    <input class="form-input" id="inv-up-amount" type="number" min="1" step="0.01" required placeholder="12500" />
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="inv-up-due">Due Date</label>
                    <input class="form-input" id="inv-up-due" type="date" />
                  </div>
                </div>
                <div class="form-field">
                  <label class="form-label" for="inv-up-file">Invoice Document (PDF, PNG, JPG, TXT, CSV, JSON — kept private)</label>
                  <input class="form-input ws-file-input" id="inv-up-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.csv,.json" required />
                </div>
                <div class="form-field">
                  <label class="form-label">Client-Side SHA-256 Preview</label>
                  <div class="ws-mono-chip" id="inv-up-hash-preview">Select a file to compute SHA-256 fingerprint...</div>
                </div>
                <label class="checkbox-label">
                  <input type="checkbox" id="inv-up-auto-anchor" checked />
                  <span>Anchor SHA-256 fingerprint on ${escapeHtml(shortChainLabel())} immediately</span>
                </label>
                <div id="ws-upload-inv-feedback"></div>
                <div class="modal-footer">
                  <button type="button" class="btn btn-glass" id="ws-modal-cancel">Cancel</button>
                  <button type="submit" class="btn btn-sage" id="ws-upload-inv-submit">Upload Privately &amp; Anchor</button>
                </div>
              </form>
            `,
            (body) => {
              body.querySelector('#ws-modal-cancel').addEventListener('click', closeWsModal);
              const fileEl = body.querySelector('#inv-up-file');
              const previewEl = body.querySelector('#inv-up-hash-preview');
              const autoAnchorEl = body.querySelector('#inv-up-auto-anchor');
              const submitBtn = body.querySelector('#ws-upload-inv-submit');
              autoAnchorEl.addEventListener('change', () => {
                submitBtn.textContent = autoAnchorEl.checked ? 'Upload Privately & Anchor' : 'Upload Privately Only';
              });
              fileEl.addEventListener('change', async () => {
                const file = fileEl.files && fileEl.files[0];
                if (!file) return;
                try {
                  previewEl.textContent = await computeFileSha256(file);
                } catch {
                  previewEl.textContent = 'Hash will be computed on backend upload.';
                }
              });

              body.querySelector('#ws-upload-invoice-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const file = fileEl.files && fileEl.files[0];
                if (!file) return;
                const feedback = body.querySelector('#ws-upload-inv-feedback');
                const shouldAnchor = Boolean(autoAnchorEl?.checked);
                submitBtn.disabled = true;
                submitBtn.textContent = shouldAnchor ? 'Uploading & Waiting for Chain Confirmation...' : 'Uploading Privately...';
                feedback.innerHTML = '';

                const formData = new FormData();
                formData.append('document', file);
                formData.append('agreementId', body.querySelector('#inv-up-agr').value);
                formData.append('invoiceNumber', body.querySelector('#inv-up-number').value.trim());
                formData.append('amount', body.querySelector('#inv-up-amount').value);
                const due = body.querySelector('#inv-up-due').value;
                if (due) formData.append('dueDate', due);
                formData.append('autoAnchor', shouldAnchor ? 'true' : 'false');

                try {
                  const res = await api.uploadInvoice(formData);
                  await hydrateWorkspaceFromDatabase();
                  if (res.anchored && res.anchor?.transactionHash) {
                    pushNotification('Invoice Anchored', `${res.item.invoice_number} confirmed on ${shortChainLabel()} (${shortHash(res.anchor.transactionHash)}).`);
                    closeWsModal();
                    showToast(`Invoice uploaded & anchored: ${shortHash(res.anchor.transactionHash)}`);
                  } else {
                    feedback.innerHTML = `
                      <div class="ws-chain-banner ws-chain-banner--warn">
                        <strong>Invoice Stored Privately (${escapeHtml(formatStatusLabel(res.blockchainStatus))})</strong>
                        <p class="ws-card-subtitle">SHA-256: ${escapeHtml(shortHash(res.documentHash))}. Blockchain anchoring was not confirmed: ${escapeHtml(res.blockchainError || `Check ${shortChainLabel()} config.`)}</p>
                      </div>
                    `;
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Done';
                    submitBtn.type = 'button';
                    submitBtn.addEventListener('click', closeWsModal, { once: true });
                  }
                } catch (err) {
                  feedback.innerHTML = `<div class="ws-chain-banner ws-chain-banner--warn"><strong>Upload Blocked</strong><p class="ws-card-subtitle">${escapeHtml(err.message)}</p></div>`;
                  submitBtn.disabled = false;
                  submitBtn.textContent = 'Upload Privately & Anchor';
                }
              });
            }
          );
        });
      }

      // Add Crop Listing Modal (Farmer)
      [document.getElementById('ws-open-add-listing'), document.getElementById('ws-add-listing-inline')].forEach(
        (btn) => {
          if (!btn) {
            return;
          }
          btn.addEventListener('click', () => {
            openWsModal(
              'Crop Inventory',
              'Add Sample Crop Listing',
              `
                <form class="ws-modal-form" id="ws-add-crop-form">
                  <div class="form-field">
                    <label class="form-label" for="crop-name">Crop Name</label>
                    <input class="form-input" id="crop-name" required placeholder="e.g. Organic Mustard Seed" />
                  </div>
                  <div class="ws-form-row">
                    <div class="form-field">
                      <label class="form-label" for="crop-qty">Quantity (MT)</label>
                      <input class="form-input" id="crop-qty" type="number" min="1" required placeholder="25" />
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="crop-price">Expected Price ($/MT)</label>
                      <input class="form-input" id="crop-price" type="number" min="1" required placeholder="620" />
                    </div>
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="crop-grade">Quality Grade</label>
                    <input class="form-input" id="crop-grade" required placeholder="Grade A · 11.5% Moisture" />
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="crop-location">Location</label>
                    <input class="form-input" id="crop-location" required placeholder="Alwar, Rajasthan" />
                  </div>
                  <div class="modal-footer">
                    <button type="button" class="btn btn-glass" id="ws-modal-cancel">Cancel</button>
                    <button type="submit" class="btn btn-sage">Save Crop Listing</button>
                  </div>
                </form>
              `,
              (body) => {
                body.querySelector('#ws-modal-cancel').addEventListener('click', closeWsModal);
                body.querySelector('#ws-add-crop-form').addEventListener('submit', async (e) => {
                  e.preventDefault();
                  const crop = body.querySelector('#crop-name').value.trim();
                  const quantity = Number(body.querySelector('#crop-qty').value);
                  const pricePerMt = Number(body.querySelector('#crop-price').value);
                  const grade = body.querySelector('#crop-grade').value.trim();
                  const location = body.querySelector('#crop-location').value.trim();
                  if (!crop || quantity <= 0 || pricePerMt <= 0 || !grade || !location) {
                    return;
                  }
                  const api = window.AgriSettleXAPI;
                  if (api && api.getToken()) {
                    const submitBtn = body.querySelector('button[type="submit"]');
                    if (submitBtn) {
                      submitBtn.disabled = true;
                      submitBtn.textContent = 'Saving...';
                    }
                    try {
                      const created = await api.createListing({
                        cropName: crop,
                        quantity,
                        expectedPrice: pricePerMt,
                        location,
                      });
                      await hydrateWorkspaceFromDatabase();
                      const createdId = `CRP-${created.item?.listing_id || ''}`;
                      pushNotification('Crop Listing', `Published ${createdId}: ${crop} (${quantity} MT).`);
                      closeWsModal();
                      showToast(`Crop listing ${createdId} saved to database.`);
                      return;
                    } catch (err) {
                      showToast(err.message || 'Unable to save crop listing.');
                      if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Save Crop Listing';
                      }
                      return;
                    }
                  }
                  const newId = 'CRP-' + (405 + state.cropListings.length);
                  state.cropListings.unshift({
                    id: newId,
                    crop,
                    quantity,
                    unit: 'MT',
                    grade,
                    location,
                    pricePerMt,
                    farmer: currentUser.name,
                    status: 'Active',
                  });
                  pushNotification('Crop Listing', `Added new lot ${newId}: ${crop} (${quantity} MT).`);
                  closeWsModal();
                  renderMain();
                  showToast(`Crop listing ${newId} added.`);
                });
              }
            );
          });
        }
      );

      // View Financial Passport Modal
      [document.getElementById('ws-open-passport-btn'), document.getElementById('ws-open-passport-card')].forEach(
        (btn) => {
          if (!btn) {
            return;
          }
          btn.addEventListener('click', () => {
            const acceptedCount = state.invoices.filter((i) => i.buyerAccepted || String(i.status || '').toLowerCase() === 'paid').length;
            const settledVol = state.invoices
              .filter((i) => i.buyerAccepted || i.status === 'Paid' || String(i.blockchainStatus).toLowerCase() === 'confirmed')
              .reduce((sum, i) => sum + Number(i.amount || 0), 0);
            const portraitUrl = getUserPortrait(currentUser.role);
            openWsModal(
              'Verified Reputation',
              'Farmer Financial Passport',
              `
                <div class="axp-modal-cover">
                  <img
                    src="/src/assets/images/passport_field_cover_1798097740171.jpg"
                    alt=""
                    class="axp-modal-cover-bg"
                    aria-hidden="true"
                    referrerpolicy="no-referrer"
                  />
                  <div class="axp-modal-cover-scrim" aria-hidden="true"></div>
                  <div class="axp-modal-cover-inner">
                    ${
                      portraitUrl
                        ? `<img src="${portraitUrl}" alt="Portrait of ${escapeHtml(currentUser.name)}" class="axp-modal-avatar" referrerpolicy="no-referrer" onerror="this.style.display='none'" />`
                        : ''
                    }
                    <div>
                      <small>AgriSettleX Digital Identity</small>
                      <strong>${escapeHtml(currentUser.name)}</strong>
                    </div>
                  </div>
                </div>
                <p class="modal-description">Portable trade record showing verified harvest deliveries and invoice settlement history.</p>
                <div class="ws-passport-summary">
                  <div><span class="ws-kpi-label">Active Agreements</span><strong class="tabular-nums">${state.agreements.length} Trades</strong></div>
                  <div><span class="ws-kpi-label">Accepted Invoices</span><strong class="tabular-nums">${acceptedCount}</strong></div>
                  <div><span class="ws-kpi-label">Verified Volume</span><strong class="tabular-nums">${formatCurrency(settledVol)}</strong></div>
                </div>
                <div class="modal-footer">
                  <button type="button" class="btn btn-glass" id="ws-modal-ok">Close</button>
                  <button type="button" class="btn btn-sage" id="ws-modal-full-passport">Open Full Passport &rarr;</button>
                </div>
              `,
              (body) => {
                body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal);
                body.querySelector('#ws-modal-full-passport')?.addEventListener('click', () => {
                  closeWsModal();
                  currentTab = 'passport';
                  renderSidebar();
                  renderMain();
                });
              }
            );
          });
        }
      );

      // View Crop Details
      root.querySelectorAll('[data-view-crop]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-view-crop');
          const crop = state.cropListings.find((c) => c.id === id);
          if (!crop) {
            return;
          }
          openWsModal(
            'Crop Lot Record',
            `${crop.id} · ${crop.crop}`,
            `
              <div class="ws-modal-crop-media">
                <img
                  src="${escapeHtml(getCropImage(crop.crop))}"
                  alt="${escapeHtml(crop.crop)}"
                  class="ws-modal-crop-photo"
                  referrerpolicy="no-referrer"
                  onerror="this.style.display='none'"
                />
              </div>
              <div class="ws-profile-rows">
                <div><span>Producer</span><strong>${escapeHtml(crop.farmer)}</strong></div>
                <div><span>Quantity</span><strong class="tabular-nums">${crop.quantity} ${escapeHtml(crop.unit)}</strong></div>
                <div><span>Quality Grade</span><strong>${escapeHtml(crop.grade)}</strong></div>
                <div><span>Location</span><strong>${escapeHtml(crop.location)}</strong></div>
                <div><span>Expected Price</span><strong class="tabular-nums">${formatCurrency(crop.pricePerMt)} / ${escapeHtml(crop.unit)}</strong></div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-sage" id="ws-modal-ok">Close</button>
              </div>
            `,
            (body) => body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal)
          );
        });
      });

      // Buyer: Create Purchase Order
      root.querySelectorAll('[data-create-po]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-create-po');
          const crop = state.cropListings.find((c) => c.id === id);
          if (!crop) {
            return;
          }
          openWsModal(
            'Procurement',
            `Create Purchase Order · ${crop.crop}`,
            `
              <form class="ws-modal-form" id="ws-po-form">
                <p class="modal-description">Farmer: <strong>${escapeHtml(crop.farmer)}</strong> · Available: ${crop.quantity} MT at ${formatCurrency(crop.pricePerMt)}/MT</p>
                <div class="form-field">
                  <label class="form-label" for="po-qty">Order Quantity (MT)</label>
                  <input class="form-input" id="po-qty" type="number" min="1" max="${crop.quantity}" value="${crop.quantity}" required />
                </div>
                <div class="modal-footer">
                  <button type="button" class="btn btn-glass" id="ws-modal-cancel">Cancel</button>
                  <button type="submit" class="btn btn-sage">Issue Purchase Order</button>
                </div>
              </form>
            `,
            (body) => {
              body.querySelector('#ws-modal-cancel').addEventListener('click', closeWsModal);
              body.querySelector('#ws-po-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const qty = Number(body.querySelector('#po-qty').value);
                if (qty <= 0) {
                  return;
                }
                const api = window.AgriSettleXAPI;
                if (api && api.getToken()) {
                  const submitBtn = body.querySelector('button[type="submit"]');
                  if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'Creating Agreement...';
                  }
                  try {
                    const res = await api.createAgreement({
                      listingId: crop.dbId || crop.id,
                      quantity: qty,
                    });
                    await hydrateWorkspaceFromDatabase();
                    const newAgrId = `AGR-${res.item?.agreement_id || ''}`;
                    pushNotification(
                      'New Purchase Order',
                      res.blockchainEvent?.transactionHash
                        ? `${newAgrId} created & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                        : `${newAgrId} created for ${qty} MT of ${crop.crop}.`
                    );
                    closeWsModal();
                    showToast(
                      res.blockchainEvent?.transactionHash
                        ? `${newAgrId} created & anchored (${shortChainLabel()}).`
                        : `${newAgrId} saved (${res.blockchainError || 'blockchain not configured'}).`
                    );
                    return;
                  } catch (err) {
                    showToast(err.message || 'Unable to create purchase order.');
                    if (submitBtn) {
                      submitBtn.disabled = false;
                      submitBtn.textContent = 'Issue Purchase Order';
                    }
                    return;
                  }
                }
                const newAgrId = 'AGR-' + (884 + state.agreements.length);
                state.agreements.unshift({
                  id: newAgrId,
                  crop: crop.crop,
                  farmer: crop.farmer,
                  buyer: currentUser.name,
                  quantity: qty,
                  expectedQty: qty,
                  receivedQty: qty,
                  priceTotal: qty * crop.pricePerMt,
                  status: 'Approved',
                  deliveryStatus: 'Pending Verification',
                  deliveryConfirmed: false,
                });
                pushNotification('New Purchase Order', `Issued ${newAgrId} for ${qty} MT of ${crop.crop}.`);
                closeWsModal();
                renderMain();
                showToast(`Purchase Order ${newAgrId} created.`);
              });
            }
          );
        });
      });

      // Accept Purchase Agreement (with backend & blockchain event)
      root.querySelectorAll('[data-accept-agreement]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-accept-agreement');
          const agr = state.agreements.find((a) => a.id === id);
          if (!agr) return;
          const api = window.AgriSettleXAPI;
          if (api && api.getToken()) {
            btn.disabled = true;
            btn.textContent = 'Anchoring...';
            try {
              const res = await api.acceptAgreement(agr.dbId || agr.id);
              agr.status = 'Approved';
              await refreshBlockchainData();
              pushNotification(
                'Agreement Accepted',
                res.blockchainEvent?.transactionHash
                  ? `${agr.id} accepted & recorded on-chain (${shortHash(res.blockchainEvent.transactionHash)}).`
                  : `${agr.id} accepted (${res.blockchainError || 'chain event pending'}).`
              );
              renderMain();
              showToast(
                res.blockchainEvent?.transactionHash
                  ? `${agr.id} accepted & anchored (${shortChainLabel()}).`
                  : `${agr.id} saved (${res.blockchainError || 'blockchain not configured'}).`
              );
              return;
            } catch (err) {
              showToast(err.message || 'Unable to accept agreement.');
              renderMain();
              return;
            }
          }
          agr.status = 'Approved';
          pushNotification('Agreement Accepted', `Agreement ${agr.id} accepted in offline preview.`);
          renderMain();
          showToast(`Agreement ${agr.id} accepted.`);
        });
      });

      // Buyer: Confirm Delivery & Report Discrepancy
      root.querySelectorAll('[data-confirm-delivery]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-confirm-delivery');
          const agr = state.agreements.find((a) => a.id === id);
          if (!agr) return;
          const api = window.AgriSettleXAPI;
          if (api && api.getToken()) {
            btn.disabled = true;
            btn.textContent = 'Anchoring...';
            try {
              const res = await api.confirmAgreementDelivery(agr.dbId || agr.id);
              agr.deliveryConfirmed = true;
              agr.deliveryStatus = 'Delivered';
              await refreshBlockchainData();
              pushNotification('Delivery Confirmation', `Delivery confirmed for ${agr.id}.`);
              renderMain();
              showToast(
                res.blockchainEvent?.transactionHash
                  ? `Delivery confirmed & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                  : `Delivery confirmed (${res.blockchainError || 'blockchain not configured'}).`
              );
              return;
            } catch (err) {
              showToast(err.message || 'Unable to confirm delivery.');
              renderMain();
              return;
            }
          }
          agr.deliveryConfirmed = true;
          agr.deliveryStatus = 'Delivered';
          pushNotification('Delivery Confirmation', `Delivery confirmed for ${agr.id} (${agr.crop}).`);
          renderMain();
          showToast(`Delivery confirmed for ${agr.id}.`);
        });
      });

      root.querySelectorAll('[data-report-discrepancy]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-report-discrepancy');
          const agr = state.agreements.find((a) => a.id === id);
          if (!agr) return;
          const summary = `Buyer reported quantity/grade variance on ${agr.crop} (${agr.receivedQty}/${agr.expectedQty} MT).`;
          const api = window.AgriSettleXAPI;
          if (api && api.getToken()) {
            try {
              const res = await api.createDispute({
                entityType: 'agreement',
                entityId: agr.id,
                category: 'Dispute Update',
                description: summary,
              });
              await hydrateWorkspaceFromDatabase();
              pushNotification('Dispute Update', `Discrepancy logged on ${agr.id}.`);
              showToast(
                res.blockchainEvent?.transactionHash
                  ? `Dispute recorded & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                  : `Dispute saved (${res.blockchainError || 'blockchain not configured'}).`
              );
              return;
            } catch (err) {
              showToast(err.message || 'Failed to record discrepancy.');
              return;
            }
          }
          agr.deliveryStatus = 'Disputed';
          state.disputeVault.unshift({
            id: 'EVD-' + (10 + state.disputeVault.length),
            timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
            category: 'Dispute Update',
            ref: agr.id,
            summary,
            status: 'Disputed',
          });
          pushNotification('Dispute Update', `Discrepancy logged on ${agr.id}.`);
          renderMain();
          showToast(`Discrepancy recorded in Evidence Vault for ${agr.id}.`);
        });
      });

      // Farmer/Admin: Anchor existing invoice on-chain
      root.querySelectorAll('[data-anchor-invoice]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-anchor-invoice');
          const inv = state.invoices.find((i) => i.id === id);
          const api = window.AgriSettleXAPI;
          if (!inv || !api || !api.getToken()) return;
          btn.disabled = true;
          btn.textContent = 'Anchoring...';
          try {
            const res = await api.anchorDocument({
              entityType: 'invoice',
              entityId: inv.id,
              documentHash: inv.hash,
            });
            await hydrateWorkspaceFromDatabase();
            pushNotification('Invoice Anchored', `${inv.id} confirmed on ${shortChainLabel()} (${shortHash(res.anchor.transactionHash)}).`);
            showToast(`Anchored ${inv.id}: ${shortHash(res.anchor.transactionHash)}`);
          } catch (err) {
            await hydrateWorkspaceFromDatabase().catch(() => {});
            showToast(err.message || 'Anchoring failed.');
          }
        });
      });

      // Buyer: Approve / Dispute Invoice
      root.querySelectorAll('[data-approve-invoice]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-approve-invoice');
          const inv = state.invoices.find((i) => i.id === id);
          if (!inv) return;
          const api = window.AgriSettleXAPI;
          if (api && api.getToken()) {
            btn.disabled = true;
            btn.textContent = 'Anchoring...';
            try {
              const res = await api.reviewInvoice(inv.dbId || inv.id, { decision: 'accepted' });
              inv.status = 'Accepted';
              inv.buyerAccepted = true;
              await refreshBlockchainData();
              pushNotification('Invoice Approval', `Invoice ${inv.id} approved.`);
              renderMain();
              showToast(
                res.blockchainEvent?.transactionHash
                  ? `Invoice ${inv.id} accepted & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                  : `Invoice ${inv.id} accepted (${res.blockchainError || 'blockchain not configured'}).`
              );
              return;
            } catch (err) {
              showToast(err.message || 'Unable to approve invoice.');
              renderMain();
              return;
            }
          }
          inv.status = 'Accepted';
          inv.buyerAccepted = true;
          pushNotification('Invoice Approval', `Invoice ${inv.id} approved for ${formatCurrency(inv.amount)}.`);
          renderMain();
          showToast(`Invoice ${inv.id} approved.`);
        });
      });

      root.querySelectorAll('[data-dispute-invoice]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-dispute-invoice');
          const inv = state.invoices.find((i) => i.id === id);
          if (!inv) return;
          openConfirmModal({
            kicker: 'Invoice Dispute',
            title: `Flag ${inv.id} as Disputed?`,
            message: 'This pauses settlement review for the invoice and records a dispute event in the audit trail.',
            meta: `${inv.id} · ${inv.buyer} · ${formatCurrency(inv.amount)}`,
            confirmLabel: 'Confirm Dispute',
            tone: 'danger',
            onConfirm: async () => {
              const api = window.AgriSettleXAPI;
              if (api && api.getToken()) {
                btn.disabled = true;
                btn.textContent = 'Recording...';
                try {
                  const res = await api.reviewInvoice(inv.dbId || inv.id, { decision: 'disputed' });
                  inv.status = 'Disputed';
                  inv.buyerAccepted = false;
                  await refreshBlockchainData();
                  pushNotification('Dispute Update', `Invoice ${inv.id} disputed.`);
                  renderMain();
                  showToast(
                    res.blockchainEvent?.transactionHash
                      ? `Invoice ${inv.id} disputed & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                      : `Invoice ${inv.id} disputed (${res.blockchainError || 'blockchain not configured'}).`
                  );
                  return;
                } catch (err) {
                  showToast(err.message || 'Unable to dispute invoice.');
                  renderMain();
                  return;
                }
              }
              inv.status = 'Disputed';
              inv.buyerAccepted = false;
              pushNotification('Dispute Update', `Invoice ${inv.id} marked as Disputed.`);
              renderMain();
              showToast(`Invoice ${inv.id} flagged as Disputed.`);
            },
          });
        });
      });

      // View Invoice Details (includes private download, anchor & live verify)
      root.querySelectorAll('[data-view-invoice]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-view-invoice');
          const inv = state.invoices.find((i) => i.id === id);
          if (!inv) return;
          const explorerBase = isLocalChainMode(inv.chainId) ? null : state.blockchainStatus?.explorer || null;
          const api = window.AgriSettleXAPI;
          const hasToken = Boolean(api && api.getToken());
          const hasValidHash = Boolean(inv.hash && /^0x[0-9a-fA-F]{64}$/.test(inv.hash));
          openWsModal(
            `Invoice Record & On-Chain Proof (${shortChainLabel()})`,
            inv.id,
            `
              <div class="ws-profile-rows">
                <div><span>Network</span><strong>${escapeHtml(activeChainLabel())}</strong></div>
                <div><span>Agreement</span><strong>${escapeHtml(inv.agreementId)}</strong></div>
                <div><span>Farmer</span><strong>${escapeHtml(inv.farmer)}</strong></div>
                <div><span>Buyer</span><strong>${escapeHtml(inv.buyer)}</strong></div>
                <div><span>Amount</span><strong>${formatCurrency(inv.amount)}</strong></div>
                <div><span>Due Date</span><strong>${escapeHtml(inv.dueDate || '—')}</strong></div>
                <div><span>Invoice Status</span>${statusBadge(inv.status)}</div>
                <div><span>Blockchain Status</span>${statusBadge(inv.blockchainStatus || 'Not Anchored')}</div>
                <div><span>SHA-256 Fingerprint</span><span class="ws-mono-chip">${escapeHtml(inv.hash || 'Not computed yet')}</span></div>
                <div><span>Tx Hash</span><span>${inv.txHash ? `<span class="ws-mono-chip">${escapeHtml(inv.txHash)}</span> ${explorerTxLink(inv.txHash, explorerBase, inv.chainId)}` : 'Not anchored yet'}</span></div>
                <div><span>Block Number</span><strong>${inv.blockNumber ?? '—'}</strong></div>
              </div>
              <div id="ws-inv-modal-verify"></div>
              <div class="modal-footer">
                ${inv.hasFile && hasToken ? `<button type="button" class="btn btn-glass" id="ws-inv-download-btn">Download Private File</button>` : ''}
                ${hasValidHash && hasToken && (!inv.txHash || inv.blockchainStatus === 'Failed') ? `<button type="button" class="btn btn-sage" id="ws-inv-anchor-btn">Anchor On-Chain</button>` : ''}
                ${hasValidHash && hasToken ? `<button type="button" class="btn btn-glass" id="ws-inv-verify-btn">Verify On-Chain</button>` : ''}
                <button type="button" class="btn btn-sage" id="ws-modal-ok">Close</button>
              </div>
            `,
            (body) => {
              body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal);
              const dlBtn = body.querySelector('#ws-inv-download-btn');
              if (dlBtn) {
                dlBtn.addEventListener('click', async () => {
                  try {
                    const blob = await api.downloadInvoiceDocument(inv.dbId || inv.id);
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = inv.originalFileName || `${inv.id}-document`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                  } catch (err) {
                    showToast(err.message || 'Unable to download private file.');
                  }
                });
              }
              const anchorBtn = body.querySelector('#ws-inv-anchor-btn');
              if (anchorBtn) {
                anchorBtn.addEventListener('click', async () => {
                  anchorBtn.disabled = true;
                  anchorBtn.textContent = 'Awaiting Confirmation...';
                  try {
                    const res = await api.anchorDocument({ entityType: 'invoice', entityId: inv.id, documentHash: inv.hash });
                    await hydrateWorkspaceFromDatabase();
                    closeWsModal();
                    showToast(`Confirmed on ${shortChainLabel()}: ${shortHash(res.anchor.transactionHash)}`);
                  } catch (err) {
                    body.querySelector('#ws-inv-modal-verify').innerHTML =
                      `<div class="ws-chain-banner ws-chain-banner--warn"><strong>Anchoring Failed</strong><p class="ws-card-subtitle">${escapeHtml(err.message)}</p></div>`;
                    anchorBtn.disabled = false;
                    anchorBtn.textContent = 'Retry Anchor';
                  }
                });
              }
              const verBtn = body.querySelector('#ws-inv-verify-btn');
              if (verBtn) {
                verBtn.addEventListener('click', async () => {
                  verBtn.disabled = true;
                  verBtn.textContent = 'Verifying...';
                  const box = body.querySelector('#ws-inv-modal-verify');
                  try {
                    const res = await api.verifyBlockchainDocument(inv.hash);
                    const receiptNote = res.historicalReceiptAvailable
                      ? 'Historical EVM receipt available in current session.'
                      : res.recordedInDatabase
                        ? 'Historical EVM receipt unavailable (pre-restart session), while Cloud SQL & current Local EVM remain verified.'
                        : '';
                    box.innerHTML = res.verifiedOnChain
                      ? `<div class="ws-chain-banner ws-chain-banner--ok"><strong>Verified (${escapeHtml(shortChainLabel())})</strong><p class="ws-card-subtitle">Cloud SQL: ${res.recordedInDatabase ? 'Recorded' : 'None'} · Local EVM: Verified · ${escapeHtml(receiptNote)} ${explorerTxLink(res.anchor?.transaction_hash, explorerBase, res.anchor?.chain_id)}</p></div>`
                      : `<div class="ws-chain-banner ws-chain-banner--warn"><strong>Not Found On-Chain</strong><p class="ws-card-subtitle">${res.recordedInDatabase ? 'Metadata exists in Cloud SQL DB only; fingerprint is NOT anchored on-chain.' : 'Fingerprint not found in smart contract.'}</p></div>`;
                  } catch (err) {
                    box.innerHTML = `<div class="ws-chain-banner ws-chain-banner--warn"><strong>Verification Error</strong><p class="ws-card-subtitle">${escapeHtml(err.message)}</p></div>`;
                  }
                  verBtn.disabled = false;
                  verBtn.textContent = 'Verify On-Chain';
                });
              }
            }
          );
        });
      });

      // Transporter / Warehouse Shipment updates & Receipt entry
      root.querySelectorAll('[data-shipment-select]').forEach((select) => {
        select.addEventListener('change', async () => {
          const id = select.getAttribute('data-shipment-select');
          const shp = state.shipments.find((s) => s.id === id);
          if (!shp) return;
          const nextStatus = select.value;
          const api = window.AgriSettleXAPI;
          if (api && api.getToken()) {
            try {
              const res = await api.updateShipmentStatus(shp.dbId || shp.id, nextStatus);
              shp.status = nextStatus;
              if (nextStatus === 'Delivered') shp.confirmed = true;
              await refreshBlockchainData();
              pushNotification('Shipment Update', `Shipment ${shp.id} updated to ${shp.status}.`);
              renderMain();
              showToast(
                res.blockchainEvent?.transactionHash
                  ? `Shipment ${shp.id} updated & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                  : `Shipment ${shp.id}: ${shp.status} (${res.blockchainError || 'blockchain not configured'}).`
              );
              return;
            } catch (err) {
              showToast(err.message || 'Unable to update shipment.');
              renderMain();
              return;
            }
          }
          shp.status = nextStatus;
          pushNotification('Shipment Update', `Shipment ${shp.id} updated to ${shp.status}.`);
          renderMain();
          showToast(`Shipment ${shp.id} status: ${shp.status}`);
        });
      });

      root.querySelectorAll('[data-confirm-shipment]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-confirm-shipment');
          const shp = state.shipments.find((s) => s.id === id);
          if (!shp) return;
          const api = window.AgriSettleXAPI;
          if (api && api.getToken()) {
            btn.disabled = true;
            btn.textContent = 'Anchoring...';
            try {
              const res = await api.updateShipmentStatus(shp.dbId || shp.id, 'delivered');
              shp.status = 'Delivered';
              shp.confirmed = true;
              await refreshBlockchainData();
              pushNotification('Delivery Confirmation', `Shipment ${shp.id} delivery confirmed.`);
              renderMain();
              showToast(
                res.blockchainEvent?.transactionHash
                  ? `Shipment ${shp.id} delivered & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                  : `Shipment ${shp.id} delivered (${res.blockchainError || 'blockchain not configured'}).`
              );
              return;
            } catch (err) {
              showToast(err.message || 'Unable to confirm shipment delivery.');
              renderMain();
              return;
            }
          }
          shp.status = 'Delivered';
          shp.confirmed = true;
          pushNotification('Delivery Confirmation', `Shipment ${shp.id} delivery confirmed.`);
          renderMain();
          showToast(`Shipment ${shp.id} confirmed delivered.`);
        });
      });

      [document.getElementById('ws-open-add-whr'), document.getElementById('ws-add-whr-inline')].forEach((btn) => {
        if (!btn) {
          return;
        }
        btn.addEventListener('click', () => {
          openWsModal(
            'Warehouse Custody',
            'Add Sample Warehouse Receipt',
            `
              <form class="ws-modal-form" id="ws-whr-form">
                <div class="form-field">
                  <label class="form-label" for="whr-crop">Crop Name</label>
                  <input class="form-input" id="whr-crop" required placeholder="e.g. Yellow Soybean" />
                </div>
                <div class="ws-form-row">
                  <div class="form-field">
                    <label class="form-label" for="whr-qty">Received Qty (MT)</label>
                    <input class="form-input" id="whr-qty" required placeholder="35.0 MT" />
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="whr-moisture">Moisture Reading</label>
                    <input class="form-input" id="whr-moisture" required placeholder="11.1%" />
                  </div>
                </div>
                <div class="modal-footer">
                  <button type="button" class="btn btn-glass" id="ws-modal-cancel">Cancel</button>
                  <button type="submit" class="btn btn-sage">Record Receipt</button>
                </div>
              </form>
            `,
            (body) => {
              body.querySelector('#ws-modal-cancel').addEventListener('click', closeWsModal);
              body.querySelector('#ws-whr-form').addEventListener('submit', (e) => {
                e.preventDefault();
                const crop = body.querySelector('#whr-crop').value.trim();
                const quantity = body.querySelector('#whr-qty').value.trim();
                const moisture = body.querySelector('#whr-moisture').value.trim();
                if (!crop || !quantity || !moisture) {
                  return;
                }
                const receiptId = 'WHR-' + (9014 + state.warehouseReceipts.length);
                state.warehouseReceipts.unshift({
                  receiptId,
                  crop,
                  lotId: 'CRP-403',
                  quantity,
                  moisture,
                  recordedAt: '2026-11-27 12:05',
                  status: 'Verified',
                });
                closeWsModal();
                renderMain();
                showToast(`Warehouse receipt ${receiptId} added.`);
              });
            }
          );
        });
      });

      // Smart Settlement: Backend-connected Obligations, Netting & Batches
      root.querySelectorAll('[data-dismiss-stl-feedback]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.settlementFeedback = null;
          renderMain();
        });
      });

      const currSelect = document.getElementById('ws-stl-currency-select');
      if (currSelect) {
        currSelect.addEventListener('change', async () => {
          state.settlementCurrency = currSelect.value;
          await refreshSettlementData();
          renderMain();
        });
      }

      const statusFilterEl = document.getElementById('ws-obl-status-filter');
      if (statusFilterEl) {
        statusFilterEl.addEventListener('change', () => {
          state.settlementStatusFilter = statusFilterEl.value;
          renderMain();
        });
      }

      const recalcBtn = document.getElementById('ws-stl-recalc-btn');
      if (recalcBtn) {
        recalcBtn.addEventListener('click', async () => {
          state.settlementLoading = true;
          renderMain();
          try {
            await refreshSettlementData();
            state.settlementFeedback = {
              tone: 'info',
              message: `Circular netting recalculated from verified ${state.settlementCurrency || 'INR'} obligations.`,
            };
          } catch (err) {
            state.settlementFeedback = { tone: 'error', message: err.message || 'Unable to recalculate netting.' };
          } finally {
            state.settlementLoading = false;
            renderMain();
          }
        });
      }

      const oblAmountInput = document.getElementById('obl-amount');
      const oblCurrencyInput = document.getElementById('obl-currency');
      const oblPreviewEl = document.getElementById('obl-amount-preview');
      const updateAmountPreview = () => {
        if (!oblAmountInput || !oblPreviewEl) return;
        const val = Number(oblAmountInput.value);
        const cur = oblCurrencyInput ? oblCurrencyInput.value : state.settlementCurrency || 'INR';
        oblPreviewEl.textContent = formatInr(Number.isFinite(val) && val > 0 ? val : 0, cur);
      };
      if (oblAmountInput) oblAmountInput.addEventListener('input', updateAmountPreview);
      if (oblCurrencyInput) oblCurrencyInput.addEventListener('change', updateAmountPreview);

      const oblForm = document.getElementById('ws-add-obligation-form');
      if (oblForm) {
        const setErr = (id, msg) => {
          const el = document.getElementById(id);
          if (!el) return;
          el.textContent = msg || '';
          el.hidden = !msg;
        };
        ['obl-debtor', 'obl-creditor', 'obl-amount', 'obl-due-date'].forEach((fid) => {
          const inp = document.getElementById(fid);
          if (inp) {
            inp.addEventListener('input', () => {
              setErr(fid.replace('obl-', 'obl-err-').replace('due-date', 'due'), '');
            });
            inp.addEventListener('change', () => {
              setErr(fid.replace('obl-', 'obl-err-').replace('due-date', 'due'), '');
            });
          }
        });

        oblForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const debtorId = Number(document.getElementById('obl-debtor')?.value || 0);
          const creditorId = Number(document.getElementById('obl-creditor')?.value || 0);
          const obligationType = document.getElementById('obl-type')?.value || 'invoice_payable';
          const currency = document.getElementById('obl-currency')?.value || 'INR';
          const rawAmount = document.getElementById('obl-amount')?.value || '';
          const amount = Number(rawAmount);
          const dueDate = (document.getElementById('obl-due-date')?.value || '').trim();
          const referenceCode = (document.getElementById('obl-ref')?.value || '').trim();
          const notes = (document.getElementById('obl-notes')?.value || '').trim();
          const autoVerify = Boolean(document.getElementById('obl-auto-verify')?.checked);

          setErr('obl-err-debtor', '');
          setErr('obl-err-creditor', '');
          setErr('obl-err-amount', '');
          setErr('obl-err-due', '');

          let hasError = false;
          if (!debtorId) {
            setErr('obl-err-debtor', 'Please select a debtor participant.');
            hasError = true;
          }
          if (!creditorId) {
            setErr('obl-err-creditor', 'Please select a creditor participant.');
            hasError = true;
          } else if (debtorId && debtorId === creditorId) {
            setErr('obl-err-creditor', 'Debtor and creditor must be two different participants.');
            hasError = true;
          }
          if (!rawAmount || !Number.isFinite(amount) || amount <= 0) {
            setErr('obl-err-amount', 'Enter a valid amount greater than 0.');
            hasError = true;
          } else if (!/^\d+(?:\.\d{1,2})?$/.test(String(rawAmount).trim())) {
            setErr('obl-err-amount', 'Amount may have at most 2 decimal places.');
            hasError = true;
          }
          if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
            setErr('obl-err-due', 'Select a valid due date.');
            hasError = true;
          }
          if (hasError) return;

          const api = window.AgriSettleXAPI;
          if (!api || !api.getToken()) {
            state.settlementFeedback = {
              tone: 'error',
              message: 'Please sign in to save financial obligations to the database.',
            };
            renderMain();
            return;
          }

          const submitBtn = document.getElementById('obl-submit-btn');
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Saving...';
          }
          try {
            const res = await api.createObligation({
              debtorId,
              creditorId,
              amount,
              currency,
              obligationType,
              dueDate: dueDate || undefined,
              referenceCode: referenceCode || undefined,
              notes: notes || undefined,
              autoVerify,
            });
            state.settlementCurrency = currency;
            await refreshSettlementData();
            state.settlementFeedback = {
              tone: 'success',
              message: res.notice || `Obligation OBL-${res.item?.obligation_id || ''} saved and netting recalculated.`,
            };
            pushNotification('Smart Settlement', `Obligation OBL-${res.item?.obligation_id || ''} recorded for ${formatInr(amount, currency)}.`);
            renderMain();
            showToast('Financial obligation saved to database.');
          } catch (err) {
            state.settlementFeedback = {
              tone: 'error',
              message: err.message || 'Unable to save financial obligation.',
            };
            renderMain();
            showToast(err.message || 'Unable to save obligation.');
          }
        });
      }

      root.querySelectorAll('[data-verify-obligation]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const oblId = btn.getAttribute('data-verify-obligation');
          openConfirmModal({
            kicker: 'Verify Obligation',
            title: `Verify Obligation OBL-${String(oblId).replace(/^OBL-/i, '')}?`,
            message: 'Verified, unsettled, and unreserved obligations are included in the Smart Settlement circular netting calculation.',
            confirmLabel: 'Verify for Netting',
            onConfirm: async () => {
              const api = window.AgriSettleXAPI;
              if (!api || !api.getToken()) return;
              try {
                const res = await api.verifyObligation(oblId);
                await refreshSettlementData();
                state.settlementFeedback = { tone: 'success', message: res.notice || 'Obligation verified.' };
                renderMain();
                showToast('Obligation verified and netting updated.');
              } catch (err) {
                state.settlementFeedback = { tone: 'error', message: err.message || 'Unable to verify obligation.' };
                renderMain();
                showToast(err.message || 'Verification failed.');
              }
            },
          });
        });
      });

      const createBatchBtn = document.getElementById('ws-stl-create-batch-btn');
      if (createBatchBtn) {
        createBatchBtn.addEventListener('click', () => {
          const currency = state.settlementCurrency || 'INR';
          const calc = state.settlementCalculation || getFallbackNettingSnapshot(currency);
          openConfirmModal({
            kicker: 'Create Settlement Batch',
            title: `Create Netting Batch (${currency})?`,
            message: 'This reserves all eligible verified, unsettled, and unreserved obligations in a proposed batch so they cannot be double-counted. No real funds or tokens are transferred.',
            meta: `${calc.includedCount || 0} obligations · Gross: ${formatInr(calc.grossAmount, currency)} · Net: ${formatInr(calc.netAmount ?? calc.netTotal, currency)} · Saved: ${formatInr(calc.savingsAmount, currency)}`,
            confirmLabel: 'Create Batch',
            onConfirm: async () => {
              const api = window.AgriSettleXAPI;
              if (!api || !api.getToken()) return;
              try {
                const res = await api.createSettlementBatch({ currency });
                await refreshSettlementData();
                await refreshBlockchainData();
                state.settlementFeedback = {
                  tone: 'success',
                  message: res.notice || `Settlement batch SET-${res.item?.batch_id} created.`,
                };
                pushNotification('Settlement Batch', res.notice || `Batch SET-${res.item?.batch_id} created.`);
                renderMain();
                showToast(`Settlement batch SET-${res.item?.batch_id} created.`);
              } catch (err) {
                state.settlementFeedback = { tone: 'error', message: err.message || 'Unable to create settlement batch.' };
                renderMain();
                showToast(err.message || 'Batch creation failed.');
              }
            },
          });
        });
      }

      root.querySelectorAll('[data-review-batch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-review-batch');
          const batch = state.settlementBatches.find((b) => b.id === id);
          if (!batch) {
            return;
          }
          const bCurr = batch.currency || state.settlementCurrency || 'INR';
          const batchTransfers =
            Array.isArray(batch.netTransfers) && batch.netTransfers.length
              ? batch.netTransfers
              : (state.settlementCalculation?.transfers || []);
          openWsModal(
            'Proposed Net Settlement Review',
            batch.id,
            `
              <p class="modal-description">Participants: <strong>${escapeHtml(batch.participants)}</strong></p>
              <div class="ws-passport-summary">
                <div><span class="ws-kpi-label">Gross Obligations</span><strong>${formatInr(batch.grossAmount, bCurr)}</strong></div>
                <div><span class="ws-kpi-label">Proposed Net</span><strong>${formatInr(batch.netAmount, bCurr)}</strong></div>
                <div><span class="ws-kpi-label">Status</span>${statusBadge(batch.status)}</div>
              </div>
              <p class="ws-card-subtitle">Note: Demonstration calculation only. No live bank settlement or transfer is triggered.</p>
              <div class="ws-net-transfers">
                ${
                  batchTransfers.length
                    ? batchTransfers
                        .map(
                          (t) =>
                            `<div class="ws-transfer-chip"><span>${escapeHtml(t.fromName || t.from)} &rarr; ${escapeHtml(t.toName || t.to)}</span><strong>${formatInr(Number(t.amount || 0), bCurr)}</strong></div>`
                        )
                        .join('')
                    : '<p class="ws-card-subtitle">No net transfers stored for this batch.</p>'
                }
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-glass" id="ws-modal-ok">Close</button>
              </div>
            `,
            (body) => body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal)
          );
        });
      });

      root.querySelectorAll('[data-approve-batch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-approve-batch');
          const batch = state.settlementBatches.find((b) => b.id === id);
          if (!batch) return;
          const bCurr = batch.currency || 'INR';
          openConfirmModal({
            kicker: 'Settlement Approval',
            title: `Approve Batch ${batch.id}?`,
            message: 'Approving records consensus for this netting batch in the settlement audit log.',
            meta: `${batch.id} · Net: ${formatInr(batch.netAmount, bCurr)} · Gross: ${formatInr(batch.grossAmount, bCurr)}`,
            confirmLabel: 'Approve Batch',
            onConfirm: async () => {
              const api = window.AgriSettleXAPI;
              if (api && api.getToken()) {
                btn.disabled = true;
                btn.textContent = 'Anchoring...';
                try {
                  const res = await api.approveSettlementBatch(batch.dbId || batch.id);
                  await refreshSettlementData();
                  await refreshBlockchainData();
                  state.settlementFeedback = { tone: 'success', message: res.notice || `Settlement batch ${batch.id} approved.` };
                  pushNotification('Settlement Approval', res.notice || `Settlement batch ${batch.id} approved.`);
                  renderMain();
                  showToast(
                    res.blockchainEvent?.transactionHash
                      ? `Settlement record approved & anchored (${shortHash(res.blockchainEvent.transactionHash)}). Prototype record only.`
                      : `${res.notice} (${res.blockchainError || 'blockchain not configured'}).`
                  );
                  return;
                } catch (err) {
                  state.settlementFeedback = { tone: 'error', message: err.message || 'Unable to approve settlement batch.' };
                  showToast(err.message || 'Unable to approve settlement batch.');
                  renderMain();
                  return;
                }
              }
              batch.status = 'Approved';
              pushNotification('Settlement Update', `Prototype settlement batch ${batch.id} marked Approved (no funds transferred).`);
              renderMain();
              showToast(`Prototype settlement ${batch.id} approved.`);
            },
          });
        });
      });

      root.querySelectorAll('[data-complete-batch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-complete-batch');
          const batch = state.settlementBatches.find((b) => b.id === id);
          if (!batch) return;
          const bCurr = batch.currency || 'INR';
          openConfirmModal({
            kicker: 'Finalize Settlement',
            title: `Mark ${batch.id} Completed?`,
            message: 'This marks the settlement batch as completed, marks reserved obligations as settled, and records the final milestone in the audit ledger.',
            meta: `${batch.id} · Net: ${formatInr(batch.netAmount, bCurr)} · Participants: ${batch.participants}`,
            confirmLabel: 'Mark Completed',
            onConfirm: async () => {
              const api = window.AgriSettleXAPI;
              if (api && api.getToken()) {
                btn.disabled = true;
                btn.textContent = 'Anchoring...';
                try {
                  const res = await api.completeSettlementBatch(batch.dbId || batch.id);
                  await refreshSettlementData();
                  await refreshBlockchainData();
                  state.settlementFeedback = { tone: 'success', message: res.notice || `Settlement batch ${batch.id} completed.` };
                  pushNotification('Settlement Completed', res.notice || `Settlement batch ${batch.id} completed.`);
                  renderMain();
                  showToast(
                    res.blockchainEvent?.transactionHash
                      ? `Settlement milestone anchored (${shortHash(res.blockchainEvent.transactionHash)}). Prototype record only.`
                      : `${res.notice} (${res.blockchainError || 'blockchain not configured'}).`
                  );
                  return;
                } catch (err) {
                  state.settlementFeedback = { tone: 'error', message: err.message || 'Unable to complete settlement batch.' };
                  showToast(err.message || 'Unable to complete settlement batch.');
                  renderMain();
                  return;
                }
              }
              batch.status = 'Completed';
              pushNotification('Settlement Update', `Prototype settlement batch ${batch.id} marked Completed (no funds transferred).`);
              renderMain();
              showToast(`Prototype settlement ${batch.id} completed.`);
            },
          });
        });
      });

      // Financier: Duplicate check (DB + Smart Contract) + Evidence + Indicative offer
      const dupCheckBtn = document.getElementById('ws-dup-check-btn');
      if (dupCheckBtn) {
        dupCheckBtn.addEventListener('click', async () => {
          const input = document.getElementById('ws-dup-check-input');
          const resultBox = document.getElementById('ws-dup-check-result');
          const queryVal = input ? input.value.trim() : '';
          if (!queryVal) {
            showToast('Enter an invoice number or 0x... SHA-256 hash to screen.');
            return;
          }
          const api = window.AgriSettleXAPI;
          if (api && api.getToken()) {
            dupCheckBtn.disabled = true;
            dupCheckBtn.textContent = 'Screening...';
            try {
              const res = await api.checkInvoiceDuplicate(queryVal);
              if (resultBox) {
                resultBox.innerHTML = res.duplicateDetected
                  ? `<div class="ws-alert-item ws-alert-item--warn"><div class="ws-alert-head"><strong>Existing Record Found: ${escapeHtml(queryVal)}</strong>${statusBadge(res.verifiedOnChain ? 'Confirmed' : 'Disputed')}</div><p>${escapeHtml(res.summary)}${res.matches?.[0]?.transaction_hash ? ` Tx: ${escapeHtml(shortHash(res.matches[0].transaction_hash))}` : ''}</p></div>`
                  : `<div class="ws-alert-item"><div class="ws-alert-head"><strong>Clear: ${escapeHtml(queryVal)}</strong>${statusBadge('Approved')}</div><p>${escapeHtml(res.summary)}${res.blockchainError ? ` (On-chain note: ${escapeHtml(res.blockchainError)})` : ''}</p></div>`;
              }
            } catch (err) {
              if (resultBox) {
                resultBox.innerHTML = `<div class="ws-alert-item ws-alert-item--warn"><div class="ws-alert-head"><strong>Screen Failed</strong>${statusBadge('Failed')}</div><p>${escapeHtml(err.message)}</p></div>`;
              }
            } finally {
              dupCheckBtn.disabled = false;
              dupCheckBtn.textContent = 'Screen ID / Hash';
            }
            return;
          }
          const queryId = queryVal.toUpperCase();
          const isDup = state.duplicateAlerts.some((d) => d.invoiceId.toUpperCase() === queryId);
          if (resultBox) {
            resultBox.innerHTML = isDup
              ? `<div class="ws-alert-item ws-alert-item--warn"><div class="ws-alert-head"><strong>Duplicate Detected: ${escapeHtml(queryId)}</strong>${statusBadge('Disputed')}</div><p>Matching invoice hash already pledged in registry.</p></div>`
              : `<div class="ws-alert-item"><div class="ws-alert-head"><strong>Clear: ${escapeHtml(queryId)}</strong>${statusBadge('Approved')}</div><p>No duplicate invoice identifier found in current registry.</p></div>`;
          }
        });
      }

      root.querySelectorAll('[data-fin-evidence]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const invId = btn.getAttribute('data-fin-evidence');
          const inv = state.invoices.find((i) => i.id === invId);
          openWsModal(
            'Invoice Evidence Package',
            invId,
            `
              <p class="modal-description">Verified trade evidence linked to <strong>${escapeHtml(invId)}</strong>.</p>
              ${renderTimelineStepper(inv && inv.buyerAccepted ? 4 : 2)}
              <div class="modal-footer">
                <button type="button" class="btn btn-sage" id="ws-modal-ok">Close Evidence</button>
              </div>
            `,
            (body) => body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal)
          );
        });
      });

      root.querySelectorAll('[data-fin-offer]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const reqId = btn.getAttribute('data-fin-offer');
          const req = state.financingRequests.find((r) => r.id === reqId);
          if (!req) {
            return;
          }
          openWsModal(
            'Demo Financing Offer',
            `Indicative Offer · ${req.invoiceId}`,
            `
              <form class="ws-modal-form" id="ws-offer-form">
                <p class="modal-description">Farmer: <strong>${escapeHtml(req.farmer)}</strong> · Invoice Amount: ${formatCurrency(req.amount)}</p>
                <div class="ws-form-row">
                  <div class="form-field">
                    <label class="form-label" for="offer-advance">Advance Ratio (%)</label>
                    <input class="form-input" id="offer-advance" type="number" min="50" max="95" value="80" required />
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="offer-rate">Indicative Fee (%)</label>
                    <input class="form-input" id="offer-rate" type="number" step="0.1" min="0.5" max="10" value="1.8" required />
                  </div>
                </div>
                <p class="ws-card-subtitle">Demonstration only · No actual lending or disbursal occurs.</p>
                <div class="modal-footer">
                  <button type="button" class="btn btn-glass" id="ws-modal-cancel">Cancel</button>
                  <button type="submit" class="btn btn-sage">Send Indicative Offer</button>
                </div>
              </form>
            `,
            (body) => {
              body.querySelector('#ws-modal-cancel').addEventListener('click', closeWsModal);
              body.querySelector('#ws-offer-form').addEventListener('submit', (e) => {
                e.preventDefault();
                const adv = body.querySelector('#offer-advance').value;
                const fee = body.querySelector('#offer-rate').value;
                req.reviewStatus = 'Offer Sent';
                req.indicativeOffer = `${adv}% advance · ${fee}% fee`;
                pushNotification('Financing Review', `Indicative offer sent for ${req.invoiceId}.`);
                closeWsModal();
                renderMain();
                showToast(`Indicative offer logged for ${req.invoiceId}.`);
              });
            }
          );
        });
      });

      // Insurer claims review
      root.querySelectorAll('[data-claim-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const status = btn.getAttribute('data-claim-action');
          const id = btn.getAttribute('data-claim-id');
          const claim = state.insuranceClaims.find((c) => c.id === id);
          if (!claim) {
            return;
          }
          claim.status = status;
          renderMain();
          showToast(`Claim ${claim.id} updated to ${status}.`);
        });
      });

      // Admin participant toggle
      root.querySelectorAll('[data-toggle-participant]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-toggle-participant');
          const p = state.adminParticipants.find((item) => item.id === id);
          if (!p) {
            return;
          }
          p.status = p.status === 'Approved' ? 'Pending' : 'Approved';
          renderMain();
          showToast(`${p.name} status set to ${p.status}.`);
        });
      });

      // Transaction Timeline detail modal
      root.querySelectorAll('[data-view-txn]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-view-txn');
          const txn = state.transactions.find((t) => t.id === id);
          if (!txn) {
            return;
          }
          openWsModal(
            'Crop-to-Cash Journey',
            `${txn.id} · ${txn.crop}`,
            `
              <p class="modal-description">${escapeHtml(txn.parties)} · ${formatCurrency(txn.amount)}</p>
              ${renderTimelineStepper(txn.stageIndex)}
              <div class="modal-footer">
                <button type="button" class="btn btn-sage" id="ws-modal-ok">Close</button>
              </div>
            `,
            (body) => body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal)
          );
        });
      });

      // Dispute Evidence Vault raise & admin resolution
      root.querySelectorAll('[data-resolve-dispute]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dbId = btn.getAttribute('data-resolve-dispute');
          const api = window.AgriSettleXAPI;
          if (!dbId || !api || !api.getToken()) return;
          const rec = state.disputeVault.find((d) => String(d.dbId) === String(dbId));
          openConfirmModal({
            kicker: 'Administrator Action',
            title: `Resolve Dispute ${rec ? rec.id : ''}?`,
            message: 'This closes the open dispute record and logs the resolution on the audit ledger.',
            meta: rec ? `${rec.id} · ${rec.ref} · ${rec.summary}` : `Dispute #${dbId}`,
            confirmLabel: 'Resolve Dispute',
            onConfirm: async () => {
              btn.disabled = true;
              btn.textContent = 'Resolving...';
              try {
                const res = await api.resolveDispute(dbId, 'Resolved by administrator');
                await hydrateWorkspaceFromDatabase();
                showToast(
                  res.blockchainEvent?.transactionHash
                    ? `Dispute resolved & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                    : `Dispute resolved (${res.blockchainError || 'blockchain not configured'}).`
                );
              } catch (err) {
                showToast(err.message || 'Unable to resolve dispute.');
                renderMain();
              }
            },
          });
        });
      });

      const addEvdBtn = document.getElementById('ws-add-evidence-btn');
      if (addEvdBtn) {
        addEvdBtn.addEventListener('click', () => {
          openWsModal(
            'Evidence Vault & On-Chain Dispute',
            'Raise Dispute or Append Evidence',
            `
              <form class="ws-modal-form" id="ws-evd-form">
                <div class="form-field">
                  <label class="form-label" for="evd-ref">Reference ID (Invoice / Agreement / Shipment)</label>
                  <input class="form-input" id="evd-ref" required placeholder="e.g. INV-2026-104" />
                </div>
                <div class="form-field">
                  <label class="form-label" for="evd-summary">Evidence / Dispute Note</label>
                  <textarea class="form-input form-textarea" id="evd-summary" rows="3" required placeholder="Describe inspection or dispute update..."></textarea>
                </div>
                <div class="modal-footer">
                  <button type="button" class="btn btn-glass" id="ws-modal-cancel">Cancel</button>
                  <button type="submit" class="btn btn-sage">Record Dispute</button>
                </div>
              </form>
            `,
            (body) => {
              body.querySelector('#ws-modal-cancel').addEventListener('click', closeWsModal);
              body.querySelector('#ws-evd-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                const ref = body.querySelector('#evd-ref').value.trim();
                const summary = body.querySelector('#evd-summary').value.trim();
                if (!ref || !summary) return;
                const api = window.AgriSettleXAPI;
                if (api && api.getToken()) {
                  try {
                    const res = await api.createDispute({
                      entityType: ref.startsWith('AGR-') ? 'agreement' : ref.startsWith('SHP-') ? 'shipment' : 'invoice',
                      entityId: ref,
                      category: 'Dispute Update',
                      description: summary,
                    });
                    closeWsModal();
                    await hydrateWorkspaceFromDatabase();
                    showToast(
                      res.blockchainEvent?.transactionHash
                        ? `Dispute raised & anchored (${shortHash(res.blockchainEvent.transactionHash)}).`
                        : `Dispute saved (${res.blockchainError || 'blockchain not configured'}).`
                    );
                    return;
                  } catch (err) {
                    showToast(err.message || 'Unable to save dispute.');
                    return;
                  }
                }
                state.disputeVault.unshift({
                  id: 'EVD-' + (10 + state.disputeVault.length),
                  timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
                  category: 'Dispute Update',
                  ref,
                  summary,
                  status: 'Pending',
                });
                closeWsModal();
                renderMain();
                showToast('Evidence entry added to Dispute Vault.');
              });
            }
          );
        });
      }

      // Settings: switch role (authenticates demo JWT so API authorization matches UI role) & logout
      root.querySelectorAll('[data-switch-role]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const nextRole = btn.getAttribute('data-switch-role');
          const cfg = ROLE_CONFIG[nextRole];
          if (!cfg) return;
          const api = window.AgriSettleXAPI;
          if (api && api.getToken()) {
            const isDemoAccount = String(currentUser.email || '').endsWith('@agrisettlex.demo');
            if (!isDemoAccount) {
              showToast('Role-based JWT security is active. Sign out to log in with a different stakeholder account.');
              return;
            }
            btn.disabled = true;
            try {
              const res = await api.login({ email: cfg.demoEmail, password: 'Demo@12345' });
              currentUser = {
                id: res.user.id,
                name: res.user.fullName,
                email: res.user.email,
                role: res.user.role,
              };
              currentTab = 'overview';
              verifyDocResult = null;
              verifyEventResult = null;
              renderTopbar();
              renderSidebar();
              await hydrateWorkspaceFromDatabase();
              showToast(`Authenticated as ${res.user.fullName} (${cfg.label}).`);
            } catch (err) {
              btn.disabled = false;
              showToast(err.message || 'Unable to switch demo role.');
            }
            return;
          }
          currentUser.role = nextRole;
          currentTab = 'overview';
          renderTopbar();
          renderSidebar();
          renderMain();
          showToast(`Switched preview to ${cfg.workspaceTitle}.`);
        });
      });

      const settingsLogout = document.getElementById('ws-settings-logout');
      if (settingsLogout) {
        settingsLogout.addEventListener('click', onLogout);
      }
    }

    function initStaticShellListeners() {
      if (elements.searchInput) {
        elements.searchInput.addEventListener('input', () => {
          searchQuery = elements.searchInput.value.trim();
          renderMain();
        });
      }

      if (elements.notifBtn && elements.notifDrawer) {
        elements.notifBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = elements.notifDrawer.hidden;
          elements.notifDrawer.hidden = !willOpen;
          if (elements.userDropdown) {
            elements.userDropdown.hidden = true;
          }
        });
      }

      if (elements.markAllReadBtn) {
        elements.markAllReadBtn.addEventListener('click', () => {
          state.notifications.forEach((n) => {
            n.read = true;
          });
          renderNotifications();
        });
      }

      if (elements.helpBtn) {
        elements.helpBtn.addEventListener('click', () => {
          openWsModal(
            'Workspace Guide',
            'AgriSettleX Demo Environment',
            `
              <p class="modal-description">
                This interactive workspace demonstrates role-based agricultural trade, invoice verification,
                multilateral netting settlement, and climate/insurance monitoring using sample browser-session data.
              </p>
              <ul class="modal-list">
                <li>Use the left sidebar to navigate modules tailored to your stakeholder role.</li>
                <li>Use the top search bar to filter crop listings, invoices, and transactions live.</li>
                <li>Switch roles anytime from Settings or the user profile menu.</li>
              </ul>
              <div class="modal-footer">
                <button type="button" class="btn btn-sage" id="ws-modal-ok">Got It</button>
              </div>
            `,
            (body) => body.querySelector('#ws-modal-ok').addEventListener('click', closeWsModal)
          );
        });
      }

      if (elements.userMenuTrigger && elements.userDropdown) {
        elements.userMenuTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          elements.userDropdown.hidden = !elements.userDropdown.hidden;
          if (elements.notifDrawer) {
            elements.notifDrawer.hidden = true;
          }
        });
      }

      document.getElementById('ws-dropdown-profile')?.addEventListener('click', () => {
        if (elements.userDropdown) {
          elements.userDropdown.hidden = true;
        }
        currentTab = 'settings';
        renderSidebar();
        renderMain();
      });

      document.getElementById('ws-dropdown-logout')?.addEventListener('click', () => {
        if (elements.userDropdown) {
          elements.userDropdown.hidden = true;
        }
        onLogout();
      });

      document.addEventListener('click', (e) => {
        if (elements.notifDrawer && !elements.notifDrawer.hidden && !elements.notifDrawer.contains(e.target) && !elements.notifBtn.contains(e.target)) {
          elements.notifDrawer.hidden = true;
        }
        if (elements.userDropdown && !elements.userDropdown.hidden && !elements.userDropdown.contains(e.target) && !elements.userMenuTrigger.contains(e.target)) {
          elements.userDropdown.hidden = true;
        }
      });

      if (elements.sidebarToggle && elements.sidebar && elements.sidebarOverlay) {
        elements.sidebarToggle.addEventListener('click', () => {
          const isOpen = elements.sidebar.classList.toggle('is-open');
          elements.sidebarOverlay.hidden = !isOpen;
          elements.sidebarToggle.setAttribute('aria-expanded', String(isOpen));
        });
        elements.sidebarOverlay.addEventListener('click', closeSidebarMobile);
      }

      if (elements.modalClose) {
        elements.modalClose.addEventListener('click', closeWsModal);
      }

      if (elements.modalBackdrop) {
        elements.modalBackdrop.addEventListener('click', (e) => {
          if (e.target === elements.modalBackdrop) {
            closeWsModal();
          }
        });
      }

      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (elements.modalBackdrop && !elements.modalBackdrop.hidden) {
          closeWsModal();
          return;
        }
        if (elements.notifDrawer && !elements.notifDrawer.hidden) {
          elements.notifDrawer.hidden = true;
          return;
        }
        if (elements.userDropdown && !elements.userDropdown.hidden) {
          elements.userDropdown.hidden = true;
          return;
        }
        if (elements.sidebar && elements.sidebar.classList.contains('is-open')) {
          closeSidebarMobile();
        }
      });
    }

    async function refreshBlockchainData() {
      const api = window.AgriSettleXAPI;
      if (!api || !api.getToken()) return;
      const [statusJob, eventsJob] = await Promise.allSettled([api.blockchainStatus(), api.blockchainEvents()]);
      if (statusJob.status === 'fulfilled') {
        state.blockchainStatus = statusJob.value;
      }
      if (eventsJob.status === 'fulfilled') {
        state.blockchainEvents = eventsJob.value.items || [];
      }
    }

    function mapObligationRow(row) {
      return {
        id: `OBL-${row.obligation_id}`,
        dbId: row.obligation_id,
        from: row.debtor_name || `User #${row.debtor_id}`,
        fromId: row.debtor_id,
        fromRole: row.debtor_role || '',
        to: row.creditor_name || `User #${row.creditor_id}`,
        toId: row.creditor_id,
        toRole: row.creditor_role || '',
        amount: Number(row.amount || 0),
        currency: String(row.currency || 'INR').toUpperCase(),
        type: row.obligation_type || 'invoice_payable',
        ref: row.reference_code || row.invoice_number || (row.invoice_id ? `INV-${row.invoice_id}` : `OBL-${row.obligation_id}`),
        dueDate: row.due_date ? String(row.due_date).slice(0, 10) : '',
        notes: row.notes || '',
        verified: Boolean(row.verified),
        isSettled: Boolean(row.is_settled),
        reservedBatchId: row.reserved_batch_id != null ? Number(row.reserved_batch_id) : null,
        status: formatStatusLabel(row.status || 'pending'),
      };
    }

    function mapBatchRow(row) {
      const gross = Number(row.gross_amount ?? row.total_amount ?? 0);
      const net = Number(row.total_amount ?? 0);
      return {
        id: `SET-${row.batch_id}`,
        dbId: row.batch_id,
        participants: row.participants_summary || (row.creator_name ? `${row.creator_name} & Counterparties` : 'Multilateral Batch'),
        grossAmount: gross,
        netAmount: net,
        savingsAmount: Number(row.savings_amount ?? Math.max(0, gross - net)),
        currency: String(row.currency || 'INR').toUpperCase(),
        transferCount: Number(row.transfer_count || (row.net_transfers ? row.net_transfers.length : 0)),
        netTransfers: Array.isArray(row.net_transfers) ? row.net_transfers : [],
        requiredApprovals: Number(row.required_approvals || 0),
        approvedCount: Number(row.approved_count || 0),
        isParticipant: Boolean(row.current_user_is_participant),
        currentUserApproved: Boolean(row.current_user_approved),
        status: formatStatusLabel(row.status || 'proposed'),
        created: row.created_at ? String(row.created_at).slice(0, 10) : '',
      };
    }

    async function refreshSettlementData() {
      const api = window.AgriSettleXAPI;
      if (!api || !api.getToken()) return;
      const currency = state.settlementCurrency || 'INR';
      const [oblJob, batchJob, partJob, calcJob] = await Promise.allSettled([
        api.obligations(),
        api.settlementBatches(),
        typeof api.settlementParticipants === 'function' ? api.settlementParticipants() : Promise.resolve(null),
        typeof api.calculateNetting === 'function' ? api.calculateNetting({ currency }) : Promise.resolve(null),
      ]);
      if (oblJob.status === 'fulfilled' && oblJob.value?.items) {
        state.obligations = oblJob.value.items.map(mapObligationRow);
      }
      if (batchJob.status === 'fulfilled' && batchJob.value?.items) {
        state.settlementBatches = batchJob.value.items.map(mapBatchRow);
      }
      if (partJob.status === 'fulfilled' && partJob.value?.items) {
        state.settlementParticipants = partJob.value.items;
      }
      if (calcJob.status === 'fulfilled' && calcJob.value) {
        state.settlementCalculation = calcJob.value;
      }
    }

    async function hydrateWorkspaceFromDatabase() {
      const api = window.AgriSettleXAPI;
      if (!api || !api.getToken()) return;
      const isAdmin = currentUser && currentUser.role === 'admin';
      const activeCurrency = state.settlementCurrency || 'INR';
      const jobs = await Promise.allSettled([
        api.listings(),
        api.agreements(),
        api.invoices(),
        api.shipments(),
        api.settlementBatches(),
        api.disputes(),
        api.obligations(),
        isAdmin ? api.adminParticipants() : Promise.resolve(null),
        api.blockchainStatus(),
        api.blockchainEvents(),
        typeof api.settlementParticipants === 'function' ? api.settlementParticipants() : Promise.resolve(null),
        typeof api.calculateNetting === 'function' ? api.calculateNetting({ currency: activeCurrency }) : Promise.resolve(null),
      ]);
      const value = (index) => (jobs[index].status === 'fulfilled' && jobs[index].value ? jobs[index].value.items || [] : null);
      const listings = value(0);
      const agreements = value(1);
      const invoices = value(2);
      const shipments = value(3);
      const batches = value(4);
      const disputes = value(5);
      const obligations = value(6);
      const participants = value(7);
      const stlParticipants = value(10);
      if (jobs[8].status === 'fulfilled') {
        state.blockchainStatus = jobs[8].value;
      }
      if (jobs[9].status === 'fulfilled') {
        state.blockchainEvents = jobs[9].value.items || [];
      }
      if (stlParticipants !== null) {
        state.settlementParticipants = stlParticipants;
      }
      if (jobs[11].status === 'fulfilled' && jobs[11].value) {
        state.settlementCalculation = jobs[11].value;
      }

      if (listings !== null) {
        state.cropListings = listings.map((row) => ({
          id: `CRP-${row.listing_id}`,
          dbId: row.listing_id,
          crop: row.crop_name,
          quantity: Number(row.quantity),
          unit: 'MT',
          grade: row.grade || 'Standard Grade',
          location: row.location || 'Location not provided',
          pricePerMt: Number(row.expected_price),
          farmer: row.farmer_name || 'AgriSettleX farmer',
          status: formatStatusLabel(row.status || 'available'),
        }));
      }
      if (agreements !== null) {
        state.agreements = agreements.map((row) => {
          const rawDelivery = String(row.delivery_status || 'pending').toLowerCase();
          return {
            id: `AGR-${row.agreement_id}`,
            dbId: row.agreement_id,
            crop: row.crop_name,
            farmer: row.farmer_name,
            buyer: row.buyer_name,
            quantity: Number(row.agreed_quantity),
            expectedQty: Number(row.agreed_quantity),
            receivedQty: row.received_quantity != null ? Number(row.received_quantity) : Number(row.agreed_quantity),
            priceTotal: Number(row.agreed_quantity) * Number(row.agreed_price),
            status: formatStatusLabel(row.status || 'pending'),
            deliveryStatus: formatStatusLabel(rawDelivery),
            deliveryConfirmed: rawDelivery === 'delivered' || rawDelivery === 'completed',
          };
        });
      }
      if (invoices !== null) {
        const hashCounts = new Map();
        invoices.forEach((r) => {
          if (r.document_hash) {
            const k = r.document_hash.toLowerCase();
            hashCounts.set(k, (hashCounts.get(k) || 0) + 1);
          }
        });
        state.invoices = invoices.map((row) => {
          const isDup = Boolean(row.document_hash && (hashCounts.get(row.document_hash.toLowerCase()) || 0) > 1);
          return {
            id: row.invoice_number,
            dbId: row.invoice_id,
            agreementId: `AGR-${row.agreement_id}`,
            farmer: row.issuer_name || 'Farmer',
            buyer: row.buyer_name || (row.buyer_id ? `Buyer #${row.buyer_id}` : 'Buyer'),
            amount: Number(row.amount),
            dueDate: row.due_date ? String(row.due_date).slice(0, 10) : '—',
            status: formatStatusLabel(row.status || 'pending'),
            buyerAccepted: String(row.status).toLowerCase() === 'accepted',
            duplicateFlag: isDup || String(row.status).toLowerCase() === 'disputed',
            hash: row.document_hash || null,
            blockchainStatus: formatStatusLabel(row.blockchain_status || (row.transaction_hash ? 'confirmed' : 'not_anchored')),
            txHash: row.transaction_hash || null,
            blockNumber: row.block_number || null,
            contractAddress: row.contract_address || null,
            chainId: row.chain_id || null,
            hasFile: Boolean(row.storage_key),
            originalFileName: row.original_file_name || null,
          };
        });
        state.financingRequests = state.invoices.map((inv, idx) => ({
          id: `FIN-${inv.dbId || idx + 1}`,
          farmer: inv.farmer,
          invoiceId: inv.id,
          buyer: inv.buyer,
          amount: inv.amount,
          buyerAcceptance: inv.buyerAccepted ? 'Accepted' : inv.status,
          dueDate: inv.dueDate,
          duplicateWarning: inv.duplicateFlag,
          reviewStatus: inv.status === 'Accepted' ? 'Pending' : inv.status,
          indicativeOffer: null,
        }));
        state.duplicateAlerts = state.invoices
          .filter((inv) => inv.duplicateFlag)
          .map((inv) => ({
            invoiceId: inv.id,
            reason: 'Invoice flagged or sharing duplicate document fingerprint in registry.',
            flaggedAmount: inv.amount,
            status: 'Flagged',
          }));
      }
      if (shipments !== null) {
        state.shipments = shipments.map((row) => ({
          id: row.tracking_reference || `SHP-${row.shipment_id}`,
          dbId: row.shipment_id,
          agreementId: `AGR-${row.agreement_id}`,
          crop: row.crop_name || `Agreement #${row.agreement_id}`,
          pickup: row.pickup_location || 'Origin Farm',
          destination: row.destination_location || 'Buyer Warehouse',
          deliveryDate: row.delivery_date
            ? String(row.delivery_date).slice(0, 10)
            : row.dispatch_date
              ? String(row.dispatch_date).slice(0, 10)
              : row.created_at
                ? String(row.created_at).slice(0, 10)
                : 'Scheduled',
          status: formatStatusLabel(row.status || 'pending'),
          quantity: `${Number(row.agreed_quantity || 0)} MT`,
          confirmed: String(row.status).toLowerCase() === 'delivered',
        }));
      }
      if (batches !== null) {
        state.settlementBatches = batches.map(mapBatchRow);
      }
      if (disputes !== null) {
        state.disputeVault = disputes.map((row) => ({
          id: row.dispute_code || `DSP-${row.dispute_id}`,
          dbId: row.dispute_id,
          timestamp: row.created_at ? String(row.created_at).slice(0, 19).replace('T', ' ') : '—',
          category: row.category || 'Dispute Update',
          ref: `${row.entity_type || 'record'}: ${row.entity_id || ''}`,
          summary: row.resolution ? `${row.description} (Resolution: ${row.resolution})` : row.description,
          status: formatStatusLabel(row.status || 'open'),
        }));
      }
      if (obligations !== null) {
        state.obligations = obligations.map(mapObligationRow);
      }
      if (participants !== null) {
        state.adminParticipants = participants.map((u) => ({
          id: `USR-${u.user_id}`,
          name: u.name,
          role: formatStatusLabel(u.role),
          org: u.address || u.email,
          status: 'Approved',
        }));
      }
      if (agreements !== null || invoices !== null || shipments !== null) {
        const allSettled = state.settlementBatches.some((b) => String(b.status).toLowerCase() === 'completed');
        state.transactions = state.agreements.map((agr) => {
          const shp = state.shipments.find((s) => s.agreementId === agr.id);
          const inv = state.invoices.find((i) => i.agreementId === agr.id);
          let stageIndex = 1;
          if (shp) {
            const st = String(shp.status).toLowerCase();
            if (st === 'dispatched' || st === 'in transit') stageIndex = 2;
            if (st === 'delivered') stageIndex = 3;
          }
          if (agr.deliveryConfirmed && stageIndex < 3) stageIndex = 3;
          if (inv && inv.buyerAccepted) stageIndex = 4;
          if (inv && (inv.status === 'Paid' || allSettled)) stageIndex = 5;
          return {
            id: agr.id.replace('AGR-', 'TXN-'),
            crop: agr.crop,
            parties: `${agr.farmer} → ${agr.buyer}`,
            amount: inv ? inv.amount : agr.priceTotal,
            stageIndex,
            status: stageIndex >= 5 ? 'Completed' : inv ? inv.status : agr.status,
            updated: inv?.dueDate || 'Active',
          };
        });
      }
      renderMain();
    }

    initStaticShellListeners();

    return {
      mount(user) {
        state = createInitialState();
        activeWorkspaceState = state;
        currentUser = { ...user };
        currentTab = 'overview';
        searchQuery = '';
        invoiceFilter = 'All';
        blockchainFilter = 'All';
        verifyDocResult = null;
        verifyEventResult = null;
        if (elements.searchInput) {
          elements.searchInput.value = '';
        }
        renderTopbar();
        renderSidebar();
        renderNotifications();
        renderMain();
        hydrateWorkspaceFromDatabase().catch((error) =>
          console.warn('[AgriSettleX] Database hydration skipped:', error.message)
        );
      },
      reset() {
        currentUser = null;
        closeWsModal();
        closeSidebarMobile();
      },
    };
  }

  window.AgriSettleX = window.AgriSettleX || {};
  window.AgriSettleX.createWorkspaceController = createWorkspaceController;
})();
