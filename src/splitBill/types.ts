import type { LocalDate } from '../domain/types';

export type SplitMethod = 'equal' | 'custom';

export interface SplitBillParticipant {
  readonly id: string;
  readonly name: string;
}

export interface SplitBillAllocation {
  readonly participantId: string;
  readonly amount: number;
}

export interface SplitBillTransaction {
  readonly id: string;
  readonly name: string;
  readonly amount: number;
  readonly payerId: string;
  readonly participantIds: readonly string[];
  readonly splitMethod: SplitMethod;
  readonly allocations: readonly SplitBillAllocation[];
  readonly imageUri?: string | null;
  readonly createdAtMs: number;
}

export interface SplitBillTransactionInput {
  readonly name: string;
  readonly amount: number;
  readonly payerId: string;
  readonly participantIds: readonly string[];
  readonly splitMethod: SplitMethod;
  readonly customAllocations?: Readonly<Record<string, number>>;
  readonly imageUri?: string | null;
}

export interface ParticipantBalance {
  readonly participantId: string;
  readonly name: string;
  readonly totalPaid: number;
  readonly totalShare: number;
  readonly netBalance: number;
}

export interface SettlementTransfer {
  readonly fromParticipantId: string;
  readonly fromName: string;
  readonly toParticipantId: string;
  readonly toName: string;
  readonly amount: number;
}

export interface SettlementResult {
  readonly sessionId: string;
  readonly sessionName: string;
  readonly participantCount: number;
  readonly transactionCount: number;
  readonly totalAmount: number;
  readonly balances: readonly ParticipantBalance[];
  readonly transfers: readonly SettlementTransfer[];
}

export interface SplitBillDraft {
  readonly id: string;
  readonly name: string;
  readonly participants: readonly SplitBillParticipant[];
  readonly transactions: readonly SplitBillTransaction[];
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
}

export interface CompletedSplitBillSession {
  readonly id: string;
  readonly name: string;
  readonly createdAtMs: number;
  readonly completedAtMs: number;
  readonly localDate: LocalDate;
  readonly participants: readonly SplitBillParticipant[];
  readonly transactions: readonly SplitBillTransaction[];
  readonly settlement: SettlementResult;
}
