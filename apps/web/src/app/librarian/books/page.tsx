'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { ApiError, createBookRequest, fetchBooks } from '@/lib/api';
import { Book } from '@/types';

export default function LibrarianBooksPage() {
  const { token, showToast } = useAuth();
  const [books, setBooks] = useState<Book[]>([]);
  const [isbn, setIsbn] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [totalCopies, setTotalCopies] = useState(3);
  const [autoFetchIsbn, setAutoFetchIsbn] = useState(true);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadBooks = useCallback(async () => {
    if (!token) return;
    try {
      const data = await fetchBooks(token);
      setBooks(data);
    } catch {
      // handled gracefully
    }
  }, [token]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setFormError(null);
    setSubmitting(true);

    try {
      const created = await createBookRequest(token, {
        isbn: isbn.trim(),
        category: category.trim(),
        totalCopies: Number(totalCopies),
        title: autoFetchIsbn ? title.trim() || undefined : title.trim(),
        author: autoFetchIsbn ? author.trim() || undefined : author.trim(),
      });

      showToast({
        type: 'success',
        title: 'Book Added',
        description: `"${created.title}" (${created.totalCopies} copies) added to catalogue.`,
      });
      setIsbn('');
      setTitle('');
      setAuthor('');
      setTotalCopies(3);
      await loadBooks();
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Unable to add book';
      setFormError(message);
      if (err instanceof ApiError && err.status === 422) {
        setAutoFetchIsbn(false);
      }
      showToast({
        type: 'error',
        title: 'Add Book Failed',
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell requiredRole="LIBRARIAN">
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manage Books</h1>
          <p className="text-sm text-slate-600 mt-1">
            Add new titles via ISBN lookup or manual metadata entry.
          </p>
        </div>

        <section
          aria-labelledby="add-book-heading"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 mb-4">
            <PlusCircle className="h-5 w-5 text-blue-900" aria-hidden="true" />
            <h2
              id="add-book-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Add Book
            </h2>
          </div>

          {formError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {formError}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            aria-labelledby="add-book-heading"
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="book-isbn"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  ISBN <span aria-hidden="true">*</span>
                </label>
                <input
                  id="book-isbn"
                  name="isbn"
                  type="text"
                  required
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="e.g., 9780131103627"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="book-category"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Category <span aria-hidden="true">*</span>
                </label>
                <input
                  id="book-category"
                  name="category"
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Computer Science"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="book-copies"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Total Copies <span aria-hidden="true">*</span>
                </label>
                <input
                  id="book-copies"
                  name="totalCopies"
                  type="number"
                  min={1}
                  required
                  value={totalCopies}
                  onChange={(e) => setTotalCopies(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                id="auto-fetch-isbn"
                type="checkbox"
                checked={autoFetchIsbn}
                onChange={(e) => setAutoFetchIsbn(e.target.checked)}
                className="h-4 w-4 accent-blue-900"
              />
              <label
                htmlFor="auto-fetch-isbn"
                className="text-sm text-slate-700"
              >
                Auto-fetch title &amp; author from Open Library using ISBN
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="book-title"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Title {autoFetchIsbn ? '(optional fallback)' : '*'}
                </label>
                <input
                  id="book-title"
                  name="title"
                  type="text"
                  required={!autoFetchIsbn}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Manual book title"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="book-author"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Author {autoFetchIsbn ? '(optional fallback)' : '*'}
                </label>
                <input
                  id="book-author"
                  name="author"
                  type="text"
                  required={!autoFetchIsbn}
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Manual author name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Adding Book...' : 'Add Book to Catalogue'}
              </button>
            </div>
          </form>
        </section>

        <section aria-labelledby="inventory-heading" className="space-y-3">
          <h2
            id="inventory-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Current Catalogue ({books.length})
          </h2>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="inventory-heading"
            className="table-wrapper rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Author</th>
                  <th className="px-4 py-3">ISBN</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Copies</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {books.map((book) => (
                  <tr key={book.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {book.title}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{book.author}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {book.isbn}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {book.category}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {book.availableCopies} / {book.totalCopies}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
