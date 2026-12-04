import React from 'react';
import { useCart } from '../../context/CartContext';
import { AlertTriangle, Utensils, ShoppingBag, Sparkles } from 'lucide-react';

export const CartRestrictionModal: React.FC = () => {
  const { conflictModal, handleKeepCurrentCart, handleClearCartAndAdd } = useCart();

  if (!conflictModal.isOpen) return null;

  const isRestaurant = conflictModal.type === 'RESTAURANT';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md transition-all">
      <div className="relative w-full max-w-md bg-feedo-card border border-feedo-gold/40 rounded-3xl p-5 sm:p-6 shadow-gold-glow animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        
        {/* Glow corner */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-feedo-gold/10 rounded-full blur-2xl pointer-events-none" />

        {/* Header Icon */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-feedo-gold flex-shrink-0">
            {isRestaurant ? <Utensils className="w-6 h-6 text-feedo-gold" /> : <ShoppingBag className="w-6 h-6 text-feedo-gold" />}
          </div>
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-1.5">
              {isRestaurant ? 'Different Restaurant Detected' : 'Different Category Detected'}
            </h3>
            <span className="text-xs text-feedo-gold font-medium flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Feedo Single-Order Policy
            </span>
          </div>
        </div>

        {/* Prompt Body */}
        <div className="bg-black/40 border border-white/5 rounded-2xl p-4 mb-6">
          <p className="text-sm text-gray-200 leading-relaxed">
            {conflictModal.message}
          </p>

          {conflictModal.pendingItem && (
            <div className="mt-3 pt-3 border-t border-white/10 flex items-center gap-3">
              <img
                src={conflictModal.pendingItem.image}
                alt={conflictModal.pendingItem.name}
                className="w-10 h-10 rounded-xl object-cover border border-white/10"
              />
              <div className="text-xs">
                <p className="font-semibold text-white">{conflictModal.pendingItem.name}</p>
                <p className="text-feedo-gold font-bold">₹{conflictModal.pendingItem.price}</p>
              </div>
            </div>
          )}
        </div>

        {/* Buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={handleKeepCurrentCart}
            type="button"
            className="flex-1 py-3 px-4 rounded-xl text-sm font-semibold bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 transition-colors"
          >
            Keep Current Cart
          </button>
          <button
            onClick={handleClearCartAndAdd}
            type="button"
            className="flex-1 py-3 px-4 rounded-xl text-sm font-bold bg-gold-gradient text-black hover:opacity-95 shadow-md shadow-amber-500/20 transition-all"
          >
            {isRestaurant ? 'Clear Cart & Add New Item' : 'Clear Cart & Continue'}
          </button>
        </div>
      </div>
    </div>
  );
};

