import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { MenuItem, MenuCategory } from '../../types/menu';
import { VegIndicator } from '../../components/common/VegIndicator';
import { AddEditMenuItemModal } from './AddEditMenuItemModal';
import {
  Plus,
  Search,
  Edit2,
  Copy,
  Trash2,
  Clock,
  Sparkles,
  Utensils,
  Tag,
  SlidersHorizontal,
} from 'lucide-react';

export const MenuScreen: React.FC = () => {
  const { setScreen, menuItems, toggleItemAvailability, deleteMenuItem, duplicateMenuItem, restaurant } = useApp();
  const bizCat = restaurant.businessCategory || 'FOOD';
  const CATEGORIES: MenuCategory[] =
    bizCat === 'GROCERIES'
      ? ['Dairy Products', 'Vegetables', 'Fruits', 'Groceries', 'Snacks', 'Beverages', 'Household Essentials', 'Daily Needs']
      : bizCat === 'MEAT'
        ? ['Chicken', 'Mutton', 'Exotic', 'Eggs & Marinated', 'Boneless Cuts']
        : ['Biryani', 'Starters', 'Main Course', 'Rice', 'Breads', 'Desserts', 'Beverages'];

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [dietaryFilter, setDietaryFilter] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [itemToEdit, setItemToEdit] = useState<MenuItem | null>(null);

  const filteredItems = menuItems.filter((item) => {
    const matchesCategory = selectedCategory === 'ALL' || item.category === selectedCategory;
    const matchesDietary =
      dietaryFilter === 'ALL' || (dietaryFilter === 'VEG' ? item.isVeg : !item.isVeg);
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesDietary && matchesSearch;
  });

  const handleAddNew = () => { setItemToEdit(null); setIsModalOpen(true); };
  const handleEdit  = (item: MenuItem) => { setItemToEdit(item); setIsModalOpen(true); };

  return (
    <div className="space-y-6 animate-in fade-in pb-24 md:pb-8">

      {/* ── 2-Tab Switch: Menu Items vs Offers & Coupons ─────────────────────── */}
      <div className="flex items-center gap-2 p-1.5 bg-[#F8F5EC] border border-[#EAE4D3] rounded-2xl w-full sm:w-fit">
        <button
          type="button"
          className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#D4AF37] text-white shadow-xs transition-all cursor-pointer"
        >
          <Utensils className="w-4 h-4" />
          <span>Menu Items ({menuItems.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setScreen('offers')}
          className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-[#5C5C5C] hover:text-[#1A1A1A] hover:bg-white/80 transition-all cursor-pointer"
        >
          <Tag className="w-4 h-4 text-[#8C8C8C]" />
          <span>Offers & Coupons</span>
        </button>
      </div>

      {/* ── Top Header & Actions ────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#B8860B] uppercase tracking-wider">Catalog & Inventory</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
            <span className="text-xs text-[#8C8C8C]">{filteredItems.length} items</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#1A1A1A] font-heading mt-0.5">
            {bizCat === 'GROCERIES' ? 'Mart Inventory Items' : bizCat === 'MEAT' ? 'Meat Catalog Items' : 'Restaurant Menu Items'}
          </h1>
        </div>

        <button
          onClick={handleAddNew}
          className="flex items-center justify-center gap-2 bg-[#D4AF37] hover:bg-[#B8860B] text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{bizCat === 'GROCERIES' ? 'Add New Product' : bizCat === 'MEAT' ? 'Add New Meat Cut' : 'Add New Dish'}</span>
        </button>
      </div>

      {/* ── Search & Filter Controls ────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 border border-[#EAE4D3] shadow-xs space-y-3">
        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={
              bizCat === 'GROCERIES'
                ? 'Search products (Milk, Vegetables, Fruits, Groceries)...'
                : bizCat === 'MEAT'
                  ? 'Search meat cuts (Chicken, Mutton, Boneless)...'
                  : 'Search dishes (Biryani, Naan, Paneer, Kebabs)...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-semibold text-[#1A1A1A] placeholder-[#8C8C8C] focus:bg-white focus:outline-none focus:border-[#D4AF37] transition-all"
          />
        </div>

        {/* Category Filter Pills */}
        <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-[#D4AF37] text-white shadow-xs'
                : 'bg-[#F8F5EC] text-[#5C5C5C] hover:text-[#1A1A1A] border border-[#EAE4D3]'
            }`}
          >
            All ({menuItems.length})
          </button>
          {CATEGORIES.map((cat) => {
            const count = menuItems.filter((i) => i.category === cat).length;
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#D4AF37] text-white shadow-xs'
                    : 'bg-[#F8F5EC] text-[#5C5C5C] hover:text-[#1A1A1A] border border-[#EAE4D3]'
                }`}
              >
                {cat} {count > 0 && <span className="opacity-70">({count})</span>}
              </button>
            );
          })}
        </div>

        {/* Dietary Filter (Only for Food Restaurants, hidden for Feedo Mart & Feedo Meat) */}
        {bizCat === 'FOOD' && (
          <div className="flex gap-2">
            {(['ALL', 'VEG', 'NON_VEG'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setDietaryFilter(f)}
                className={`flex-1 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  dietaryFilter === f
                    ? 'bg-[#1A1A1A] text-white border-[#1A1A1A]'
                    : 'bg-[#F8F5EC] text-[#5C5C5C] border-[#EAE4D3] hover:border-[#D4AF37]'
                }`}
              >
                {f === 'ALL' ? '🍽 All Types' : f === 'VEG' ? '🟢 Pure Veg' : '🔴 Non-Veg'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Menu Items Grid (Clean Horizontal/Responsive Cards) ─────────────── */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-[#EAE4D3] shadow-xs space-y-3">
          <Utensils className="w-12 h-12 text-[#8C8C8C]/40 mx-auto" />
          <h3 className="text-base font-bold text-[#1A1A1A] font-heading">No menu items found</h3>
          <p className="text-xs text-[#5C5C5C] max-w-sm mx-auto">
            Try adjusting your search query or add a new dish to your menu.
          </p>
          <button
            onClick={handleAddNew}
            className="mt-2 px-4 py-2 bg-[#D4AF37] hover:bg-[#B8860B] text-white text-xs font-bold rounded-xl transition-all shadow-xs"
          >
            + Add New Dish
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className={`bg-white rounded-2xl p-4 border transition-all shadow-xs flex flex-col justify-between space-y-3 ${
                item.isAvailable ? 'border-[#EAE4D3] hover:border-[#D4AF37]' : 'border-slate-200 opacity-75'
              }`}
            >
              {/* Item Card Body: Thumbnail + Details */}
              <div className="flex gap-3 min-w-0">
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-[#F8F5EC] shrink-0 border border-[#EAE4D3]">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className={`w-full h-full object-cover transition-transform duration-300 ${
                      !item.isAvailable ? 'grayscale' : 'hover:scale-105'
                    }`}
                  />
                  {bizCat === 'FOOD' && (
                    <div className="absolute top-1.5 left-1.5">
                      <VegIndicator isVeg={item.isVeg} size="sm" />
                    </div>
                  )}
                  {item.isBestSeller && (
                    <div className="absolute bottom-1.5 left-1.5 bg-[#D4AF37] text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-xs flex items-center gap-0.5">
                      <Sparkles className="w-2.5 h-2.5" /> BEST
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-[#B8860B] uppercase tracking-wider truncate">
                      {item.category}
                    </span>
                    <span className="text-[10px] text-[#8C8C8C] flex items-center gap-0.5 shrink-0">
                      <Clock className="w-3 h-3" /> {item.preparationTimeMinutes}m
                    </span>
                  </div>

                  <h3 className="text-xs sm:text-sm font-bold text-[#1A1A1A] font-heading leading-snug line-clamp-2">
                    {item.name}
                  </h3>

                  <div className="flex items-baseline gap-2 pt-0.5">
                    <span className="text-sm font-black text-[#1A1A1A] tabular-nums font-mono">
                      ₹{item.discountPrice || item.price}
                    </span>
                    {item.discountPrice && (
                      <span className="text-[11px] text-[#8C8C8C] line-through tabular-nums font-mono">
                        ₹{item.price}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Instant In Stock / Out of Stock Toggle */}
              <div className="flex items-center justify-between pt-2 border-t border-[#EAE4D3] gap-2">
                <button
                  type="button"
                  onClick={() => toggleItemAvailability(item.id)}
                  className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    item.isAvailable
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${item.isAvailable ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                  <span>{item.isAvailable ? 'In Stock' : 'Out of Stock'}</span>
                </button>

                {/* Edit, Copy, Delete Buttons */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleEdit(item)}
                    title="Edit dish"
                    className="p-1.5 text-[#5C5C5C] hover:text-[#B8860B] hover:bg-[#F8F5EC] rounded-lg transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => duplicateMenuItem(item.id)}
                    title="Duplicate dish"
                    className="p-1.5 text-[#5C5C5C] hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => deleteMenuItem(item.id)}
                    title="Delete dish"
                    className="p-1.5 text-[#8C8C8C] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Menu Item Modal */}
      <AddEditMenuItemModal
        isOpen={isModalOpen}
        itemToEdit={itemToEdit}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
};

export default MenuScreen;
