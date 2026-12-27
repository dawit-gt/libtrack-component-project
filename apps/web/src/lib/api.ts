import {
  Book,
  Loan,
  LoanReportResponse,
  NotificationItem,
  User,
} from '@/types';

const AUTH_URL =
  process.env.NEXT_PUBLIC_AUTH_URL || 'http://localhost:3001';
const CATALOGUE_URL =
  process.env.NEXT_PUBLIC_CATALOGUE_URL || 'http://localhost:3002';
const BORROWING_URL =
  process.env.NEXT_PUBLIC_BORROWING_URL || 'http://localhost:3003';
const NOTIFICATION_URL =
  process.env.NEXT_PUBLIC_NOTIFICATION_URL || 'http://localhost:3004';
const REPORTS_URL =
  process.env.NEXT_PUBLIC_REPORTS_URL || 'http://localhost:3005';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(url, options);
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const errObj = data as { message?: string | string[]; error?: string } | null;
    const rawMessage = Array.isArray(errObj?.message)
      ? errObj?.message.join(', ')
      : errObj?.message || errObj?.error || `Request failed (${res.status})`;
    throw new ApiError(rawMessage, res.status);
  }

  return data as T;
}

function authHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function loginRequest(
  email: string,
  password: string,
): Promise<{ accessToken: string; user: User }> {
  return requestJson(`${AUTH_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchBooks(
  token: string,
  params?: { search?: string; category?: string },
): Promise<Book[]> {
  const query = new URLSearchParams();
  if (params?.search?.trim()) query.set('search', params.search.trim());
  if (params?.category?.trim() && params.category !== 'ALL') {
    query.set('category', params.category.trim());
  }
  const qs = query.toString();
  return requestJson(`${CATALOGUE_URL}/books${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(token),
  });
}

export async function createBookRequest(
  token: string,
  payload: {
    isbn: string;
    title?: string;
    author?: string;
    category: string;
    totalCopies: number;
  },
): Promise<Book> {
  return requestJson(`${CATALOGUE_URL}/books`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export async function borrowBookRequest(
  token: string,
  bookId: string,
): Promise<Loan> {
  return requestJson(`${BORROWING_URL}/loans`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ bookId }),
  });
}

export async function fetchLoans(
  token: string,
  params?: {
    status?: string;
    category?: string;
    fromDate?: string;
    toDate?: string;
  },
): Promise<Loan[]> {
  const query = new URLSearchParams();
  if (params?.status && params.status !== 'ALL') query.set('status', params.status);
  if (params?.category && params.category !== 'ALL') query.set('category', params.category);
  if (params?.fromDate) query.set('fromDate', params.fromDate);
  if (params?.toDate) query.set('toDate', params.toDate);
  const qs = query.toString();
  return requestJson(`${BORROWING_URL}/loans${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(token),
  });
}

export async function returnLoanRequest(
  token: string,
  loanId: string,
): Promise<Loan> {
  return requestJson(`${BORROWING_URL}/loans/${encodeURIComponent(loanId)}/return`, {
    method: 'PATCH',
    headers: authHeaders(token),
  });
}

export async function checkOverdueRequest(
  token: string,
): Promise<{ checkedAt: string; newlyOverdueCount: number; overdueLoanIds: string[] }> {
  return requestJson(`${BORROWING_URL}/loans/check-overdue`, {
    method: 'POST',
    headers: authHeaders(token),
  });
}

export async function fetchNotifications(
  token: string,
): Promise<NotificationItem[]> {
  return requestJson(`${NOTIFICATION_URL}/notifications`, {
    headers: authHeaders(token),
  });
}

export async function markNotificationReadRequest(
  token: string,
  id: string,
): Promise<NotificationItem> {
  return requestJson(
    `${NOTIFICATION_URL}/notifications/${encodeURIComponent(id)}/read`,
    {
      method: 'PATCH',
      headers: authHeaders(token),
    },
  );
}

export async function fetchReportsLoans(
  token: string,
  params?: {
    fromDate?: string;
    toDate?: string;
    status?: string;
    category?: string;
  },
): Promise<LoanReportResponse> {
  const query = new URLSearchParams();
  if (params?.fromDate) query.set('fromDate', params.fromDate);
  if (params?.toDate) query.set('toDate', params.toDate);
  if (params?.status && params.status !== 'ALL') query.set('status', params.status);
  if (params?.category && params.category !== 'ALL') query.set('category', params.category);
  const qs = query.toString();
  return requestJson(`${REPORTS_URL}/reports/loans${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(token),
  });
}

export async function downloadReportExport(
  token: string,
  format: 'excel' | 'pdf',
  params?: {
    fromDate?: string;
    toDate?: string;
    status?: string;
    category?: string;
  },
): Promise<void> {
  const query = new URLSearchParams({ format });
  if (params?.fromDate) query.set('fromDate', params.fromDate);
  if (params?.toDate) query.set('toDate', params.toDate);
  if (params?.status && params.status !== 'ALL') query.set('status', params.status);
  if (params?.category && params.category !== 'ALL') query.set('category', params.category);

  const res = await fetch(`${REPORTS_URL}/reports/loans/export?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw new ApiError(`Export failed (${res.status})`, res.status);
  }

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download =
    format === 'excel'
      ? 'libtrack-loans-report.xlsx'
      : 'libtrack-loans-report.pdf';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}
