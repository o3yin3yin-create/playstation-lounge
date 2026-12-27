import { GameSession, Shift, Expense } from '../types';
import { formatArabicDate, formatArabicTime, formatPaymentMethod } from './calculations';

/** Arabic labels for the exported reports, matching the wording on screen. */
const EXPENSE_CATEGORY_AR: Record<string, string> = {
  rent: 'إيجار',
  electricity: 'كهرباء',
  maintenance: 'صيانة',
  supplies: 'بضاعة ومستلزمات',
  salaries: 'رواتب',
  other: 'أخرى',
};

/**
 * Escapes a cell value for standard CSV format
 */
function escapeCSV(val: any): string {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Triggers a browser download of a CSV string with UTF-8 BOM for Excel compatibility
 */
export function downloadCSV(filename: string, csvContent: string) {
  if (typeof window === 'undefined') return;

  // Prepend UTF-8 BOM so Excel opens with proper character encoding
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export Closed Invoices to CSV
 */
export function exportInvoicesToCSV(sessions: GameSession[]) {
  const completed = sessions.filter((s) => s.status === 'completed');
  const headers = [
    'رقم الفاتورة',
    'التاريخ',
    'الوقت',
    'الجهاز',
    'اسم العميل',
    'رقم الموبايل',
    'نوع اللعب',
    'المدة (دقيقة)',
    'سعر الساعة (ج.م)',
    'قيمة اللعب (ج.م)',
    'طلبات الكافيه (ج.م)',
    'الخصم (ج.م)',
    'الإجمالي (ج.م)',
    'طريقة الدفع',
    'تفاصيل الطلبات'
  ];

  const rows = completed.map((sess) => {
    const invId = sess.id.replace('sess-', '').replace('takeaway-', '').slice(-6).toUpperCase();
    const dateObj = sess.endTime ? new Date(sess.endTime) : new Date(sess.startTime);
    const dateStr = formatArabicDate(dateObj);
    const timeStr = formatArabicTime(dateObj);
    
    const ordersSummary = (sess.orders || [])
      .map((o) => `${o.name} (x${o.quantity})`)
      .join('; ');

    return [
      escapeCSV(`INV-${invId}`),
      escapeCSV(dateStr),
      escapeCSV(timeStr),
      escapeCSV(sess.deviceName),
      escapeCSV(sess.customerName || 'عميل بدون اسم'),
      escapeCSV(sess.customerPhone || '-'),
      escapeCSV(sess.mode === 'multi' ? 'مالتي' : 'فردي'),
      escapeCSV(sess.totalTimeMinutes || 0),
      escapeCSV(sess.hourlyRate || 0),
      escapeCSV(sess.totalTimeCost || 0),
      escapeCSV(sess.totalOrdersCost || 0),
      escapeCSV(sess.discount || 0),
      escapeCSV(sess.grandTotal || 0),
      escapeCSV(formatPaymentMethod(sess.paymentMethod)),
      escapeCSV(ordersSummary || 'لا يوجد')
    ].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  const dateTag = new Date().toISOString().split('T')[0];
  downloadCSV(`clash_invoices_${dateTag}.csv`, csv);
}

/**
 * Export Shift Summary Report to CSV
 */
export function exportShiftSummaryToCSV(
  shift: Shift, 
  stats: {
    totalGrossRevenue: number;
    totalTimeRevenue: number;
    totalCafeRevenue: number;
    totalExpenses: number;
    netProfit: number;
    completedInvoicesCount: number;
  }
) {
  const dateTag = new Date().toISOString().split('T')[0];
  const expectedCash =
    shift.expectedCash !== undefined
      ? shift.expectedCash
      : shift.startingCash +
        (shift.cashRevenue !== undefined ? shift.cashRevenue : stats.totalGrossRevenue) -
        (shift.cashExpenses !== undefined ? shift.cashExpenses : stats.totalExpenses);

  const rows = [
    ['البند', 'القيمة'],
    ['التقرير', 'كلاش - ملخص مالي للوردية'],
    ['تاريخ التصدير', formatArabicDate(new Date())],
    ['الكاشير', shift.cashierName],
    ['بداية الوردية', formatArabicDate(shift.openedAt) + ' - ' + formatArabicTime(shift.openedAt)],
    ['حالة الوردية', shift.status === 'open' ? 'مفتوحة' : 'مقفولة'],
    ['النقدية الافتتاحية في الدرج', `${shift.startingCash} ج.م`],
    ['عدد الفواتير المقفولة', stats.completedInvoicesCount.toString()],
    ['إيراد اللعب', `${stats.totalTimeRevenue} ج.م`],
    ['إيراد الكافيه', `${stats.totalCafeRevenue} ج.م`],
    ['مبيعات كاش (الدرج)', `${shift.cashRevenue ?? 0} ج.م`],
    ['مبيعات كارت', `${shift.cardRevenue ?? 0} ج.م`],
    ['مبيعات فودافون كاش', `${shift.vodafoneCashRevenue ?? 0} ج.م`],
    ['مصاريف كاش', `${shift.cashExpenses ?? stats.totalExpenses} ج.م`],
    ['إجمالي الإيراد', `${stats.totalGrossRevenue} ج.م`],
    ['إجمالي المصاريف المسجلة', `${stats.totalExpenses} ج.م`],
    ['صافي الربح / الخسارة', `${stats.netProfit} ج.م`],
    ['المتوقع في الدرج', `${expectedCash} ج.م`],
    ['النقدية المعدودة فعليًا', shift.actualClosingCash !== undefined ? `${shift.actualClosingCash} ج.م` : 'لسه مقفولتش'],
    ['الفرق في الدرج', shift.actualClosingCash !== undefined ? `${shift.actualClosingCash - expectedCash} ج.م` : '-']
  ];

  const csv = rows.map((r) => r.map(escapeCSV).join(',')).join('\n');
  downloadCSV(`clash_shift_summary_${dateTag}.csv`, csv);
}

/**
 * Export Expenses Log to CSV
 */
export function exportExpensesToCSV(expenses: Expense[]) {
  const headers = [
    'رقم المصروف',
    'التاريخ',
    'البيان',
    'التصنيف',
    'المبلغ (ج.م)',
    'سجّله',
    'ملاحظات'
  ];

  const rows = expenses.map((exp) => [
    escapeCSV(exp.id),
    escapeCSV(formatArabicDate(exp.date)),
    escapeCSV(exp.title),
    escapeCSV(EXPENSE_CATEGORY_AR[exp.category] || exp.category),
    escapeCSV(exp.amount),
    escapeCSV(exp.recordedBy || 'أدمن'),
    escapeCSV(exp.notes || '-')
  ].join(','));

  const csv = [headers.join(','), ...rows].join('\n');
  const dateTag = new Date().toISOString().split('T')[0];
  downloadCSV(`clash_expenses_${dateTag}.csv`, csv);
}
