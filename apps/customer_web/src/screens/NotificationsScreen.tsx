import React, { useState } from 'react';
import { useNotifications } from '../context/NotificationContext';
import { ArrowLeft, Bell, CheckCheck, Tag, ShoppingBag, Sparkles, AlertCircle } from 'lucide-react';

interface NotificationsScreenProps {
  onBack: () => void;
  onTrackOrder?: (orderId: string) => void;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({
  onBack,
  onTrackOrder
}) => {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [filter, setFilter] = useState<'all' | 'order' | 'offer'>('all');

  const filtered = notifications.filter((n) => {
    if (filter === 'all') return true;
    return n.type === filter;
  });

  return (
    <div className="pb-32 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between py-3 border-b border-white/5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Back"
            className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-black text-white">Notifications</h1>
            <p className="text-xs text-feedo-muted">
              {unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'}
            </p>
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={markAllAsRead}
            className="text-xs text-feedo-gold font-bold hover:underline flex items-center gap-1"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2">
        {(['all', 'order', 'offer'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition-all ${
              filter === t
                ? 'bg-feedo-gold text-black shadow-gold-sm'
                : 'bg-white/5 text-gray-400 hover:text-white'
            }`}
          >
            {t === 'all' ? 'All Updates' : t === 'order' ? 'Orders' : 'Offers & Deals'}
          </button>
        ))}
      </div>

      {/* Notifications List */}
      <div className="space-y-3">
        {filtered.length > 0 ? (
          filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => {
                markAsRead(item.id);
                if (item.orderId && onTrackOrder) {
                  onTrackOrder(item.orderId);
                }
              }}
              className={`p-4 rounded-3xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                !item.read
                  ? 'bg-feedo-gold/10 border-feedo-gold/40 shadow-sm'
                  : 'bg-feedo-card border-white/5 opacity-80'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                  item.type === 'order'
                    ? 'bg-feedo-gold/20 text-feedo-gold'
                    : item.type === 'offer'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-blue-500/20 text-blue-400'
                }`}
              >
                {item.type === 'order' ? (
                  <ShoppingBag className="w-5 h-5" />
                ) : item.type === 'offer' ? (
                  <Tag className="w-5 h-5" />
                ) : (
                  <Bell className="w-5 h-5" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                    {item.title}
                  </h4>
                  <span className="text-[10px] text-gray-400 font-medium flex-shrink-0">
                    {item.timestamp}
                  </span>
                </div>
                <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                  {item.message}
                </p>
                {item.orderId && (
                  <span className="text-[11px] text-feedo-gold font-bold underline mt-1.5 inline-block">
                    Track this delivery →
                  </span>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
            <Bell className="w-12 h-12 text-gray-600 mx-auto mb-3" />
            <h3 className="text-base font-bold text-white">No notifications</h3>
            <p className="text-xs text-gray-400 mt-1">You're up to date on all delivery notifications.</p>
          </div>
        )}
      </div>
    </div>
  );
};

