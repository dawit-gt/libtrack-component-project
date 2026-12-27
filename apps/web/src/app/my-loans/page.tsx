'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Bell, Check, Clock } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { ApiError, fetchLoans } from '@/lib/api';
import { Loan } from '@/types';

function StatusBadge({ status }: { status: Loan['status'] }) {
  const styles =
    status === 'OVERDUE'
      ? 'bg-rose-100 text-rose-800 border-rose-200'
      : status === 'RETURNED'
        ? 'bg-slate-100 text-slate-700 border-slate-200'
        : 'bg-blue-100 text-blue-800 border-blue-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles}`}
    >
      {status}
    </span>
  );
}

function MyLoansContent() {
  const {
    token,
    notifications,
    markAsRead,
    refreshNotifications,
    showToast,
  } = useAuth();
  const searchParams = useSearchParams();
  const initialHighlight = searchParams.get('highlightLoanId');

  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [highlightedLoanId, setHighlightedLoanId] = useState<string | null>(
    initialHighlight,
  );

  useEffect(() => {
    setHighlightedLoanId(searchParams.get('highlightLoanId'));
  }, [searchParams]);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [loanData] = await Promise.all([
        fetchLoans(token),
        refreshNotifications(),
      ]);
      setLoans(loanData);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to load loans',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      });
    } finally {
      setLoading(false);
    }
  }, [token, refreshNotifications, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleNoticeClick = async (
    notificationId: string,
    loanId: string,
    isRead: boolean,
  ) => {
    setHighlightedLoanId(loanId);
    if (!isRead) {
      await markAsRead(notificationId);
    }
    const row = document.getElementById(`loan-row-${loanId}`);
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <AppShell requiredRole="MEMBER">
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            My Loans &amp; Notifications
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Track your active borrowings, due dates, and loan alerts.
          </p>
        </div>

        <section aria-labelledby="my-loans-heading" className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-blue-900" aria-hidden="true" />
            <h2
              id="my-loans-heading"
              className="text-lg font-semibold text-slate-900"
            >
              My Loans
            </h2>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="my-loans-heading"
            className="table-wrapper rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3">Book Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Borrowed</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Returned</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Loading your loans...
                    </td>
                  </tr>
                ) : loans.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      You have no loans yet. Visit the Catalogue to borrow a book.
                    </td>
                  </tr>
                ) : (
                  loans.map((loan) => {
                    const isHighlighted = highlightedLoanId === loan.id;
                    return (
                      <tr
                        key={loan.id}
                        id={`loan-row-${loan.id}`}
                        className={`transition-colors ${
                          isHighlighted
                            ? 'bg-amber-50 ring-2 ring-inset ring-amber-400'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {loan.bookTitle}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {loan.bookCategory}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {new Date(loan.borrowedAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {new Date(loan.dueDate).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {loan.returnedAt
                            ? new Date(loan.returnedAt).toLocaleDateString()
                            : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={loan.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section
          id="notifications"
          aria-labelledby="notifications-heading"
          className="space-y-3"
        >
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-blue-900" aria-hidden="true" />
            <h2
              id="notifications-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Notifications
            </h2>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-sm">
            {notifications.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                No notifications to display.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 ${
                    n.isRead ? 'bg-white' : 'bg-blue-50/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleNoticeClick(n.id, n.loanId, n.isRead)}
                    className="text-left flex-1"
                  >
                    <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      {!n.isRead && (
                        <span className="h-2 w-2 rounded-full bg-blue-600 inline-block" />
                      )}
                      <span>{n.title}</span>
                    </p>
                    <p className="text-sm text-slate-600 mt-0.5">{n.message}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {new Date(n.createdAt).toLocaleString()} — Click to highlight loan
                    </p>
                  </button>

                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markAsRead(n.id)}
                      className="inline-flex items-center gap-1 self-start sm:self-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Mark as read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default function MyLoansPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading My Loans...
        </div>
      }
    >
      <MyLoansContent />
    </Suspense>
  );
}
