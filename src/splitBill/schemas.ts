import { z } from 'zod';
import { parseLocalDate } from '../domain/dates';
import { MAX_IDR_AMOUNT } from '../domain/idr';

const PositiveIdrSchema = z.number().int().min(1).max(MAX_IDR_AMOUNT);
const NonNegativeIdrSchema = z.number().int().min(0).max(MAX_IDR_AMOUNT);
export const MAX_IMAGE_DATA_URL_LENGTH = 1_500_000;

const LocalDateStringSchema = z
  .string()
  .refine((val) => {
    try {
      parseLocalDate(val);
      return true;
    } catch {
      return false;
    }
  }, 'Invalid YYYY-MM-DD local date')
  .transform((val) => parseLocalDate(val));

export const SplitMethodSchema = z.enum(['equal', 'custom']);

export const SplitBillParticipantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
});

export const SplitBillAllocationSchema = z.object({
  participantId: z.string().min(1),
  amount: NonNegativeIdrSchema,
});

export const SplitBillTransactionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  amount: PositiveIdrSchema,
  payerId: z.string().min(1),
  participantIds: z.array(z.string().min(1)).min(1),
  splitMethod: SplitMethodSchema,
  allocations: z.array(SplitBillAllocationSchema).min(1),
  imageUri: z.string().max(MAX_IMAGE_DATA_URL_LENGTH).nullable().optional(),
  createdAtMs: z.number().int().min(0),
});

export const SplitBillDraftSchema = z.object({
  id: z.string().min(1),
  name: z.string().max(100),
  participants: z.array(SplitBillParticipantSchema),
  transactions: z.array(SplitBillTransactionSchema),
  createdAtMs: z.number().int().min(0),
  updatedAtMs: z.number().int().min(0),
});

export const ParticipantBalanceSchema = z.object({
  participantId: z.string().min(1),
  name: z.string().min(1),
  totalPaid: NonNegativeIdrSchema,
  totalShare: NonNegativeIdrSchema,
  netBalance: z.number().int(),
});

export const SettlementTransferSchema = z.object({
  fromParticipantId: z.string().min(1),
  fromName: z.string().min(1),
  toParticipantId: z.string().min(1),
  toName: z.string().min(1),
  amount: PositiveIdrSchema,
});

export const SettlementResultSchema = z.object({
  sessionId: z.string().min(1),
  sessionName: z.string().min(1),
  participantCount: z.number().int().min(2),
  transactionCount: z.number().int().min(1),
  totalAmount: PositiveIdrSchema,
  balances: z.array(ParticipantBalanceSchema).min(2),
  transfers: z.array(SettlementTransferSchema),
});

export const CompletedSplitBillSessionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  createdAtMs: z.number().int().min(0),
  completedAtMs: z.number().int().min(0),
  localDate: LocalDateStringSchema,
  participants: z.array(SplitBillParticipantSchema).min(2),
  transactions: z.array(SplitBillTransactionSchema).min(1),
  settlement: SettlementResultSchema,
});
