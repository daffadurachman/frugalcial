import type { TransactionCategory, TransactionType } from '../domain/types';

export const CATEGORY_KEYWORD_PATTERNS = {
  transport:
    '\\b(?:goride|gocar|grabbike|grabcar|bluebird|maxim|indrive|kai|commuter|mrt|lrt|transjakarta|e-toll|tol|pertamina|shell|spbu|parkir|bensin|tiket\\s+kereta|tiket\\s+pesawat|tiket\\s+bus)\\b',
  tagihan:
    '\\b(?:pln|token\\s+listrik|pdam|bpjs|indihome|biznet|myrepublic|telkomsel|indosat|xl|tri|smartfren|pulsa|paket\\s+data|tagihan|iuran|wifi|cicilan|asuransi|kos|kost)\\b',
  makan:
    '\\b(?:gofood|grabfood|shopeefood|warteg|warung|resto|restoran|rumah\\s+makan|bakmi|mie|ayam|soto|bakso|nasi|padang|sate|kantin|hokben|mcd|kfc|solaria|sushi|pizza)\\b',
  jajan:
    '\\b(?:kopi|coffee|cafe|kafe|boba|teh|matcha|eskrim|es\\s+krim|snack|jajan|indomaret|alfamart|alfamidi|lawson|familymart|starbucks|fore|kenangan|tuku|janji\\s+jiwa|roti|bakery|martabak|chatime|mixue)\\b',
  lainnya:
    '\\b(?:transfer|kirim\\s+dana|kirim\\s+uang|tarik\\s+tunai)\\b',
} as const;

const COMPILED_RULES: readonly {
  readonly category: TransactionCategory;
  readonly regex: RegExp;
}[] = [
  { category: 'transport', regex: new RegExp(CATEGORY_KEYWORD_PATTERNS.transport, 'i') },
  { category: 'tagihan', regex: new RegExp(CATEGORY_KEYWORD_PATTERNS.tagihan, 'i') },
  { category: 'makan', regex: new RegExp(CATEGORY_KEYWORD_PATTERNS.makan, 'i') },
  { category: 'jajan', regex: new RegExp(CATEGORY_KEYWORD_PATTERNS.jajan, 'i') },
  { category: 'lainnya', regex: new RegExp(CATEGORY_KEYWORD_PATTERNS.lainnya, 'i') },
];

/** Classifies a transaction notification locally using ReDoS-safe Indonesian merchant keywords. */
export function classifyTransactionCategory(
  text: string,
  txType: TransactionType
): TransactionCategory {
  if (txType === 'income') {
    return 'lainnya';
  }
  const sample = text.slice(0, 512);
  for (const rule of COMPILED_RULES) {
    if (rule.regex.test(sample)) {
      return rule.category;
    }
  }
  return 'jajan';
}
