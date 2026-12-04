import React, { useState } from 'react';
import { OrderTimelineItem, OrderTimelineStage, DeliveryPartner, CUSTOMER_QUICK_REPLIES } from '../../types';
import {
  CheckCircle2,
  Clock,
  Circle,
  Phone,
  MessageSquare,
  ShieldCheck,
  Star,
  Play,
  RotateCcw,
  Sparkles,
  Send,
  X
} from 'lucide-react';

interface OrderTimelineProps {
  timeline: OrderTimelineItem[];
  currentStage: OrderTimelineStage;
  deliveryPartner?: DeliveryPartner;
  estimatedDeliveryTime?: string;
  onAdvanceStage: () => void;
  onResetOrder: () => void;
}

export const OrderTimeline: React.FC<OrderTimelineProps> = ({
  timeline,
  currentStage,
  deliveryPartner,
  estimatedDeliveryTime = '20-25 mins',
  onAdvanceStage,
  onResetOrder
}) => {
  const isDelivered = currentStage === 'DELIVERED';
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: 'user' | 'partner'; text: string; time: string }>
  >([
    {
      sender: 'partner',
      text: `Hi! I am your delivery partner. I'm on the way with your order. Feel free to message me here.`,
      time: 'Just now'
    }
  ]);
  const [inputMessage, setInputMessage] = useState('');

  const handleSendChatMessage = (textToSend?: string) => {
    const text = (textToSend ?? inputMessage).trim();
    if (!text) return;

    setChatMessages((prev) => [
      ...prev,
      { sender: 'user', text, time: 'Just now' }
    ]);

    if (!textToSend) {
      setInputMessage('');
    }

    setTimeout(() => {
      let reply = 'Got it! Thanks for letting me know.';
      const lower = text.toLowerCase();
      if (lower.includes('where are you')) {
        reply = "I'm about 3-5 minutes away, just approaching your street!";
      } else if (lower.includes('entrance')) {
        reply = "Noted! I'll hand it over directly to you at the entrance.";
      } else if (lower.includes('call me')) {
        reply = 'Sure! Calling your registered number right away.';
      } else if (lower.includes('sharing my location') || lower.includes('location')) {
        reply = 'Received your location pin, following direct GPS.';
      } else if (lower.includes('2 minutes') || lower.includes('be there')) {
        reply = "No problem at all! Take your time, I'm parked outside.";
      }

      setChatMessages((prev) => [
        ...prev,
        { sender: 'partner', text: reply, time: 'Just now' }
      ]);
    }, 600);
  };

  return (
    <div className="space-y-6">
      
      {/* Simulation Controls for testing/demo (as requested in prompt) */}
      <div className="p-3.5 rounded-2xl bg-feedo-card border border-feedo-gold/30 flex items-center justify-between gap-3 shadow-gold-sm">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-feedo-gold" />
          <div>
            <p className="text-xs font-bold text-white">Live Tracking Simulator</p>
            <p className="text-[10px] text-gray-400">Step through all 8 backend order stages</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isDelivered ? (
            <button
              onClick={onAdvanceStage}
              className="px-3 py-1.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow hover:opacity-95 flex items-center gap-1.5 transition-all"
            >
              <Play className="w-3.5 h-3.5 fill-black" />
              <span>Next Stage ▶</span>
            </button>
          ) : (
            <button
              onClick={onResetOrder}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs border border-white/20 flex items-center gap-1.5 transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo</span>
            </button>
          )}
        </div>
      </div>

      {/* Delivery Partner Card (if partner assigned or on the way) */}
      {deliveryPartner && (
        <div className="p-4 rounded-3xl bg-[#14141B] border border-feedo-gold/30 flex items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="relative">
              <img
                src={deliveryPartner.photo}
                alt={deliveryPartner.name}
                className="w-12 h-12 rounded-2xl object-cover border border-feedo-gold/50"
              />
              <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-black flex items-center justify-center">
                <ShieldCheck className="w-2.5 h-2.5 text-black" />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white">{deliveryPartner.name}</h4>
                <div className="flex items-center gap-0.5 bg-feedo-gold/20 text-feedo-gold px-1.5 py-0.5 rounded text-[10px] font-bold">
                  <Star className="w-2.5 h-2.5 fill-feedo-gold" />
                  <span>{deliveryPartner.rating}</span>
                </div>
              </div>
              <p className="text-[11px] text-gray-400">
                {deliveryPartner.vehicleType} • {deliveryPartner.vehicleNumber}
              </p>
              <p className="text-[10px] text-feedo-gold font-medium mt-0.5">
                Vaccinated & Temperature Checked
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`tel:${deliveryPartner.phone}`}
              className="w-10 h-10 rounded-2xl bg-feedo-gold text-black flex items-center justify-center hover:opacity-90 shadow-gold-sm transition-all"
              title="Call Delivery Partner"
            >
              <Phone className="w-4 h-4 fill-black" />
            </a>
            <button
              onClick={() => setIsChatOpen(true)}
              className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 text-white border border-white/10 flex items-center justify-center transition-all"
              title="Chat with Delivery Partner"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Delivery Partner Live Chat Modal */}
      {isChatOpen && deliveryPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md h-[560px] bg-feedo-card border border-feedo-gold/40 rounded-3xl flex flex-col shadow-2xl overflow-hidden">
            {/* Chat Header */}
            <div className="p-4 bg-[#14141C] border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <img
                    src={deliveryPartner.photo}
                    alt={deliveryPartner.name}
                    className="w-10 h-10 rounded-2xl object-cover border border-feedo-gold/50"
                  />
                  <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border border-black" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs sm:text-sm font-bold text-white">{deliveryPartner.name}</h3>
                    <span className="text-[10px] font-bold text-feedo-gold bg-feedo-gold/15 px-1.5 py-0.5 rounded">
                      ★ {deliveryPartner.rating}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400">
                    {deliveryPartner.vehicleType} • <span className="text-emerald-400 font-medium">Online</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsChatOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center justify-center transition-colors"
                aria-label="Close Chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Chat Messages */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#0B0B0E]">
              {chatMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] p-3 rounded-2xl text-xs leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-feedo-gold text-black font-semibold rounded-tr-sm shadow-gold-sm'
                        : 'bg-[#181824] text-white border border-white/10 rounded-tl-sm'
                    }`}
                  >
                    {msg.text}
                    <p
                      className={`text-[9px] mt-1 text-right ${
                        msg.sender === 'user' ? 'text-black/60 font-medium' : 'text-gray-500'
                      }`}
                    >
                      {msg.time}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Top Quick Reply Suggestions (Exactly 5 compact clickable chips) */}
            <div className="px-3 pt-2.5 pb-2 bg-[#121218] border-t border-white/5">
              <p className="text-[10px] font-bold text-feedo-muted uppercase tracking-wider mb-2">
                Quick Replies
              </p>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {CUSTOMER_QUICK_REPLIES.slice(0, 5).map((reply, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendChatMessage(reply)}
                    className="px-3 py-1.5 rounded-full text-[11px] font-medium bg-white/5 hover:bg-feedo-gold/20 text-gray-200 hover:text-feedo-gold border border-white/10 hover:border-feedo-gold/40 transition-all whitespace-nowrap flex-shrink-0 cursor-pointer"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            </div>

            {/* Chat Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChatMessage();
              }}
              className="p-3 bg-[#14141C] border-t border-white/10 flex gap-2"
            >
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Type a message to rider..."
                className="flex-1 bg-[#0E0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="w-9 h-9 rounded-xl bg-gold-gradient text-black flex items-center justify-center font-bold shadow hover:opacity-90 transition-opacity flex-shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 8-Stage Timeline */}
      <div className="p-5 rounded-3xl bg-[#14141B] border border-white/5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h3 className="text-sm font-extrabold text-white">Live Order Progress</h3>
            <p className="text-xs text-feedo-muted">Updated in real-time from store & rider</p>
          </div>
          <span className="text-xs font-bold text-feedo-gold bg-feedo-gold/10 px-2.5 py-1 rounded-xl border border-feedo-gold/30">
            ETA: {estimatedDeliveryTime}
          </span>
        </div>

        <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-white/10">
          {timeline.map((item, index) => {
            const isCompleted = item.completed;
            const isActive = item.active;

            return (
              <div key={item.stage} className="relative flex items-start gap-4">
                {/* Node Indicator */}
                <div
                  className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center transition-all ${
                    isCompleted
                      ? 'bg-feedo-gold text-black shadow-gold-sm'
                      : isActive
                      ? 'bg-black border-2 border-feedo-gold text-feedo-gold animate-pulse'
                      : 'bg-[#181822] border border-white/20 text-gray-500'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 fill-black text-black stroke-[3]" />
                  ) : isActive ? (
                    <div className="w-2 h-2 rounded-full bg-feedo-gold animate-ping" />
                  ) : (
                    <Circle className="w-2 h-2" />
                  )}
                </div>

                {/* Stage Content */}
                <div className="flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4
                      className={`text-xs sm:text-sm font-bold ${
                        isActive
                          ? 'text-feedo-gold'
                          : isCompleted
                          ? 'text-white'
                          : 'text-gray-500'
                      }`}
                    >
                      {item.label}
                    </h4>

                    {item.timestamp && (
                      <span className="text-[10px] text-gray-400 font-medium">
                        {item.timestamp}
                      </span>
                    )}
                  </div>

                  <p
                    className={`text-xs mt-0.5 ${
                      isActive ? 'text-gray-200' : 'text-gray-500'
                    }`}
                  >
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
};

