import { describe, expect, test } from '@jest/globals';
import {
  buildValidatedTransactionAllocations,
  calculateSettlement,
  computeEqualAllocations,
  findParticipantUsage,
  parseBulkParticipantNames,
  validateCustomAllocations,
  validateParticipantName,
  validateSessionForSettlement,
} from '../calculator';
import type { SplitBillParticipant, SplitBillTransaction } from '../types';

const PARTICIPANTS: readonly SplitBillParticipant[] = [
  { id: 'p_a', name: 'Azizah' },
  { id: 'p_b', name: 'Daffa' },
  { id: 'p_c', name: 'Bima' },
  { id: 'p_d', name: 'Citra' },
];

describe('Split Bill calculator & settlement engine', () => {
  test('computeEqualAllocations distributes remainder deterministically with exact integer sum', () => {
    const shares = computeEqualAllocations(10_000, ['p_a', 'p_b', 'p_c']);
    expect(shares).toEqual([
      { participantId: 'p_a', amount: 3_334 },
      { participantId: 'p_b', amount: 3_333 },
      { participantId: 'p_c', amount: 3_333 },
    ]);
    expect(shares.reduce((acc, s) => acc + s.amount, 0)).toBe(10_000);
  });

  test('validateCustomAllocations rejects negative, decimal, under-sum, and over-sum splits', () => {
    const negative = validateCustomAllocations(50_000, ['p_a', 'p_b'], {
      p_a: -10_000,
      p_b: 60_000,
    });
    expect(negative.valid).toBe(false);
    expect(negative.error).toContain('non-negatif');

    const decimal = validateCustomAllocations(50_000, ['p_a', 'p_b'], {
      p_a: 25_000.5,
      p_b: 24_999.5,
    });
    expect(decimal.valid).toBe(false);

    const under = validateCustomAllocations(50_000, ['p_a', 'p_b'], {
      p_a: 20_000,
      p_b: 20_000,
    });
    expect(under.valid).toBe(false);
    expect(under.diff).toBe(10_000);
    expect(under.error).toContain('kurang Rp10.000');

    const over = validateCustomAllocations(50_000, ['p_a', 'p_b'], {
      p_a: 30_000,
      p_b: 25_000,
    });
    expect(over.valid).toBe(false);
    expect(over.diff).toBe(-5_000);
    expect(over.error).toContain('melebihi');

    const exact = validateCustomAllocations(50_000, ['p_a', 'p_b'], {
      p_a: 35_000,
      p_b: 15_000,
    });
    expect(exact.valid).toBe(true);
    expect(exact.diff).toBe(0);
    expect(exact.error).toBeNull();
  });

  test('validates participant uniqueness case-insensitively and checks transaction usage', () => {
    expect(validateParticipantName('  ', PARTICIPANTS).valid).toBe(false);
    expect(validateParticipantName('azizah', PARTICIPANTS).valid).toBe(false);
    expect(validateParticipantName('Raka', PARTICIPANTS)).toEqual({
      valid: true,
      trimmed: 'Raka',
      error: null,
    });

    const tx: SplitBillTransaction = {
      id: 't1',
      name: 'Kopi',
      amount: 30_000,
      payerId: 'p_a',
      participantIds: ['p_b', 'p_c'],
      splitMethod: 'equal',
      allocations: computeEqualAllocations(30_000, ['p_b', 'p_c']),
      createdAtMs: 1000,
    };
    expect(findParticipantUsage('p_a', [tx])).toHaveLength(1);
    expect(findParticipantUsage('p_b', [tx])).toHaveLength(1);
    expect(findParticipantUsage('p_d', [tx])).toHaveLength(0);
  });

  test('parseBulkParticipantNames splits by comma, trims, ignores blanks, and deduplicates case-insensitively', () => {
    const res = parseBulkParticipantNames(
      '  hanif , , Yaya, HANIF, azizah, zahra , ',
      PARTICIPANTS
    );
    expect(res.error).toBeNull();
    expect(res.validNames).toEqual(['hanif', 'Yaya', 'zahra']);
    expect(res.skippedDuplicates).toEqual(['HANIF', 'azizah']);

    const empty = parseBulkParticipantNames(' ,  , ', PARTICIPANTS);
    expect(empty.validNames).toEqual([]);
    expect(empty.error).toContain('tidak boleh kosong');

    const allDup = parseBulkParticipantNames('Azizah, daffa', PARTICIPANTS);
    expect(allDup.validNames).toEqual([]);
    expect(allDup.error).toContain('sudah ada');
  });

  test('handles payer excluded from participants and payer included across multiple transactions', () => {
    // Tx1: Azizah pays 100,000 for Daffa & Bima only (Azizah excluded).
    // Tx2: Azizah pays 90,000 for Azizah, Daffa, Bima (30,000 each).
    // Tx3: Citra pays 20,000 for Citra & Daffa custom (Citra 5,000, Daffa 15,000).
    // Totals:
    // Azizah: paid 190,000, share 30,000 => net +160,000
    // Citra:  paid 20,000,  share 5,000  => net +15,000
    // Daffa:  paid 0,       share 50,000 + 30,000 + 15,000 = 95,000 => net -95,000
    // Bima:   paid 0,       share 50,000 + 30,000 = 80,000 => net -80,000
    const tx1Alloc = buildValidatedTransactionAllocations(
      {
        name: 'Tiket Masuk',
        amount: 100_000,
        payerId: 'p_a',
        participantIds: ['p_b', 'p_c'],
        splitMethod: 'equal',
      },
      PARTICIPANTS
    );
    const tx2Alloc = buildValidatedTransactionAllocations(
      {
        name: 'Makan Siang',
        amount: 90_000,
        payerId: 'p_a',
        participantIds: ['p_a', 'p_b', 'p_c'],
        splitMethod: 'equal',
      },
      PARTICIPANTS
    );
    const tx3Alloc = buildValidatedTransactionAllocations(
      {
        name: 'Parkir & Minum',
        amount: 20_000,
        payerId: 'p_d',
        participantIds: ['p_d', 'p_b'],
        splitMethod: 'custom',
        customAllocations: { p_d: 5_000, p_b: 15_000 },
      },
      PARTICIPANTS
    );

    const transactions: SplitBillTransaction[] = [
      {
        id: 't1',
        name: 'Tiket Masuk',
        amount: 100_000,
        payerId: 'p_a',
        participantIds: ['p_b', 'p_c'],
        splitMethod: 'equal',
        allocations: tx1Alloc.allocations,
        createdAtMs: 1,
      },
      {
        id: 't2',
        name: 'Makan Siang',
        amount: 90_000,
        payerId: 'p_a',
        participantIds: ['p_a', 'p_b', 'p_c'],
        splitMethod: 'equal',
        allocations: tx2Alloc.allocations,
        createdAtMs: 2,
      },
      {
        id: 't3',
        name: 'Parkir & Minum',
        amount: 20_000,
        payerId: 'p_d',
        participantIds: ['p_d', 'p_b'],
        splitMethod: 'custom',
        allocations: tx3Alloc.allocations,
        createdAtMs: 3,
      },
    ];

    const result = calculateSettlement({
      id: 'sess_1',
      name: 'Trip Bogor',
      participants: PARTICIPANTS,
      transactions,
    });

    expect(result.totalAmount).toBe(210_000);
    expect(result.transactionCount).toBe(3);
    expect(result.participantCount).toBe(4);

    const byId = new Map(result.balances.map((b) => [b.participantId, b]));
    expect(byId.get('p_a')?.netBalance).toBe(160_000);
    expect(byId.get('p_d')?.netBalance).toBe(15_000);
    expect(byId.get('p_b')?.netBalance).toBe(-95_000);
    expect(byId.get('p_c')?.netBalance).toBe(-80_000);

    const netSum = result.balances.reduce((acc, b) => acc + b.netBalance, 0);
    expect(netSum).toBe(0);

    // Apply transfers and confirm every balance settles strictly to 0.
    const simulated = new Map(
      result.balances.map((b) => [b.participantId, b.netBalance])
    );
    for (const tr of result.transfers) {
      expect(tr.amount).toBeGreaterThan(0);
      simulated.set(
        tr.fromParticipantId,
        (simulated.get(tr.fromParticipantId) ?? 0) + tr.amount
      );
      simulated.set(
        tr.toParticipantId,
        (simulated.get(tr.toParticipantId) ?? 0) - tr.amount
      );
    }
    for (const val of simulated.values()) {
      expect(val).toBe(0);
    }
    expect(result.transfers.length).toBeLessThanOrEqual(3);
  });

  test('minimizes transfers via exact subset matching when 5 participants split cleanly', () => {
    const fivePeople: SplitBillParticipant[] = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
      { id: 'c', name: 'C' },
      { id: 'd', name: 'D' },
      { id: 'e', name: 'E' },
    ];
    // Net desired: A(+60k), B(+40k), C(-30k), D(-30k), E(-40k)
    // Optimal transfers = 3: E->B(40k), C->A(30k), D->A(30k).
    const transactions: SplitBillTransaction[] = [
      {
        id: 't1',
        name: 'Bill 1',
        amount: 60_000,
        payerId: 'a',
        participantIds: ['c', 'd'],
        splitMethod: 'equal',
        allocations: [
          { participantId: 'c', amount: 30_000 },
          { participantId: 'd', amount: 30_000 },
        ],
        createdAtMs: 1,
      },
      {
        id: 't2',
        name: 'Bill 2',
        amount: 40_000,
        payerId: 'b',
        participantIds: ['e'],
        splitMethod: 'equal',
        allocations: [{ participantId: 'e', amount: 40_000 }],
        createdAtMs: 2,
      },
    ];

    const result = calculateSettlement({
      id: 's_opt',
      name: 'Optimal',
      participants: fivePeople,
      transactions,
    });
    expect(result.transfers).toHaveLength(3);
  });

  test('handles zero net balance for individual and entire session cleanly', () => {
    const twoPeople = PARTICIPANTS.slice(0, 2);
    const transactions: SplitBillTransaction[] = [
      {
        id: 't1',
        name: 'Kopi Pagi',
        amount: 50_000,
        payerId: 'p_a',
        participantIds: ['p_a', 'p_b'],
        splitMethod: 'equal',
        allocations: [
          { participantId: 'p_a', amount: 25_000 },
          { participantId: 'p_b', amount: 25_000 },
        ],
        createdAtMs: 1,
      },
      {
        id: 't2',
        name: 'Kopi Sore',
        amount: 50_000,
        payerId: 'p_b',
        participantIds: ['p_a', 'p_b'],
        splitMethod: 'equal',
        allocations: [
          { participantId: 'p_a', amount: 25_000 },
          { participantId: 'p_b', amount: 25_000 },
        ],
        createdAtMs: 2,
      },
    ];

    const result = calculateSettlement({
      id: 's_zero',
      name: 'Impas',
      participants: twoPeople,
      transactions,
    });
    expect(result.balances.every((b) => b.netBalance === 0)).toBe(true);
    expect(result.transfers).toEqual([]);
  });

  test('blocks settlement when session name missing, < 2 participants, or 0 transactions', () => {
    expect(
      validateSessionForSettlement({
        name: '  ',
        participants: PARTICIPANTS.slice(0, 2),
        transactions: [],
      })
    ).toContain('nama sesi');

    expect(
      validateSessionForSettlement({
        name: 'Solo',
        participants: PARTICIPANTS.slice(0, 1),
        transactions: [],
      })
    ).toContain('Minimal 2 peserta');

    expect(
      validateSessionForSettlement({
        name: 'Kosong',
        participants: PARTICIPANTS.slice(0, 2),
        transactions: [],
      })
    ).toContain('minimal 1 transaksi');
  });
});
