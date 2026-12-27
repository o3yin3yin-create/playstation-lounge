'use client';

import React, { useState } from 'react';
import {
  Coffee,
  Plus,
  Minus,
  Search,
  Check,
  Trash2
} from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { NumericInput } from '../shared/NumericInput';
import { formatCurrency } from '../../lib/calculations';
import { MenuItem } from '../../types';

export const CafePOS: React.FC = () => {
  const { menuItems, quickCafeSale, addMenuItem, deleteMenuItem } = useLounge() as any;
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [cart, setCart] = useState<{ menuItemId: string; quantity: number }[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'vodafone_cash'>('cash');

  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<MenuItem['category']>('hot');
  const [newItemPrice, setNewItemPrice] = useState<number>(0);

  const categories = [
    { id: 'all', label: 'الكل' },
    { id: 'hot', label: 'سخن' },
    { id: 'cold', label: 'بارد' },
    { id: 'fresh', label: 'عصاير' },
    { id: 'energy', label: 'طاقة' },
    { id: 'snack', label: 'سناكس' },
  ];

  const filteredItems = menuItems.filter((item: MenuItem) => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const addToCart = (itemId: string) => {
    setCart((prev) => {
      const exists = prev.find((c) => c.menuItemId === itemId);
      if (exists) {
        return prev.map((c) => (c.menuItemId === itemId ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { menuItemId: itemId, quantity: 1 }];
    });
  };

  const removeFromCart = (itemId: string) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menuItemId === itemId ? { ...c, quantity: c.quantity - 1 } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const cartTotal = cart.reduce((sum, c) => {
    const item = menuItems.find((m: MenuItem) => m.id === c.menuItemId);
    return sum + (item ? item.price * c.quantity : 0);
  }, 0);

  const handleCheckoutTakeaway = () => {
    if (cart.length === 0) return;
    quickCafeSale(cart, customerName || 'عميل تيك أوي', paymentMethod);
    setCart([]);
    setCustomerName('');
    setPaymentMethod('cash');
  };

  const handleAddNewItemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim() || newItemPrice <= 0) return;

    addMenuItem({
      name: newItemName.trim(),
      category: newItemCategory,
      price: newItemPrice,
      available: true,
    });

    setNewItemName('');
    setNewItemPrice(0);
    setShowAddItemModal(false);
  };

  return (
    <div className="space-y-6 pb-8 text-[#DEDEDE]">
      {/* Header */}
      <div dir="ltr" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#333333]/60">
        <div dir="ltr" className="text-left">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              <span dir="ltr" className="inline-block">Clash<span className="text-white">.</span></span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">الكافيه والكاشير</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            بيع سريع وإدارة منيو الكافيه
          </p>
        </div>

        <button
          onClick={() => {
            // A fresh form every time: the previous draft must not come back.
            setNewItemName('');
            setNewItemPrice(0);
            setShowAddItemModal(true);
          }}
          className="px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-black/30 transition-all active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة صنف</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Menu Items */}
        <div className="lg:col-span-2 space-y-4">
          
          {/* Search & Categories */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="دور على صنف..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pr-3 pl-10 py-2.5 rounded-xl bg-[#141414] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white transition-colors"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs pb-1">
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCategory(c.id)}
                  className={`px-3.5 py-2 rounded-xl font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    selectedCategory === c.id
                      ? 'bg-white text-black shadow-sm shadow-white/20'
                      : 'bg-[#141414] border border-[#333333] text-[#8C8C8C] hover:text-white hover:bg-[#252525]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Items Grid */}
          {filteredItems.length === 0 ? (
            <div className="text-center py-16 bg-[#141414] rounded-3xl border border-[#333333]/60 p-8 space-y-3">
              <Coffee className="w-10 h-10 text-[#8C8C8C] mx-auto opacity-50" />
              <div className="text-white font-bold text-sm">مفيش أصناف</div>
              <p className="text-xs text-[#8C8C8C]">
                اضغط «إضافة صنف» تضيف شاي أو قهوة أو مشروبات باردة أو سناكس.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredItems.map((item: MenuItem) => {
                const inCart = cart.find((c) => c.menuItemId === item.id);

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-[#141414] border border-[#333333] shadow-lg flex flex-col justify-between hover:border-[#8C8C8C] transition-all"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-bold text-sm text-white">{item.name}</h3>
                        {item.nameEn && (
                          <div className="text-[10px] text-[#8C8C8C] font-medium" dir="ltr">
                            {item.nameEn}
                          </div>
                        )}
                        <span className="text-[10px] text-[#8C8C8C] uppercase font-semibold">
                          {item.category === 'hot'
                            ? 'مشروب سخن'
                            : item.category === 'cold'
                            ? 'مشروب بارد'
                            : item.category === 'fresh'
                            ? 'عصير فريش'
                            : item.category === 'energy'
                            ? 'مشروب طاقة'
                            : 'سناك'}
                        </span>
                      </div>

                      <div className="text-sm text-white font-black">
                        {formatCurrency(item.price)}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#333333]/50 flex items-center justify-between">
                      {deleteMenuItem && (
                        <button
                          onClick={() => deleteMenuItem(item.id)}
                          className="text-[#8C8C8C] hover:text-[#F87171] p-1 text-xs transition-colors"
                          title="امسح الصنف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <div className="ms-auto">
                        {inCart ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => removeFromCart(item.id)}
                              className="w-7 h-7 rounded-lg bg-[#1F1F1F] hover:bg-[#333333] border border-[#333333] flex items-center justify-center text-[#DEDEDE] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-bold text-xs text-white px-1">{inCart.quantity}</span>
                            <button
                              onClick={() => addToCart(item.id)}
                              className="w-7 h-7 rounded-lg bg-white hover:bg-[#E5E5E5] flex items-center justify-center text-black shadow-sm cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => addToCart(item.id)}
                            className="px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors bg-[#1A1A1A] hover:bg-white hover:text-black text-[#DEDEDE] border border-[#333333] cursor-pointer flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>أضف للطلب</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Takeaway Cart Panel */}
        <div className="bg-[#141414] p-6 rounded-3xl border border-[#333333] shadow-2xl h-fit space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
            <h2 className="font-bold text-base text-white">طلب تيك أوي</h2>
            <span className="text-xs text-black font-bold bg-white/5 px-2.5 py-0.5 rounded-full border border-white/20">
              {cart.length} صنف
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#DEDEDE] mb-1.5">اسم العميل (اختياري):</label>
            <input
              type="text"
              placeholder="اسم العميل"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
            />
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {cart.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#8C8C8C] border border-dashed border-[#333333] rounded-2xl">
                اضغط «أضف للطلب» وابدأ البيع
              </div>
            ) : (
              cart.map((c) => {
                const item = menuItems.find((m: MenuItem) => m.id === c.menuItemId);
                if (!item) return null;
                return (
                  <div
                    key={c.menuItemId}
                    className="flex items-center justify-between p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{item.name}</div>
                      <div className="text-[11px] text-white">{formatCurrency(item.price * c.quantity)}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => removeFromCart(c.menuItemId)}
                        className="w-6 h-6 rounded-lg bg-[#141414] border border-[#333333] text-[#8C8C8C] hover:text-white flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-bold text-white">{c.quantity}</span>
                      <button
                        onClick={() => addToCart(c.menuItemId)}
                        className="w-6 h-6 rounded-lg bg-white hover:bg-[#E5E5E5] text-black flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-3 border-t border-[#333333]/60 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#DEDEDE] mb-1.5">طريقة الدفع:</label>
              <div className="grid grid-cols-3 gap-2">
                {(['cash', 'vodafone_cash', 'card'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`py-2 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                      paymentMethod === method
                        ? 'border-white bg-white text-black font-bold'
                        : 'border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white'
                    }`}
                  >
                    {method === 'cash' ? 'كاش' : method === 'card' ? 'كارت' : 'فودافون'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-between items-center text-sm font-black text-white">
              <span>الإجمالي:</span>
              <span className="text-white text-lg">{formatCurrency(cartTotal)}</span>
            </div>

            <button
              onClick={handleCheckoutTakeaway}
              disabled={cart.length === 0}
              className={`w-full py-3 rounded-2xl font-black text-xs flex items-center justify-center gap-1.5 shadow-lg transition-all ${
                cart.length > 0
                  ? 'bg-white hover:bg-[#E5E5E5] text-black shadow-black/30 active:scale-98 cursor-pointer'
                  : 'bg-[#1A1A1A] text-[#8C8C8C] cursor-not-allowed border border-[#333333]/40'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>إتمام البيع والدفع</span>
            </button>
          </div>
        </div>

      </div>

      {/* MODAL: ADD MENU ITEM */}
      {showAddItemModal && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">صنف جديد</h3>
              <button
                onClick={() => setShowAddItemModal(false)}
                className="text-[#8C8C8C] hover:text-white p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddNewItemSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1.5">اسم الصنف:</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. شاي، قهوة تركي، بيبسي، كابتشينو..."
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1.5">القسم:</label>
                <select
                  value={newItemCategory}
                  onChange={(e) => setNewItemCategory(e.target.value as MenuItem['category'])}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                >
                  <option value="hot">مشروبات ساخنة</option>
                  <option value="cold">مشروبات باردة</option>
                  <option value="fresh">عصائر فريش</option>
                  <option value="energy">مشروبات طاقة</option>
                  <option value="snack">سناكس ومأكولات</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1.5">سعر البيع (ج.م):</label>
                <NumericInput
                  min={0}
                  value={newItemPrice}
                  onNumberChange={setNewItemPrice}
                  placeholder="مثال: 15"
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-sm font-bold focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddItemModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30 cursor-pointer"
                >
                  احفظ الصنف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
