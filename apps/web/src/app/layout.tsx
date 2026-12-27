import type { Metadata } from 'next';
import { AuthProvider } from '@/context/AuthContext';
import { ToastContainer } from '@/components/ToastContainer';
import './globals.css';

export const metadata: Metadata = {
  title: 'LibTrack — University Library Portal',
  description: 'Academic library management, borrowing, and reporting system',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          {children}
          <ToastContainer />
        </AuthProvider>
      </body>
    </html>
  );
}
