import { describe, expect, test } from '@jest/globals';
import { createNodeSqliteExecutor } from '../../db/__tests__/nodeSqliteAdapter';
import { migrateDatabase } from '../../db/migrations';
import { createBudgetLedger } from '../../ledger/budgetLedger';
import { calculateSettlement, computeEqualAllocations } from '../calculator';
import {
  createEmptyDraft,
  createSqliteSplitBillStore,
  migrateSplitBillDatabase,
} from '../storage';
import type { CompletedSplitBillSession, SplitBillDraft } from '../types';

describe('Split Bill isolated SQLite persistence', () => {
  test('persists draft and completed history across store reloads without touching main personal ledger', async () => {
    const ledgerDb = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(ledgerDb, { enableWal: false, seedDefaultRules: false });
    const ledger = createBudgetLedger(ledgerDb);

    const splitDb = createNodeSqliteExecutor(':memory:');
    await migrateSplitBillDatabase(splitDb, false);
    const store1 = createSqliteSplitBillStore(splitDb);

    const draft: SplitBillDraft = {
      id: 'sess_1',
      name: 'Makan Malam',
      participants: [
        { id: 'p1', name: 'Azizah' },
        { id: 'p2', name: 'Daffa' },
      ],
      transactions: [
        {
          id: 'tx1',
          name: 'Sate',
          amount: 80_000,
          payerId: 'p1',
          participantIds: ['p1', 'p2'],
          splitMethod: 'equal',
          allocations: computeEqualAllocations(80_000, ['p1', 'p2']),
          imageUri: 'data:image/png;base64,iVBORw0KGgo=',
          createdAtMs: 1000,
        },
      ],
      createdAtMs: 1000,
      updatedAtMs: 2000,
    };

    await store1.saveDraft(draft);

    // Reload from same DB (simulating page refresh mid-session).
    const store2 = createSqliteSplitBillStore(splitDb);
    const reloaded = await store2.loadState();
    expect(reloaded.draft.name).toBe('Makan Malam');
    expect(reloaded.draft.participants).toHaveLength(2);
    expect(reloaded.draft.transactions).toHaveLength(1);
    expect(reloaded.draft.transactions[0]?.imageUri).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    );
    expect(reloaded.history).toHaveLength(0);

    // Complete session and verify history persistence + draft reset.
    const settlement = calculateSettlement(draft);
    const completed: CompletedSplitBillSession = {
      id: draft.id,
      name: draft.name,
      createdAtMs: draft.createdAtMs,
      completedAtMs: 3000,
      localDate: '2026-12-20' as CompletedSplitBillSession['localDate'],
      participants: draft.participants,
      transactions: draft.transactions,
      settlement,
    };
    const nextDraft = createEmptyDraft(new Date(3000));
    await store2.saveCompletedAndResetDraft(completed, nextDraft);

    const store3 = createSqliteSplitBillStore(splitDb);
    const afterComplete = await store3.loadState();
    expect(afterComplete.draft.name).toBe('');
    expect(afterComplete.draft.participants).toHaveLength(0);
    expect(afterComplete.draft.transactions).toHaveLength(0);
    expect(afterComplete.history).toHaveLength(1);
    expect(afterComplete.history[0]?.settlement.transfers).toHaveLength(1);
    expect(afterComplete.history[0]?.transactions[0]?.imageUri).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    );

    // Delete history item cleanly.
    await store3.deleteHistorySession('sess_1');
    const afterDelete = await store3.loadState();
    expect(afterDelete.history).toHaveLength(0);

    // Confirm main personal finance ledger remained completely isolated.
    const todayTx = await ledger.getTodayTransactions();
    const snap = await ledger.getQuotaSnapshot();
    expect(todayTx).toHaveLength(0);
    expect(snap.spent).toBe(0);
  });
});
