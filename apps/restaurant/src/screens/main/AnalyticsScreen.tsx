import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  TrendingUp,
  Award,
  BarChart3,
  Calendar,
  Zap,
  ShoppingBag,
} from 'lucide-react';
import {
  AreaChart,
  BarChart,
  PieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Area,
  Bar,
  Pie,
  Cell,
} from 'recharts';

// Demo Trend Datasets
const revenueTrendToday = [
  { day: '8 AM',  revenue: 1200 },
  { day: '10 AM', revenue: 2400 },
  { day: '12 PM', revenue: 6800 },
  { day: '2 PM',  revenue: 8900 },
  { day: '4 PM',  revenue: 5400 },
  { day: '6 PM',  revenue: 11200 },
  { day: '8 PM',  revenue: 16800 },
  { day: '10 PM', revenue: 9400 },
];

const revenueTrend7 = [
  { day: 'Mon', revenue: 10450 },
  { day: 'Tue', revenue: 11200 },
  { day: 'Wed', revenue: 12850 },
  { day: 'Thu', revenue: 14600 },
  { day: 'Fri', revenue: 16920 },
  { day: 'Sat', revenue: 18450 },
  { day: 'Sun', revenue: 21500 },
];

const revenueTrend30 = Array.from({ length: 30 }, (_, i) => ({
  day: `D${i + 1}`,
  revenue: Math.round(8000 + (i % 7) * 1800 + i * 250),
}));

const peakHoursData = [
  { hour: '11am', orders: 12 },
  { hour: '12pm', orders: 24 },
  { hour: '1pm',  orders: 28 },
  { hour: '2pm',  orders: 15 },
  { hour: '5pm',  orders: 10 },
  { hour: '6pm',  orders: 18 },
  { hour: '7pm',  orders: 32 },
  { hour: '8pm',  orders: 38 },
  { hour: '9pm',  orders: 25 },
  { hour: '10pm', orders: 14 },
];

const categoryData = [
  { name: 'Biryani & Rice', value: 42 },
  { name: 'Starters',       value: 24 },
  { name: 'Main Course',    value: 16 },
  { name: 'Breads',         value: 10 },
  { name: 'Beverages',      value: 8 },
];

const GOLD_PIE_COLORS = ['#D4AF37', '#B8860B', '#F5D77A', '#10B981', '#3B82F6'];

const topDishes = [
  { name: 'Chicken Dum Biryani',   orders: 42, revenue: 15120, share: 42 },
  { name: 'Chicken 65 (Boneless)', orders: 35, revenue: 8400,  share: 24 },
  { name: 'Paneer Butter Masala',  orders: 28, revenue: 6720,  share: 18 },
  { name: 'Butter Garlic Naan',    orders: 20, revenue: 1600,  share: 10 },
  { name: 'Mango Lassi Special',   orders: 15, revenue: 1350,  share: 6 },
];

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ value: number; name?: string }>;
  label?: string;
}

const CustomTooltip: React.FC<TooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#1A1A1A] text-white text-xs px-3 py-2 rounded-xl shadow-xl border border-[#D4AF37]/40">
      <p className="font-bold mb-1 text-[#F5D77A]">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="text-[#F8F5EC] tabular-nums">
          {p.name === 'revenue' ? `Revenue: ₹${p.value?.toLocaleString('en-IN')}` : `${p.name}: ${p.value}`}
        </p>
      ))}
    </div>
  );
};

export const AnalyticsScreen: React.FC = () => {
  const { menuItems, orders } = useApp();
  const [timeframe, setTimeframe] = useState<'today' | '7days' | '30days'>('7days');

  const validOrders = orders.filter(
    (o) => o.status !== 'RESTAURANT_REJECTED' && o.status !== 'CUSTOMER_CANCELLED'
  );
  const totalOrdersCount = orders.length;
  const totalRevenue = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const avgOrderValue = totalOrdersCount > 0 ? Math.round(totalRevenue / totalOrdersCount) : 0;

  const revenueTrendData =
    timeframe === 'today'
      ? revenueTrendToday
      : timeframe === '30days'
      ? revenueTrend30
      : revenueTrend7;

  return (
    <div className="space-y-6 animate-in fade-in pb-24 md:pb-8">

      {/* ── Top Bar & Timeframe Switcher ────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#B8860B] uppercase tracking-wider">Performance Intelligence</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
            <span className="text-xs text-[#8C8C8C]">Live Metrics</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#1A1A1A] font-heading mt-0.5">
            Business Analytics & Trends
          </h1>
        </div>

        {/* Timeframe Switcher Pills */}
        <div className="flex bg-[#F8F5EC] p-1 rounded-2xl border border-[#EAE4D3] shadow-2xs self-start sm:self-auto">
          {(['today', '7days', '30days'] as const).map((period) => (
            <button
              key={period}
              type="button"
              onClick={() => setTimeframe(period)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                timeframe === period
                  ? 'bg-[#D4AF37] text-white shadow-xs font-black'
                  : 'text-[#5C5C5C] hover:text-[#1A1A1A]'
              }`}
            >
              {period === 'today' ? 'Today' : period === '7days' ? '7 Days' : '30 Days'}
            </button>
          ))}
        </div>
      </div>

      {/* ── 4 Key KPI Cards ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-1">
          <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Total Orders</span>
          <h3 className="text-2xl sm:text-3xl font-black text-[#1A1A1A] font-heading tabular-nums">
            {totalOrdersCount}
          </h3>
          <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
            <TrendingUp className="w-3 h-3" /> +14% vs prev
          </span>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-1">
          <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Gross Revenue</span>
          <h3 className="text-2xl sm:text-3xl font-black text-emerald-700 font-heading tabular-nums">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </h3>
          <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
            <TrendingUp className="w-3 h-3" /> Net Sales
          </span>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-1">
          <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Avg Order Value</span>
          <h3 className="text-2xl sm:text-3xl font-black text-[#1A1A1A] font-heading tabular-nums">
            ₹{avgOrderValue}
          </h3>
          <span className="text-[11px] text-[#8C8C8C]">Per checkout</span>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-1">
          <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Avg Prep Time</span>
          <h3 className="text-2xl sm:text-3xl font-black text-[#B8860B] font-heading tabular-nums">
            18.5 mins
          </h3>
          <span className="text-[11px] font-bold text-emerald-600">⚡ Target on track</span>
        </div>
      </div>

      {/* ── Revenue Trend Chart (Responsive w-full h-64) ─────────────────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-[#EAE4D3] shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#EAE4D3] pb-3">
          <div>
            <h3 className="text-base font-bold text-[#1A1A1A] font-heading">Revenue Trajectory</h3>
            <p className="text-xs text-[#5C5C5C]">
              Gross revenue collected across {timeframe === 'today' ? 'today' : timeframe === '7days' ? 'the last 7 days' : 'the last 30 days'}
            </p>
          </div>
          <span className="text-[10px] font-bold text-[#B8860B] bg-[#F8F5EC] px-2.5 py-1 rounded-full border border-[#EAE4D3]">
            ₹ INR Tabular
          </span>
        </div>

        <div className="w-full h-64 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={revenueTrendData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="goldRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#F8F5EC" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#8C8C8C' }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: '#8C8C8C' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="revenue"
                name="revenue"
                stroke="#D4AF37"
                strokeWidth={2.5}
                fill="url(#goldRevenueGrad)"
                dot={{ r: 3, fill: '#B8860B', strokeWidth: 0 }}
                activeDot={{ r: 6, fill: '#D4AF37' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Peak Hours & Category Share ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Peak Hours Bar Chart */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-4">
          <div className="border-b border-[#EAE4D3] pb-3">
            <h3 className="text-base font-bold text-[#1A1A1A] font-heading">Peak Kitchen Hours</h3>
            <p className="text-xs text-[#5C5C5C]">Hourly incoming order distribution</p>
          </div>
          <div className="w-full h-52 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={peakHoursData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F8F5EC" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#8C8C8C' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#8C8C8C' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="orders" name="Orders" fill="#D4AF37" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Share Donut */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-4">
          <div className="border-b border-[#EAE4D3] pb-3">
            <h3 className="text-base font-bold text-[#1A1A1A] font-heading">Category Share</h3>
            <p className="text-xs text-[#5C5C5C]">Sales distribution by cuisine segment</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="h-44 w-44 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={36}
                    outerRadius={64}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {categoryData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={GOLD_PIE_COLORS[index % GOLD_PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => [`${value}%`, 'Volume']}
                    contentStyle={{ fontSize: 11, borderRadius: 8 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 flex-1 min-w-0">
              {categoryData.map((cat, i) => (
                <div key={cat.name} className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: GOLD_PIE_COLORS[i % GOLD_PIE_COLORS.length] }}
                  />
                  <span className="text-xs text-[#5C5C5C] flex-1 truncate">{cat.name}</span>
                  <span className="text-xs font-bold text-[#1A1A1A] tabular-nums">{cat.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Top Selling Dishes Ranked List ──────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-[#EAE4D3] shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#EAE4D3] pb-3">
          <div>
            <h3 className="text-base font-bold text-[#1A1A1A] font-heading">Top Selling Dishes</h3>
            <p className="text-xs text-[#5C5C5C]">Ranked by checkout volume and total revenue</p>
          </div>
          <div className="w-8 h-8 rounded-xl bg-amber-50 flex items-center justify-center text-[#B8860B]">
            <Award className="w-4 h-4" />
          </div>
        </div>

        <div className="space-y-3">
          {topDishes.map((dish, idx) => (
            <div key={dish.name} className="p-3 bg-[#F8F5EC] rounded-xl border border-[#EAE4D3] space-y-1.5">
              <div className="flex items-center justify-between text-xs sm:text-sm gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-5 h-5 rounded-md bg-[#D4AF37] text-white text-[10px] font-black flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="font-bold text-[#1A1A1A] truncate">{dish.name}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 tabular-nums font-mono text-xs font-bold">
                  <span className="text-[#5C5C5C]">{dish.orders} orders</span>
                  <span className="text-[#1A1A1A]">₹{dish.revenue.toLocaleString()}</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-[#EAE4D3] h-1.5 rounded-full overflow-hidden">
                <div
                  style={{ width: `${dish.share * 2}%` }}
                  className="bg-[#D4AF37] h-full rounded-full"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AnalyticsScreen;
