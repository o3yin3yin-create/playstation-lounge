import React from 'react';

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell bg-[#171717] text-[#DEDEDE] flex flex-col px-4 sm:px-6">
      <main className="flex-1 w-full max-w-6xl mx-auto">
        {children}
      </main>
    </div>
  );
}
