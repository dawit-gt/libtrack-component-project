'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import {
  ApiError,
  downloadReportExport,
  fetchReportsLoans,
} from '@/lib/api';
import { Loan, LoanReportSummary } from '@/types';

export default function LibrarianReportsPage() {
  const { token, showToast } = useAuth();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [status, setStatus] = useState('ALL');
  const [category, setCategory] = useState('');
  const [loans, setLoans] = useState<Loan[]>([]);
  const [summary, setSummary] = useState<LoanReportSummary>({
    totalLoans: 0,
    activeLoans: 0,
    overdueLoans: 0,
    returnedLoans: 0,
    mostBorrowedBooks: [],
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  const loadReport = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const report = await fetchReportsLoans(token, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        status,
        category: category.trim() || undefined,
      });
      setLoans(report.loans);
      setSummary(report.summary);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to load report',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      });
    } finally {
      setLoading(false);
    }
  }, [token, fromDate, toDate, status, category, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (format: 'excel' | 'pdf') => {
    if (!token) return;
    setExporting(format);
    try {
      await downloadReportExport(token, format, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        status,
        category: category.trim() || undefined,
      });
      showToast({
        type: 'success',
        title: 'Report Downloaded',
        description: `Exported ${format.toUpperCase()} report successfully.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Export Failed',
        description: err instanceof ApiError ? err.message : 'Unable to export',
      });
    } finally {
      setExporting(null);
    }
  };

  return (
    <AppShell requiredRole="LIBRARIAN">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Loan Reports</h1>
            <p className="text-sm text-slate-600 mt-1">
              Filter circulation history and export formatted Excel or PDF reports.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('excel')}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {exporting === 'excel' ? 'Exporting...' : 'Export Excel'}
            </button>

            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {exporting === 'pdf' ? 'Exporting...' : 'Export PDF'}
            </button>
          </div>
        </div>

        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadReport();
            }}
            className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-5 sm:items-end"
          >
            <div>
              <label
                htmlFor="filter-from"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                From Date
              </label>
              <input
                id="filter-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="filter-to"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                To Date
              </label>
              <input
                id="filter-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="filter-status"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Status
              </label>
              <select
                id="filter-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="ALL">ALL</option>
                <option value="BORROWED">BORROWED</option>
                <option value="RETURNED">RETURNED</option>
                <option value="OVERDUE">OVERDUE</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-category"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Category
              </label>
              <input
                id="filter-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Mathematics"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Apply Filters
            </button>
          </form>
        </search>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Total Loans</p>
            <p className="text-xl font-bold text-slate-900">
              {summary.totalLoans}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Active (Borrowed)</p>
            <p className="text-xl font-bold text-blue-800">
              {summary.activeLoans}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Overdue</p>
            <p className="text-xl font-bold text-rose-700">
              {summary.overdueLoans}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Returned</p>
            <p className="text-xl font-bold text-emerald-700">
              {summary.returnedLoans}
            </p>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Report preview table"
          className="table-wrapper rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Loan ID</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Book Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Borrowed</th>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3">Returned</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Loading report preview...
                  </td>
                </tr>
              ) : loans.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    No loans match the selected filters.
                  </td>
                </tr>
              ) : (
                loans.map((loan) => (
                  <tr key={loan.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {loan.id}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {loan.userName}
                    </td>
                    <td className="px-4 py-3 text-slate-900">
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
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          loan.status === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-800'
                            : loan.status === 'RETURNED'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {loan.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
