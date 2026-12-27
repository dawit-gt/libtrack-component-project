'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  BookCheck,
  BookOpen,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import {
  ApiError,
  checkOverdueRequest,
  fetchReportsLoans,
  returnLoanRequest,
} from '@/lib/api';
import { Loan, LoanReportSummary } from '@/types';

function LibrarianDashboardContent() {
  const { token, showToast } = useAuth();
  const searchParams = useSearchParams();
  const highlightedLoanId = searchParams.get('highlightLoanId');

  const [summary, setSummary] = useState<LoanReportSummary>({
    totalLoans: 0,
    activeLoans: 0,
    overdueLoans: 0,
    returnedLoans: 0,
    mostBorrowedBooks: [],
  });
  const [loans, setLoans] = useState<Loan[]>([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [returningId, setReturningId] = useState<string | null>(null);
  const [checkingOverdue, setCheckingOverdue] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const report = await fetchReportsLoans(token, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setSummary(report.summary);
      setLoans(report.loans);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to load dashboard',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      });
    } finally {
      setLoading(false);
    }
  }, [token, fromDate, toDate, showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleReturn = async (loan: Loan) => {
    if (!token) return;
    setReturningId(loan.id);
    try {
      await returnLoanRequest(token, loan.id);
      showToast({
        type: 'success',
        title: 'Loan Returned',
        description: `"${loan.bookTitle}" marked as returned.`,
      });
      await loadDashboard();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Return Failed',
        description: err instanceof ApiError ? err.message : 'Unable to return',
      });
    } finally {
      setReturningId(null);
    }
  };

  const handleOverdueCheck = async () => {
    if (!token) return;
    setCheckingOverdue(true);
    try {
      const res = await checkOverdueRequest(token);
      showToast({
        type: 'info',
        title: 'Overdue Check Complete',
        description: `${res.newlyOverdueCount} loan(s) marked overdue.`,
      });
      await loadDashboard();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Overdue Check Failed',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      });
    } finally {
      setCheckingOverdue(false);
    }
  };

  const activeAndOverdueLoans = loans.filter((l) => l.status !== 'RETURNED');

  return (
    <AppShell requiredRole="LIBRARIAN">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Librarian Dashboard
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Monitor circulation KPIs, process returns, and run overdue scans.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingOverdue}
            onClick={handleOverdueCheck}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60 transition-colors"
          >
            <RefreshCw
              className={`h-4 w-4 ${checkingOverdue ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {checkingOverdue ? 'Scanning...' : 'Run Overdue Check'}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadDashboard();
          }}
          className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3 sm:items-end"
        >
          <div>
            <label
              htmlFor="dashboard-from-date"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
            >
              From Date
            </label>
            <input
              id="dashboard-from-date"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="dashboard-to-date"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
            >
              To Date
            </label>
            <input
              id="dashboard-to-date"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Clear Dates
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-600">
                Books on Loan
              </p>
              <BookOpen className="h-5 w-5 text-blue-700" aria-hidden="true" />
            </div>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {summary.activeLoans + summary.overdueLoans}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {summary.activeLoans} active &bull; {summary.returnedLoans} returned
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-600">
                Overdue Loans
              </p>
              <AlertTriangle
                className="h-5 w-5 text-rose-600"
                aria-hidden="true"
              />
            </div>
            <p className="mt-2 text-3xl font-bold text-rose-700">
              {summary.overdueLoans}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Requires follow-up or return
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-slate-600">
                Most Borrowed Books
              </p>
              <TrendingUp
                className="h-5 w-5 text-emerald-600"
                aria-hidden="true"
              />
            </div>
            {summary.mostBorrowedBooks.length === 0 ? (
              <p className="text-xs text-slate-500">No borrowing data yet.</p>
            ) : (
              <ul className="space-y-1">
                {summary.mostBorrowedBooks.slice(0, 3).map((item) => (
                  <li
                    key={item.bookTitle}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="truncate font-medium text-slate-800 pr-2">
                      {item.bookTitle}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                      {item.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <section aria-labelledby="active-loans-heading" className="space-y-3">
          <h2
            id="active-loans-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Active &amp; Overdue Loans
          </h2>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="active-loans-heading"
            className="table-wrapper rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Book Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Loading active loans...
                    </td>
                  </tr>
                ) : activeAndOverdueLoans.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      All books are currently returned.
                    </td>
                  </tr>
                ) : (
                  activeAndOverdueLoans.map((loan) => (
                    <tr
                      key={loan.id}
                      className={
                        highlightedLoanId === loan.id
                          ? 'bg-amber-50'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {loan.userName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {loan.userEmail}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {loan.bookTitle}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {loan.bookCategory}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {new Date(loan.dueDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            loan.status === 'OVERDUE'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {loan.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={returningId === loan.id}
                          onClick={() => handleReturn(loan)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                        >
                          <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {returningId === loan.id
                            ? 'Returning...'
                            : 'Mark Returned'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default function LibrarianDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading Dashboard...
        </div>
      }
    >
      <LibrarianDashboardContent />
    </Suspense>
  );
}
