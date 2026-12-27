'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  BookOpen,
  Check,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export function Navbar() {
  const { user, unreadCount, notifications, markAsRead, logout, refreshNotifications } =
    useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (!user) return null;

  const isLibrarian = user.role === 'LIBRARIAN';

  const navLinks = isLibrarian
    ? [
        { href: '/librarian/dashboard', label: 'Dashboard' },
        { href: '/librarian/books', label: 'Manage Books' },
        { href: '/librarian/reports', label: 'Reports' },
        { href: '/catalogue', label: 'Catalogue' },
      ]
    : [
        { href: '/catalogue', label: 'Catalogue' },
        { href: '/my-loans', label: 'My Loans' },
      ];

  const handleSignOut = () => {
    logout();
    router.push('/login');
  };

  const handleOpenNotice = async (notificationId: string, loanId: string, isRead: boolean) => {
    if (!isRead) {
      await markAsRead(notificationId);
    }
    setDrawerOpen(false);
    if (isLibrarian) {
      router.push(`/librarian/dashboard?highlightLoanId=${encodeURIComponent(loanId)}`);
    } else {
      router.push(`/my-loans?highlightLoanId=${encodeURIComponent(loanId)}`);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href={isLibrarian ? '/librarian/dashboard' : '/catalogue'}
              className="flex items-center gap-2 text-slate-900 font-bold text-lg tracking-tight"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-900 text-white">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>LibTrack</span>
            </Link>

            <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-50 text-blue-900 border border-blue-200'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                refreshNotifications();
                setDrawerOpen(true);
              }}
              aria-label={`Open notifications (${unreadCount} unread)`}
              className="relative rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <span className="text-sm font-medium text-slate-800">
                {user.name}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                  isLibrarian
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {isLibrarian ? 'Librarian' : 'Member'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Notifications drawer"
          className="fixed inset-0 z-40 flex justify-end bg-slate-900/40"
        >
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Notifications
                </h2>
                <p className="text-xs text-slate-500">
                  Click a notice to highlight the related loan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close notifications drawer"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  You have no notifications yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 transition-colors ${
                      n.isRead ? 'bg-white' : 'bg-blue-50/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenNotice(n.id, n.loanId, n.isRead)}
                        className="text-left flex-1"
                      >
                        <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                          {!n.isRead && (
                            <span className="h-2 w-2 rounded-full bg-blue-600 inline-block" />
                          )}
                          <span>{n.title}</span>
                        </p>
                        <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                        <p className="mt-1.5 text-[11px] text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </button>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => markAsRead(n.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
