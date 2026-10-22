export type TransactionType = "Income" | "Expense" | "Transfer In" | "Transfer Out";

export interface Transaction {
  index: string;
  yearMonth: string;
  /** When the purchase happened — what spending figures bucket on. */
  date: Date | null;
  /**
   * When the money actually left or reached the account (a card purchase paid
   * a month later, one installment of several) — what balances bucket on.
   * Null means the same day as `date`; use `balanceDate()` rather than reading it.
   */
  paidDate: Date | null;
  rawDate: string;
  type: TransactionType;
  asset: string;
  category: string;
  subCategory: string;
  description: string;
  amount: number;
  status: boolean;
}
