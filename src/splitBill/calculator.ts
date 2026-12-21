import { formatIdr, MAX_IDR_AMOUNT } from '../domain/idr';
import type {
  ParticipantBalance,
  SettlementResult,
  SettlementTransfer,
  SplitBillAllocation,
  SplitBillParticipant,
  SplitBillTransaction,
  SplitBillTransactionInput,
} from './types';

const EXACT_MIN_TRANSFER_THRESHOLD = 10;
const MAX_DFS_STEPS = 25_000;

export interface CustomAllocationValidation {
  readonly valid: boolean;
  readonly allocations: readonly SplitBillAllocation[];
  readonly sum: number;
  readonly diff: number;
  readonly error: string | null;
}

export interface TransactionValidationResult {
  readonly valid: boolean;
  readonly error: string | null;
  readonly allocations: readonly SplitBillAllocation[];
}

/** Validates and normalizes a participant name for case-insensitive uniqueness in a session. */
export function validateParticipantName(
  rawName: string,
  existing: readonly SplitBillParticipant[]
): { readonly valid: boolean; readonly trimmed: string; readonly error: string | null } {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { valid: false, trimmed: '', error: 'Nama peserta tidak boleh kosong.' };
  }
  if (trimmed.length > 60) {
    return {
      valid: false,
      trimmed,
      error: 'Nama peserta maksimal 60 karakter.',
    };
  }
  const normalized = trimmed.toLocaleLowerCase();
  const duplicate = existing.some(
    (p) => p.name.trim().toLocaleLowerCase() === normalized
  );
  if (duplicate) {
    return {
      valid: false,
      trimmed,
      error: `Peserta "${trimmed}" sudah ada di sesi ini.`,
    };
  }
  return { valid: true, trimmed, error: null };
}

export interface BulkParticipantParseResult {
  readonly validNames: readonly string[];
  readonly skippedDuplicates: readonly string[];
  readonly error: string | null;
}

/**
 * Parses single or comma-separated participant names, trimming whitespace,
 * ignoring empty entries, and preventing duplicates against existing or batch items.
 */
export function parseBulkParticipantNames(
  rawInput: string,
  existing: readonly SplitBillParticipant[]
): BulkParticipantParseResult {
  const parts = rawInput
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return {
      validNames: [],
      skippedDuplicates: [],
      error: 'Nama peserta tidak boleh kosong.',
    };
  }

  const seen = new Set(
    existing.map((p) => p.name.trim().toLocaleLowerCase())
  );
  const validNames: string[] = [];
  const skippedDuplicates: string[] = [];

  for (const name of parts) {
    if (name.length > 60) {
      return {
        validNames: [],
        skippedDuplicates: [],
        error: `Nama peserta "${name.slice(0, 20)}..." maksimal 60 karakter.`,
      };
    }
    const normalized = name.toLocaleLowerCase();
    if (seen.has(normalized)) {
      skippedDuplicates.push(name);
      continue;
    }
    seen.add(normalized);
    validNames.push(name);
  }

  if (validNames.length === 0) {
    return {
      validNames: [],
      skippedDuplicates,
      error:
        skippedDuplicates.length === 1
          ? `Peserta "${skippedDuplicates[0]}" sudah ada di sesi ini.`
          : 'Semua nama peserta sudah ada atau duplikat.',
    };
  }

  return {
    validNames,
    skippedDuplicates,
    error: null,
  };
}

/** Checks whether removing a participant is safe or blocked by existing transactions. */
export function findParticipantUsage(
  participantId: string,
  transactions: readonly SplitBillTransaction[]
): readonly SplitBillTransaction[] {
  return transactions.filter(
    (tx) =>
      tx.payerId === participantId ||
      tx.participantIds.includes(participantId) ||
      tx.allocations.some((a) => a.participantId === participantId)
  );
}

/** Splits an integer IDR amount evenly across selected participants with exact remainder distribution. */
export function computeEqualAllocations(
  totalAmount: number,
  participantIds: readonly string[]
): SplitBillAllocation[] {
  if (
    !Number.isSafeInteger(totalAmount) ||
    totalAmount <= 0 ||
    totalAmount > MAX_IDR_AMOUNT
  ) {
    throw new Error(
      `Nominal transaksi harus bilangan bulat antara 1 dan ${MAX_IDR_AMOUNT}.`
    );
  }
  if (participantIds.length === 0) {
    throw new Error('Pilih minimal 1 peserta untuk pembagian rata.');
  }
  const uniqueIds = new Set(participantIds);
  if (uniqueIds.size !== participantIds.length) {
    throw new Error('Daftar peserta transaksi tidak boleh duplikat.');
  }

  const count = participantIds.length;
  const baseShare = Math.floor(totalAmount / count);
  const remainder = totalAmount % count;

  return participantIds.map((participantId, index) => ({
    participantId,
    amount: index < remainder ? baseShare + 1 : baseShare,
  }));
}

/** Validates custom non-negative integer allocations so their sum matches the transaction amount. */
export function validateCustomAllocations(
  totalAmount: number,
  participantIds: readonly string[],
  rawAllocations: Readonly<Record<string, number>>
): CustomAllocationValidation {
  if (
    !Number.isSafeInteger(totalAmount) ||
    totalAmount <= 0 ||
    totalAmount > MAX_IDR_AMOUNT
  ) {
    return {
      valid: false,
      allocations: [],
      sum: 0,
      diff: 0,
      error: 'Masukkan nominal transaksi yang valid (lebih dari Rp0).',
    };
  }
  if (participantIds.length === 0) {
    return {
      valid: false,
      allocations: [],
      sum: 0,
      diff: totalAmount,
      error: 'Pilih minimal 1 peserta yang ikut patungan.',
    };
  }

  const allocations: SplitBillAllocation[] = [];
  let sum = 0;

  for (const participantId of participantIds) {
    const raw = rawAllocations[participantId] ?? 0;
    if (!Number.isSafeInteger(raw) || raw < 0 || raw > MAX_IDR_AMOUNT) {
      return {
        valid: false,
        allocations: [],
        sum: 0,
        diff: totalAmount,
        error: 'Nominal bagian setiap peserta harus bilangan bulat non-negatif.',
      };
    }
    sum += raw;
    allocations.push({ participantId, amount: raw });
  }

  const diff = totalAmount - sum;
  if (diff > 0) {
    return {
      valid: false,
      allocations,
      sum,
      diff,
      error: `Total pembagian custom kurang ${formatIdr(diff)} dari nominal transaksi.`,
    };
  }
  if (diff < 0) {
    return {
      valid: false,
      allocations,
      sum,
      diff,
      error: `Total pembagian custom melebihi nominal transaksi sebesar ${formatIdr(Math.abs(diff))}.`,
    };
  }

  return { valid: true, allocations, sum, diff: 0, error: null };
}

/** Validates a transaction input against session participants and computes exact integer allocations. */
export function buildValidatedTransactionAllocations(
  input: SplitBillTransactionInput,
  sessionParticipants: readonly SplitBillParticipant[]
): TransactionValidationResult {
  const name = input.name.trim();
  if (!name) {
    return {
      valid: false,
      error: 'Nama transaksi tidak boleh kosong.',
      allocations: [],
    };
  }
  if (
    !Number.isSafeInteger(input.amount) ||
    input.amount <= 0 ||
    input.amount > MAX_IDR_AMOUNT
  ) {
    return {
      valid: false,
      error: 'Nominal transaksi harus bilangan bulat lebih dari Rp0.',
      allocations: [],
    };
  }

  const participantSet = new Set(sessionParticipants.map((p) => p.id));
  if (!input.payerId || !participantSet.has(input.payerId)) {
    return {
      valid: false,
      error: 'Pilih pembayar (payer) dari daftar peserta sesi.',
      allocations: [],
    };
  }

  const dedupedParticipantIds = Array.from(new Set(input.participantIds));
  if (
    dedupedParticipantIds.length === 0 ||
    dedupedParticipantIds.some((id) => !participantSet.has(id))
  ) {
    return {
      valid: false,
      error: 'Pilih minimal 1 peserta yang ikut menanggung transaksi ini.',
      allocations: [],
    };
  }

  if (input.splitMethod === 'equal') {
    const allocations = computeEqualAllocations(input.amount, dedupedParticipantIds);
    return { valid: true, error: null, allocations };
  }

  const customResult = validateCustomAllocations(
    input.amount,
    dedupedParticipantIds,
    input.customAllocations ?? {}
  );
  return {
    valid: customResult.valid,
    error: customResult.error,
    allocations: customResult.allocations,
  };
}

/** Validates that a session is ready for settlement calculation and completion. */
export function validateSessionForSettlement(session: {
  readonly name: string;
  readonly participants: readonly SplitBillParticipant[];
  readonly transactions: readonly SplitBillTransaction[];
}): string | null {
  if (!session.name.trim()) {
    return 'Isi nama sesi terlebih dahulu sebelum menyelesaikan split bill.';
  }
  if (session.participants.length < 2) {
    return 'Minimal 2 peserta diperlukan untuk menyelesaikan split bill.';
  }
  if (session.transactions.length === 0) {
    return 'Tambahkan minimal 1 transaksi sebelum menyelesaikan split bill.';
  }

  const participantSet = new Set(session.participants.map((p) => p.id));
  for (const tx of session.transactions) {
    if (!Number.isSafeInteger(tx.amount) || tx.amount <= 0) {
      return `Transaksi "${tx.name}" memiliki nominal yang tidak valid.`;
    }
    if (!participantSet.has(tx.payerId)) {
      return `Pembayar pada transaksi "${tx.name}" tidak terdaftar di sesi.`;
    }
    if (tx.participantIds.length === 0) {
      return `Transaksi "${tx.name}" belum memiliki peserta.`;
    }
    let allocSum = 0;
    for (const alloc of tx.allocations) {
      if (!participantSet.has(alloc.participantId)) {
        return `Alokasi pada transaksi "${tx.name}" merujuk peserta yang tidak ada.`;
      }
      if (!Number.isSafeInteger(alloc.amount) || alloc.amount < 0) {
        return `Alokasi pada transaksi "${tx.name}" tidak valid.`;
      }
      allocSum += alloc.amount;
    }
    if (allocSum !== tx.amount) {
      return `Total pembagian pada transaksi "${tx.name}" tidak sama dengan nominal transaksi.`;
    }
  }

  return null;
}

interface RawBalanceNode {
  readonly participantId: string;
  readonly name: string;
  net: number;
}

function pairExactOpposites(
  nodes: readonly RawBalanceNode[]
): { readonly matched: SettlementTransfer[]; readonly remaining: RawBalanceNode[] } {
  const active = nodes.map((n) => ({ ...n }));
  const matched: SettlementTransfer[] = [];

  for (let i = 0; i < active.length; i += 1) {
    const a = active[i]!;
    if (a.net === 0) continue;
    for (let j = i + 1; j < active.length; j += 1) {
      const b = active[j]!;
      if (b.net === 0) continue;
      if (a.net + b.net === 0) {
        const debtor = a.net < 0 ? a : b;
        const creditor = a.net > 0 ? a : b;
        matched.push({
          fromParticipantId: debtor.participantId,
          fromName: debtor.name,
          toParticipantId: creditor.participantId,
          toName: creditor.name,
          amount: creditor.net,
        });
        a.net = 0;
        b.net = 0;
        break;
      }
    }
  }

  return {
    matched,
    remaining: active.filter((n) => n.net !== 0),
  };
}

function solveMinCashFlowExact(nodes: readonly RawBalanceNode[]): SettlementTransfer[] {
  const sorted = [...nodes].sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  const balances = sorted.map((n) => n.net);
  let bestTransfers: SettlementTransfer[] = solveMinCashFlowGreedy(sorted);
  let steps = 0;

  function dfs(startIdx: number, current: SettlementTransfer[]): void {
    if (steps >= MAX_DFS_STEPS) return;
    steps += 1;

    let idx = startIdx;
    while (idx < balances.length && balances[idx] === 0) {
      idx += 1;
    }

    if (idx === balances.length) {
      if (current.length < bestTransfers.length) {
        bestTransfers = [...current];
      }
      return;
    }

    // Even in the best case, settling any remaining non-zero nodes takes at least 1 more transfer.
    if (current.length + 1 >= bestTransfers.length) {
      return;
    }

    const currVal = balances[idx]!;
    const triedOpponentValues = new Set<number>();

    for (let j = idx + 1; j < balances.length; j += 1) {
      const oppVal = balances[j]!;
      if (oppVal === 0 || (currVal > 0 && oppVal > 0) || (currVal < 0 && oppVal < 0)) {
        continue;
      }
      if (triedOpponentValues.has(oppVal)) {
        continue;
      }
      triedOpponentValues.add(oppVal);

      const absCurr = Math.abs(currVal);
      const absOpp = Math.abs(oppVal);
      const amount = Math.min(absCurr, absOpp);
      const fromNode = currVal < 0 ? sorted[idx]! : sorted[j]!;
      const toNode = currVal > 0 ? sorted[idx]! : sorted[j]!;

      current.push({
        fromParticipantId: fromNode.participantId,
        fromName: fromNode.name,
        toParticipantId: toNode.participantId,
        toName: toNode.name,
        amount,
      });

      if (absCurr <= absOpp) {
        balances[idx] = 0;
        balances[j] = oppVal + currVal;
        dfs(idx + 1, current);
      } else {
        balances[idx] = currVal + oppVal;
        balances[j] = 0;
        dfs(idx, current);
      }

      balances[idx] = currVal;
      balances[j] = oppVal;
      current.pop();
    }
  }

  dfs(0, []);
  return bestTransfers;
}

function solveMinCashFlowGreedy(nodes: readonly RawBalanceNode[]): SettlementTransfer[] {
  const debtors = nodes
    .filter((n) => n.net < 0)
    .map((n) => ({ ...n, remaining: -n.net }))
    .sort((a, b) => b.remaining - a.remaining);
  const creditors = nodes
    .filter((n) => n.net > 0)
    .map((n) => ({ ...n, remaining: n.net }))
    .sort((a, b) => b.remaining - a.remaining);

  const transfers: SettlementTransfer[] = [];
  let di = 0;
  let ci = 0;

  while (di < debtors.length && ci < creditors.length) {
    const debtor = debtors[di]!;
    const creditor = creditors[ci]!;
    const amount = Math.min(debtor.remaining, creditor.remaining);

    if (amount > 0) {
      transfers.push({
        fromParticipantId: debtor.participantId,
        fromName: debtor.name,
        toParticipantId: creditor.participantId,
        toName: creditor.name,
        amount,
      });
      debtor.remaining -= amount;
      creditor.remaining -= amount;
    }

    if (debtor.remaining === 0) di += 1;
    if (creditor.remaining === 0) ci += 1;
  }

  return transfers;
}

/**
 * Aggregates all session transactions, verifies zero-sum integer net balances,
 * and produces minimized transfer instructions.
 */
export function calculateSettlement(session: {
  readonly id: string;
  readonly name: string;
  readonly participants: readonly SplitBillParticipant[];
  readonly transactions: readonly SplitBillTransaction[];
}): SettlementResult {
  const validationError = validateSessionForSettlement(session);
  if (validationError) {
    throw new Error(validationError);
  }

  const paidById = new Map<string, number>();
  const shareById = new Map<string, number>();
  for (const p of session.participants) {
    paidById.set(p.id, 0);
    shareById.set(p.id, 0);
  }

  let totalAmount = 0;
  for (const tx of session.transactions) {
    totalAmount += tx.amount;
    paidById.set(tx.payerId, (paidById.get(tx.payerId) ?? 0) + tx.amount);
    for (const alloc of tx.allocations) {
      shareById.set(
        alloc.participantId,
        (shareById.get(alloc.participantId) ?? 0) + alloc.amount
      );
    }
  }

  const balances: ParticipantBalance[] = session.participants.map((p) => {
    const totalPaid = paidById.get(p.id) ?? 0;
    const totalShare = shareById.get(p.id) ?? 0;
    return {
      participantId: p.id,
      name: p.name.trim(),
      totalPaid,
      totalShare,
      netBalance: totalPaid - totalShare,
    };
  });

  const netSum = balances.reduce((acc, b) => acc + b.netBalance, 0);
  if (netSum !== 0) {
    throw new Error(
      `Invariant failure: sum of net balances must equal 0, got ${netSum}`
    );
  }

  const nonZeroNodes: RawBalanceNode[] = balances
    .filter((b) => b.netBalance !== 0)
    .map((b) => ({
      participantId: b.participantId,
      name: b.name,
      net: b.netBalance,
    }));

  const { matched, remaining } = pairExactOpposites(nonZeroNodes);
  const restTransfers =
    remaining.length === 0
      ? []
      : remaining.length <= EXACT_MIN_TRANSFER_THRESHOLD
      ? solveMinCashFlowExact(remaining)
      : solveMinCashFlowGreedy(remaining);

  const transfers = [...matched, ...restTransfers].sort(
    (a, b) => b.amount - a.amount || a.fromName.localeCompare(b.fromName)
  );

  return {
    sessionId: session.id,
    sessionName: session.name.trim(),
    participantCount: session.participants.length,
    transactionCount: session.transactions.length,
    totalAmount,
    balances,
    transfers,
  };
}
