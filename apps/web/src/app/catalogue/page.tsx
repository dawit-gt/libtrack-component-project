'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { ApiError, borrowBookRequest, fetchBooks } from '@/lib/api';
import { Book } from '@/types';

const BASE_CATEGORIES = [
  'ALL',
  'Computer Science',
  'Software Engineering',
  'Mathematics',
];

export default function CataloguePage() {
  const { token, user, showToast, refreshNotifications } = useAuth();
  const [books, setBooks] = useState<Book[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [borrowingId, setBorrowingId] = useState<string | null>(null);

  const loadBooks = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await fetchBooks(token, { search, category });
      setBooks(data);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to load catalogue',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      });
    } finally {
      setLoading(false);
    }
  }, [token, search, category, showToast]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  const categories = useMemo(() => {
    const set = new Set<string>(BASE_CATEGORIES);
    books.forEach((b) => set.add(b.category));
    return Array.from(set);
  }, [books]);

  const handleBorrow = async (book: Book) => {
    if (!token) return;
    setBorrowingId(book.id);
    try {
      const loan = await borrowBookRequest(token, book.id);
      showToast({
        type: 'success',
        title: 'Book Borrowed',
        description: `"${book.title}" due on ${new Date(loan.dueDate).toLocaleDateString()}.`,
      });
      await Promise.all([loadBooks(), refreshNotifications()]);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Cannot Borrow Book',
        description:
          err instanceof ApiError ? err.message : 'Unable to complete loan',
      });
    } finally {
      setBorrowingId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Library Catalogue
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Browse available academic titles, filter by subject, and borrow copies for 14 days.
            </p>
          </div>
        </div>

        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadBooks();
            }}
            className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label
                htmlFor="catalogue-search"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Search Title or Author
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="catalogue-search"
                  name="search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="e.g., Clean Code, Cormen, Linear Algebra..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>

            <div className="sm:w-56">
              <label
                htmlFor="catalogue-category"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Category
              </label>
              <select
                id="catalogue-category"
                name="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'ALL' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
            >
              Search
            </button>
          </form>
        </search>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading books...
          </div>
        ) : books.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No books match your search criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {books.map((book) => {
              const outOfStock = book.availableCopies <= 0;
              return (
                <article
                  key={book.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {book.category}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          outOfStock
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {book.availableCopies} of {book.totalCopies} available
                      </span>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-900 border border-blue-100">
                        <BookOpen className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-slate-900 leading-snug">
                          {book.title}
                        </h2>
                        <p className="text-sm text-slate-600 mt-1">
                          {book.author}
                        </p>
                        <p className="text-xs text-slate-400 mt-1 font-mono">
                          ISBN: {book.isbn}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100">
                    {user?.role === 'MEMBER' ? (
                      <button
                        type="button"
                        disabled={outOfStock || borrowingId === book.id}
                        onClick={() => handleBorrow(book)}
                        className="w-full rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
                      >
                        {borrowingId === book.id
                          ? 'Borrowing...'
                          : outOfStock
                            ? 'Out of Stock'
                            : 'Borrow Book'}
                      </button>
                    ) : (
                      <p className="text-xs text-center text-slate-500">
                        Sign in as a Member to borrow copies
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
