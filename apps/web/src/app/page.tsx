'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export default function HomePage() {
  const { user, isReady } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
    if (!user) {
      router.replace('/login');
    } else if (user.role === 'LIBRARIAN') {
      router.replace('/librarian/dashboard');
    } else {
      router.replace('/catalogue');
    }
  }, [isReady, user, router]);

  return (
    <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
      Redirecting...
    </div>
  );
}
