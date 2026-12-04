import React, { useState } from 'react';
import { X, AlertTriangle, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

const REJECTION_CAUSES = [
  'Item(s) currently out of stock',
  'Kitchen is overloaded / high wait time',
  'Restaurant closing soon / closed early',
  'Ingredient or packaging shortage',
  'Unable to fulfill special instructions',
  'Other',
] as const;

export const RejectOrderModal: React.FC = () => {
  const { pendingRejectOrderId, cancelRejectOrder, rejectOrder } = useApp();
  const [selectedCause, setSelectedCause] = useState<string>('');
  const [customReason, setCustomReason] = useState<string>('');
  const [error, setError] = useState<string>('');

  if (!pendingRejectOrderId) return null;

  const isOther = selectedCause === 'Other';
  const finalReason = isOther ? customReason.trim() : selectedCause;

  const handleClose = () => {
    setSelectedCause('');
    setCustomReason('');
    setError('');
    cancelRejectOrder();
  };

  const handleConfirmReject = () => {
    if (!selectedCause) {
      setError('Please select a valid reason for rejecting this order.');
      return;
    }
    if (isOther && customReason.trim().length < 5) {
      setError('Please enter at least 5 characters describing the rejection cause.');
      return;
    }
    rejectOrder(pendingRejectOrderId, finalReason);
    setSelectedCause('');
    setCustomReason('');
    setError('');
    cancelRejectOrder();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-red-50 border-b border-red-100 px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">Select Rejection Cause</h3>
              <p className="text-[11px] text-slate-500 font-medium">Order #{pendingRejectOrderId.slice(-8)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-red-100/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-slate-600 font-medium">
            This reason will be shown directly to the customer:
          </p>

          <div className="space-y-2">
            {REJECTION_CAUSES.map((cause) => {
              const active = selectedCause === cause;
              return (
                <button
                  key={cause}
                  type="button"
                  onClick={() => {
                    setSelectedCause(cause);
                    setError('');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-between ${
                    active
                      ? 'bg-red-50 border-red-400 text-red-800 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{cause}</span>
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      active ? 'border-red-600 bg-red-600' : 'border-slate-300'
                    }`}
                  >
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                </button>
              );
            })}
          </div>

          {isOther && (
            <textarea
              rows={2}
              value={customReason}
              onChange={(e) => {
                setCustomReason(e.target.value);
                setError('');
              }}
              placeholder="Enter specific reason (min 5 characters)..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-500"
            />
          )}

          {error && (
            <p className="text-[11px] font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmReject}
            className="flex-[1.5] py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <XCircle className="w-4 h-4" />
            <span>Confirm Reject</span>
          </button>
        </div>
      </div>
    </div>
  );
};
