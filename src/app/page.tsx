'use client';

import React from 'react';
import { CustomerDeviceGrid } from '../components/customer/CustomerDeviceGrid';

export default function HomePage() {
  return (
    <div className="app-shell bg-[#0B0B0B] text-[#DEDEDE] flex flex-col px-4 sm:px-6">
      <main className="flex-1 w-full max-w-6xl mx-auto">
        <CustomerDeviceGrid />
      </main>
    </div>
  );
}
