import React from 'react';
import { AdminAuthGuard } from '../../components/auth/AdminAuthGuard';
import { AdminHeaderBar } from '../../components/admin/AdminHeaderBar';
import { PushNotifications } from '../../components/shared/PushNotifications';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell bg-[#0B0B0B] text-[#DEDEDE] flex flex-col px-4 sm:px-6">
      <main className="flex-1 w-full max-w-6xl mx-auto">
        <AdminAuthGuard>
          <AdminHeaderBar />
          <PushNotifications />
          {children}
        </AdminAuthGuard>
      </main>
    </div>
  );
}
