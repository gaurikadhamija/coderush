'use strict';

// Removes circular obligations while preserving the creditor/debtor path.
// Currency amounts are parsed into integer minor units (paise/cents) via BigInt
// to eliminate floating-point drift.

const ALLOWED_CURRENCIES = Object.freeze(['INR', 'USD']);
const ALLOWED_OBLIGATION_TYPES = Object.freeze([
  'invoice_payable',
  'freight_fee',
  'storage_fee',
  'quality_adjustment',
  'advance_repayment',
  'other',
]);

/**
 * Strictly parse a positive/non-negative numeric value or decimal string into integer minor units (BigInt).
 * Returns null if invalid or has more than 2 decimal places.
 */
function parseAmountToPaise(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && !Number.isFinite(raw)) return null;
  const str = String(raw).trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(str)) {
    return null;
  }
  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [wholePart, fracPart = ''] = unsigned.split('.');
  const fracPadded = (fracPart + '00').slice(0, 2);
  const paise = BigInt(wholePart) * 100n + BigInt(fracPadded);
  return negative ? -paise : paise;
}

function formatPaise(paise) {
  const value = BigInt(paise || 0n);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${frac}`;
}

function resolveObligationFlags(item) {
  const status = String(item?.status || '').trim().toLowerCase();
  const isSettled =
    item?.is_settled === true ||
    item?.is_settled === 1 ||
    status === 'settled' ||
    status === 'completed' ||
    status === 'paid';
  const isDisputedOrRejected =
    status === 'disputed' || status === 'rejected' || status === 'cancelled';
  const isReserved =
    (item?.reserved_batch_id !== null &&
      item?.reserved_batch_id !== undefined &&
      item?.reserved_batch_id !== '') ||
    status === 'reserved';

  let isVerified;
  if (typeof item?.verified === 'boolean') {
    isVerified = item.verified;
  } else if (item?.verified === 1 || item?.verified === '1') {
    isVerified = true;
  } else if (item?.verified === 0 || item?.verified === '0') {
    isVerified = false;
  } else {
    isVerified = ['verified', 'approved', 'confirmed', 'accepted'].includes(status);
  }

  return { status, isSettled, isDisputedOrRejected, isReserved, isVerified };
}

function resolvePartyIds(item) {
  const debtorId = item?.debtor_user_id ?? item?.debtor_id;
  const creditorId = item?.creditor_user_id ?? item?.creditor_id;
  return { debtorId, creditorId };
}

function findCycle(edges) {
  const adjacency = new Map();
  edges.forEach((edge, index) => {
    if (edge.amount <= 0n) return;
    if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
    adjacency.get(edge.from).push(index);
  });
  const active = new Set();
  const visited = new Set();
  const nodeStack = [];
  const edgeStack = [];

  function visit(node) {
    visited.add(node);
    active.add(node);
    nodeStack.push(node);
    for (const edgeIndex of adjacency.get(node) || []) {
      const next = edges[edgeIndex].to;
      if (active.has(next)) {
        const start = nodeStack.lastIndexOf(next);
        return [...edgeStack.slice(start), edgeIndex];
      }
      if (!visited.has(next)) {
        edgeStack.push(edgeIndex);
        const found = visit(next);
        if (found) return found;
        edgeStack.pop();
      }
    }
    nodeStack.pop();
    active.delete(node);
    return null;
  }

  for (const node of adjacency.keys()) {
    if (!visited.has(node)) {
      const found = visit(node);
      if (found) return found;
    }
  }
  return null;
}

function calculateNetting(obligations, options = {}) {
  const { includeReserved = false } = options;
  const edgeMap = new Map();
  const balances = new Map();
  const includedObligationIds = [];
  let grossPaise = 0n;
  let excludedUnverifiedCount = 0;
  let excludedSettledCount = 0;
  let excludedReservedCount = 0;
  let excludedDisputedCount = 0;

  for (const item of Array.isArray(obligations) ? obligations : []) {
    const flags = resolveObligationFlags(item);
    if (flags.isSettled) {
      excludedSettledCount += 1;
      continue;
    }
    if (flags.isDisputedOrRejected) {
      excludedDisputedCount += 1;
      continue;
    }
    if (!includeReserved && flags.isReserved) {
      excludedReservedCount += 1;
      continue;
    }
    if (!flags.isVerified) {
      excludedUnverifiedCount += 1;
      continue;
    }

    const { debtorId, creditorId } = resolvePartyIds(item);
    if (debtorId === undefined || debtorId === null || creditorId === undefined || creditorId === null) {
      continue;
    }
    if (String(debtorId) === String(creditorId)) {
      continue;
    }

    const amount = parseAmountToPaise(item.amount);
    if (amount === null || amount <= 0n) continue;

    grossPaise += amount;
    if (item.obligation_id !== undefined && item.obligation_id !== null) {
      includedObligationIds.push(item.obligation_id);
    } else if (item.id !== undefined && item.id !== null) {
      includedObligationIds.push(item.id);
    }

    balances.set(debtorId, (balances.get(debtorId) || 0n) - amount);
    balances.set(creditorId, (balances.get(creditorId) || 0n) + amount);

    const key = `${String(debtorId)}\u0000${String(creditorId)}`;
    const existing = edgeMap.get(key);
    if (existing) existing.amount += amount;
    else edgeMap.set(key, { from: debtorId, to: creditorId, amount });
  }

  const edges = [...edgeMap.values()];
  const cycleReductions = [];

  // Each cycle can be offset by its smallest edge; repeat until no cycle remains.
  let cycle = findCycle(edges);
  while (cycle) {
    const reduction = cycle.reduce(
      (min, index) => (edges[index].amount < min ? edges[index].amount : min),
      edges[cycle[0]].amount
    );
    const participants = cycle.map((index) => edges[index].from);
    for (const index of cycle) edges[index].amount -= reduction;
    cycleReductions.push({
      participants,
      offsetAmount: formatPaise(reduction),
      totalCancelled: formatPaise(reduction * BigInt(cycle.length)),
    });
    cycle = findCycle(edges);
  }

  const transfers = edges
    .filter((edge) => edge.amount > 0n)
    .map((edge) => ({
      from: edge.from,
      to: edge.to,
      amount: formatPaise(edge.amount),
    }));

  const netPaise = edges.reduce((sum, edge) => (edge.amount > 0n ? sum + edge.amount : sum), 0n);
  const savingsPaise = grossPaise >= netPaise ? grossPaise - netPaise : 0n;
  const savingsPercent =
    grossPaise > 0n ? Number((savingsPaise * 10000n) / grossPaise) / 100 : 0;

  return {
    grossAmount: formatPaise(grossPaise),
    netAmount: formatPaise(netPaise),
    savingsAmount: formatPaise(savingsPaise),
    savingsPercent,
    transfers,
    netTransferCount: transfers.length,
    cyclesCancelled: cycleReductions.length,
    cycleReductions,
    includedObligationIds,
    includedCount: includedObligationIds.length,
    excludedUnverifiedCount,
    excludedSettledCount,
    excludedReservedCount,
    excludedDisputedCount,
    participantNetPositions: [...balances].map(([participantId, net]) => ({
      participantId,
      netAmount: formatPaise(net),
    })),
  };
}

module.exports = {
  calculateNetting,
  parseAmountToPaise,
  formatPaise,
  resolveObligationFlags,
  ALLOWED_CURRENCIES,
  ALLOWED_OBLIGATION_TYPES,
};
