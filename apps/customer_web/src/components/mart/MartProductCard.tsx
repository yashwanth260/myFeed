import React from 'react';
import { MartProduct } from '../../types';
import { useCart } from '../../context/CartContext';
import { Plus, Minus, Star, Clock } from 'lucide-react';

interface MartProductCardProps {
  product: MartProduct;
}

export const MartProductCard: React.FC<MartProductCardProps> = ({ product }) => {
  const { addItem, updateQuantity, getItemQuantity } = useCart();
  const quantity = getItemQuantity(product.id);

  const handleAdd = () => {
    addItem({
      productId: product.id,
      restaurantId: (product as any).restaurantId,
      name: product.name,
      price: product.price,
      image: product.image,
      category: 'feedomart',
      unitOrType: product.unit
    });
  };

  return (
    <div className="bg-[#14141B] border border-white/10 hover:border-emerald-500/40 rounded-3xl p-2.5 sm:p-3 flex flex-col justify-between group transition-all hover:shadow-card-dark">
      {/* Product Image */}
      <div className="relative h-32 w-full rounded-2xl bg-white/5 p-2 flex items-center justify-center overflow-hidden mb-2">
        <img
          src={product.image}
          alt={product.name}
          className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300"
        />

        {product.discountPercentage && (
          <span className="absolute top-2 left-2 text-[10px] font-extrabold bg-emerald-500 text-black px-1.5 py-0.5 rounded shadow">
            {product.discountPercentage}% OFF
          </span>
        )}

        <div className="absolute bottom-1 right-2 flex items-center gap-1 text-[10px] text-emerald-400 bg-black/60 px-1.5 py-0.5 rounded-full backdrop-blur-sm">
          <Clock className="w-2.5 h-2.5" />
          <span>10 mins</span>
        </div>
      </div>

      {/* Product Info */}
      <div className="flex-1 flex flex-col justify-between">
        <div>
          <span className="text-[11px] text-gray-400 font-medium">
            {product.unit}
          </span>
          <h4 className="text-xs sm:text-sm font-bold text-white line-clamp-2 mt-0.5">
            {product.name}
          </h4>
        </div>

        {/* Pricing & Add Button */}
        <div className="mt-3 pt-2 border-t border-white/5 flex items-center justify-between">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-extrabold text-white">
                ₹{product.price}
              </span>
              {product.originalPrice && (
                <span className="text-xs text-gray-500 line-through">
                  ₹{product.originalPrice}
                </span>
              )}
            </div>
          </div>

          <div className="w-16 xs:w-20">
            {quantity === 0 ? (
              <button
                onClick={handleAdd}
                className="w-full py-1.5 rounded-xl bg-emerald-500 text-black font-extrabold text-xs shadow-sm hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>ADD</span>
              </button>
            ) : (
              <div className="w-full py-1 px-1.5 rounded-xl bg-black/60 border border-emerald-500 text-emerald-400 font-extrabold text-xs flex items-center justify-between">
                <button
                  onClick={() => updateQuantity(product.id, -1)}
                  className="w-5 h-5 rounded bg-white/10 hover:bg-emerald-500 hover:text-black flex items-center justify-center transition-colors"
                >
                  <Minus className="w-3 h-3 stroke-[3]" />
                </button>
                <span className="text-white text-xs font-bold">{quantity}</span>
                <button
                  onClick={() => updateQuantity(product.id, 1)}
                  className="w-5 h-5 rounded bg-white/10 hover:bg-emerald-500 hover:text-black flex items-center justify-center transition-colors"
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

