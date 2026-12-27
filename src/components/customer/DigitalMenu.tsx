'use client';

import React, { useState } from 'react';
import { useLounge } from '../../context/LoungeContext';
import { formatCurrency } from '../../lib/calculations';

export const DigitalMenu: React.FC = () => {
  const { menuItems } = useLounge();
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const categories = [
    { id: 'all', label: 'الكل' },
    { id: 'hot', label: 'سخن' },
    { id: 'cold', label: 'بارد' },
    { id: 'fresh', label: 'عصاير' },
    { id: 'energy', label: 'طاقة' },
    { id: 'snack', label: 'سناكس' },
  ];

  const filteredItems = menuItems.filter((i) => {
    if (activeCategory === 'all') return true;
    return i.category === activeCategory;
  });

  return (
    <div className="space-y-6 text-[#DEDEDE]">
      {/* Header */}
      <div dir="ltr" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#333333]/60">
        <div dir="ltr" className="text-left">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              <span dir="ltr" className="inline-block">Clash<span className="text-white">.</span></span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">منيو الكافيه</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            مشروبات سخنة وباردة وعصاير وسناكس
          </p>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2 pb-1 text-xs">
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setActiveCategory(c.id)}
            className={`px-4 py-2 rounded-xl font-bold whitespace-nowrap shrink-0 transition-all ${
              activeCategory === c.id
                ? 'bg-white text-black shadow-sm shadow-white/20'
                : 'bg-[#141414] border border-[#333333] text-[#8C8C8C] hover:text-white hover:bg-[#252525]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Menu Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredItems.map((item) => (
          <div
            key={item.id}
            className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl flex items-center justify-between gap-4 hover:border-[#8C8C8C] transition-all"
          >
            <div>
              <h3 className="font-bold text-sm text-white">{item.name}</h3>
              {item.nameEn && (
                <div className="text-[10px] text-[#8C8C8C] font-medium" dir="ltr">
                  {item.nameEn}
                </div>
              )}
              <p className="text-xs text-[#8C8C8C] mt-0.5">
                {item.category === 'hot'
                  ? 'سخن'
                  : item.category === 'cold'
                  ? 'بارد'
                  : item.category === 'fresh'
                  ? 'عصير'
                  : item.category === 'energy'
                  ? 'طاقة'
                  : 'سناك'}
              </p>
            </div>

            <div className="text-base font-black text-white">
              {formatCurrency(item.price)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
