'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Navbar } from '@/components/Navbar';
import { UserRole } from '@/types';

interface AppShellProps {
  children: React.ReactNode;
  requiredRole?: UserRole;
}

export function AppShell({ children, requiredRole }: AppShellProps) {
  const { user, isReady } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (requiredRole && user.role !== requiredRole) {
      router.replace(
        user.role === 'LIBRARIAN' ? '/librarian/dashboard' : '/catalogue',
      );
    }
  }, [isReady, user, requiredRole, router]);

  if (!isReady || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading LibTrack...
      </div>
    );
  }

  if (requiredRole && user.role !== requiredRole) {
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
