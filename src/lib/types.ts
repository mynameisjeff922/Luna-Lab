export type TransactionType = "Income" | "Expense" | "Transfer In" | "Transfer Out";

export interface Transaction {
  index: string;
  yearMonth: string;
  date: Date | null;
  rawDate: string;
  type: TransactionType;
  asset: string;
  category: string;
  subCategory: string;
  description: string;
  amount: number;
  status: boolean;
}
