import React from 'react';
import { MeatProduct } from '../../types';
import { useCart } from '../../context/CartContext';
import { Plus, Minus, ShieldCheck, Users, CheckCircle2 } from 'lucide-react';

interface MeatProductCardProps {
  product: MeatProduct;
  category?: 'meat' | 'seafood';
}

export const MeatProductCard: React.FC<MeatProductCardProps> = ({ product, category: propCategory }) => {
  const { addItem, updateQuantity, getItemQuantity } = useCart();
  const quantity = getItemQuantity(product.id);

  const isSeafood =
    propCategory === 'seafood' ||
    product.category === 'seafood' ||
    ['Fish', 'Seafood', 'Crab', 'Prawns'].includes(product.subcategory);

  const itemCategory = isSeafood ? 'seafood' : 'meat';

  const handleAdd = () => {
    addItem({
      productId: product.id,
      restaurantId: (product as any).restaurantId,
      name: product.name,
      price: product.price,
      image: product.image,
      category: itemCategory,
      unitOrType: product.netWeight
    });
  };

  return (
    <div
      className={`bg-[#14141B] border border-white/10 ${
        isSeafood ? 'hover:border-cyan-400/40' : 'hover:border-rose-500/40'
      } rounded-3xl p-2.5 sm:p-4 flex flex-col justify-between group transition-all hover:shadow-card-dark`}
    >
      {/* Product Image */}
      <div className="relative h-40 w-full rounded-2xl overflow-hidden bg-black/40 mb-3">
        <img
          src={product.image}
          alt={product.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />

        {product.isHalalCertified && (
          <span className="absolute top-2.5 left-2.5 text-[9px] font-extrabold bg-emerald-600/90 text-white px-2 py-0.5 rounded-md flex items-center gap-1 shadow">
            <ShieldCheck className="w-3 h-3" />
            100% Halal
          </span>
        )}

        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] text-gray-300 bg-black/70 backdrop-blur-md px-2 py-1 rounded-xl">
          <span className="font-semibold text-feedo-gold">{product.netWeight}</span>
          {product.serves && (
            <span className="flex items-center gap-1 text-gray-300">
              <Users className="w-3 h-3" />
              {product.serves}
            </span>
          )}
        </div>
      </div>

      {/* Details */}
      <div className="flex-1 flex flex-col justify-between">
        <div>
          <h4 className="text-sm font-bold text-white leading-snug">
            {product.name}
          </h4>

          {product.pieces && (
            <p className="text-xs text-gray-400 mt-0.5">
              {product.pieces}
            </p>
          )}

          {product.freshnessGuarantee && (
            <p className="text-[11px] text-emerald-400/90 flex items-center gap-1 mt-1.5">
              <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
              <span className="truncate">{product.freshnessGuarantee}</span>
            </p>
          )}
        </div>

        {/* Pricing & Add */}
        <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-black text-white">
                ₹{product.price}
              </span>
              {product.originalPrice && (
                <span className="text-xs text-gray-500 line-through">
                  ₹{product.originalPrice}
                </span>
              )}
            </div>
          </div>

          <div className="w-20 xs:w-24">
            {quantity === 0 ? (
              <button
                onClick={handleAdd}
                className={`w-full py-2 rounded-xl text-white font-extrabold text-xs shadow-sm hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-1 ${
                  isSeafood
                    ? 'bg-gradient-to-r from-cyan-500 to-teal-600'
                    : 'bg-gradient-to-r from-rose-500 to-red-600'
                }`}
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>ADD</span>
              </button>
            ) : (
              <div className={`w-full py-1.5 px-2 rounded-xl bg-black/60 border font-extrabold text-xs flex items-center justify-between ${
                isSeafood ? 'border-cyan-400 text-cyan-300' : 'border-rose-500 text-rose-400'
              }`}>
                <button
                  onClick={() => updateQuantity(product.id, -1)}
                  className="w-5 h-5 rounded bg-white/10 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors"
                >
                  <Minus className="w-3 h-3 stroke-[3]" />
                </button>
                <span className="text-white text-xs font-bold">{quantity}</span>
                <button
                  onClick={() => updateQuantity(product.id, 1)}
                  className="w-5 h-5 rounded bg-white/10 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors"
                >
                  <Plus className="w-3 h-3 stroke-[3]" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

