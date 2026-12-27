export type UserRole = 'MEMBER' | 'LIBRARIAN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface Book {
  id: string;
  isbn: string;
  title: string;
  author: string;
  category: string;
  coverUrl?: string | null;
  totalCopies: number;
  availableCopies: number;
  createdAt: string;
}

export type LoanStatus = 'BORROWED' | 'RETURNED' | 'OVERDUE';

export interface Loan {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  bookId: string;
  bookTitle: string;
  bookCategory: string;
  borrowedAt: string;
  dueDate: string;
  returnedAt?: string | null;
  status: LoanStatus;
}

export type NotificationType = 'LOAN_CREATED' | 'LOAN_RETURNED' | 'LOAN_OVERDUE';

export interface NotificationItem {
  id: string;
  userId: string;
  loanId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface LoanReportSummary {
  totalLoans: number;
  activeLoans: number;
  overdueLoans: number;
  returnedLoans: number;
  mostBorrowedBooks: Array<{ bookTitle: string; count: number }>;
}

export interface LoanReportResponse {
  summary: LoanReportSummary;
  loans: Loan[];
}
