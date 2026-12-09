import { Check, Copy, MessageCircle, Printer, X } from 'lucide-react';
import { useState } from 'react';
import type { ReceiptData } from '../types/store';
import {
  buildWhatsAppReceiptText,
  buildWhatsAppUrl,
  formatNumber,
  STORE_NAME_URDU,
  STORE_SUBTITLE_URDU,
} from '../utils/formatters';

interface ThermalReceiptModalProps {
  receipt: ReceiptData | null;
  onClose: () => void;
}

export function ThermalReceiptModal({ receipt, onClose }: ThermalReceiptModalProps) {
  const [copied, setCopied] = useState(false);

  if (!receipt) return null;

  const waText = buildWhatsAppReceiptText(receipt);
  const waUrl = buildWhatsAppUrl(receipt.customerPhone, waText);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white border border-[#D5E6D8] rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-4 py-3 bg-[#ECF5EE] border-b border-[#D5E6D8]">
          <h3 className="text-base font-bold text-[#112418]">رسید کا معائنہ</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#3D5A47] hover:bg-white transition-colors"
            aria-label="بند کریں"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 bg-[#F6FAF6]">
          <div
            id="thermal-receipt-print"
            className="mx-auto max-w-[300px] bg-white border border-dashed border-[#B7D4BE] rounded-xl p-4 text-[#112418] text-xs leading-relaxed"
          >
            <div className="text-center border-b border-dashed border-neutral-300 pb-2.5 mb-2.5">
              <div className="font-display-urdu text-lg font-bold">{STORE_NAME_URDU}</div>
              <div className="text-[11px] text-neutral-600">{STORE_SUBTITLE_URDU}</div>
              <div className="mt-1 font-semibold">{receipt.title}</div>
            </div>

            <div className="space-y-1 border-b border-dashed border-neutral-300 pb-2.5 mb-2.5 text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">نمبر:</span>
                <span className="font-tabular font-semibold">{receipt.billNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">تاریخ:</span>
                <span className="font-tabular">{receipt.dateStr}</span>
              </div>
              {receipt.customerName && (
                <div className="flex justify-between gap-2">
                  <span className="text-neutral-600">کسٹمر:</span>
                  <span className="font-medium">{receipt.customerName}</span>
                </div>
              )}
              {receipt.customerPhone && (
                <div className="flex justify-between gap-2">
                  <span className="text-neutral-600">موبائل:</span>
                  <span className="font-tabular">{receipt.customerPhone}</span>
                </div>
              )}
              {receipt.customerAddress && (
                <div className="text-[11px] pt-0.5">
                  <span className="text-neutral-600">پتہ: </span>
                  <span>{receipt.customerAddress}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5 border-b border-dashed border-neutral-300 pb-2.5 mb-2.5">
              <div className="flex justify-between font-bold text-[11px] text-neutral-700 border-b border-neutral-200 pb-1">
                <span>تفصیل / مقدار</span>
                <span>رقم</span>
              </div>
              {receipt.lines.map((line, i) => (
                <div key={`${line.name}-${i}`} className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-neutral-900">{line.name}</div>
                    <div className="text-[10px] text-neutral-600">
                      {line.qtyLabel}
                      {typeof line.rate === 'number' && line.rate > 0
                        ? ` × ${formatNumber(line.rate)}`
                        : ''}
                    </div>
                  </div>
                  <div className="font-tabular font-semibold shrink-0">
                    {typeof line.total === 'number' ? formatNumber(line.total) : '—'}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-[11px]">
              {typeof receipt.totalAmount === 'number' && (
                <div className="flex justify-between text-sm font-bold pt-0.5">
                  <span>کل رقم:</span>
                  <span className="font-tabular">{formatNumber(receipt.totalAmount)} روپے</span>
                </div>
              )}
              {typeof receipt.paidAmount === 'number' &&
                typeof receipt.totalAmount === 'number' &&
                receipt.paidAmount !== receipt.totalAmount && (
                  <div className="flex justify-between text-neutral-700">
                    <span>وصول شدہ:</span>
                    <span className="font-tabular">{formatNumber(receipt.paidAmount)} روپے</span>
                  </div>
                )}
              <div className="flex justify-between text-neutral-700">
                <span>ادائیگی:</span>
                <span className="font-semibold">{receipt.paymentTypeLabel}</span>
              </div>
              {receipt.notes && (
                <div className="pt-1 text-[10px] text-neutral-600">نوٹ: {receipt.notes}</div>
              )}
            </div>

            <div className="text-center border-t border-dashed border-neutral-300 mt-3 pt-2 text-[10px] text-neutral-600">
              میزان البرکۃ پر تشریف آوری کا شکریہ
            </div>
          </div>
        </div>

        <div className="p-3 bg-white border-t border-[#D5E6D8] grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 bg-[#15803D] text-white text-xs font-semibold rounded-xl hover:bg-[#166534] transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>تھرمل پرنٹ</span>
          </button>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 bg-[#ECF5EE] text-[#15803D] border border-[#B7D4BE] text-xs font-semibold rounded-xl hover:bg-[#DCFCE7] transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>واٹس ایپ</span>
          </a>

          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 bg-neutral-100 text-neutral-800 text-xs font-semibold rounded-xl hover:bg-neutral-200 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
            <span>{copied ? 'کاپی ہو گیا' : 'کاپی متن'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
