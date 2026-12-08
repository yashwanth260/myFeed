import React, { useState } from 'react';
import { FAQS } from '../data/mockData';
import { CUSTOMER_QUICK_REPLIES } from '../types';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Phone,
  Mail,
  Send,
  HelpCircle,
  CheckCircle2,
  Sparkles
} from 'lucide-react';

interface HelpSupportScreenProps {
  onBack: () => void;
}

export const HelpSupportScreen: React.FC<HelpSupportScreenProps> = ({ onBack }) => {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    { sender: 'user' | 'bot'; text: string; time: string }[]
  >([
    {
      sender: 'bot',
      text: 'Hello Harsha! I am your Feedo Support Concierge. How can I assist you today?',
      time: 'Just now'
    }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [ticketSent, setTicketSent] = useState(false);
  const [ticketCategory, setTicketCategory] = useState('Order Issues');
  const [ticketDetails, setTicketDetails] = useState('');

  const toggleFaq = (index: number) => {
    setOpenFaqIndex((prev) => (prev === index ? null : index));
  };

  const sendChatMessage = (msgText: string) => {
    const trimmed = msgText.trim();
    if (!trimmed) return;

    setChatMessages((prev) => [
      ...prev,
      { sender: 'user', text: trimmed, time: 'Just now' }
    ]);

    // Instant bot response
    setTimeout(() => {
      let reply =
        "Thank you for contacting Feedo. A customer executive has received your query regarding '" +
        trimmed +
        "'. Live orders are backed by priority 24/7 hotline.";
      if (trimmed.toLowerCase().includes('cancel')) {
        reply =
          'Orders can be cancelled before store acceptance in the Live Order Tracking screen. For orders already in the kitchen, our team will assist directly.';
      } else if (trimmed.toLowerCase().includes('refund')) {
        reply =
          'Refunds for failed or cancelled transactions are credited back to your original source (UPI/Card) within 2-4 hours.';
      } else if (trimmed.toLowerCase().includes('where are you')) {
        reply =
          'Your active order is on the way! You can track live GPS coordinates on the Live Order Tracking screen.';
      } else if (trimmed.toLowerCase().includes('call me')) {
        reply =
          'Our support team and delivery partner have been notified to call your registered mobile number.';
      }

      setChatMessages((prev) => [
        ...prev,
        { sender: 'bot', text: reply, time: 'Just now' }
      ]);
    }, 600);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;
    sendChatMessage(inputMessage);
    setInputMessage('');
  };

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketDetails.trim()) return;
    setTicketSent(true);
  };

  return (
    <div className="pb-32 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5">
        <button
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white">Help & Support</h1>
          <p className="text-xs text-feedo-muted">24x7 customer assistance & instant resolution</p>
        </div>
      </div>

      {/* Quick Contact Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={() => setChatOpen(true)}
          className="p-4 rounded-3xl bg-feedo-card border border-feedo-gold/30 hover:border-feedo-gold transition-all text-left flex items-start gap-3 shadow-gold-sm"
        >
          <div className="w-10 h-10 rounded-2xl bg-feedo-gold/15 text-feedo-gold flex items-center justify-center flex-shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-white">Live Feedo Chat</h3>
            <p className="text-[11px] text-gray-400 mt-0.5">Instant AI resolution</p>
          </div>
        </button>

        <a
          href="tel:8123999769"
          className="p-4 rounded-3xl bg-feedo-card border border-white/10 hover:border-white/20 transition-all text-left flex items-start gap-3"
        >
          <div className="w-10 h-10 rounded-2xl bg-white/5 text-emerald-400 flex items-center justify-center flex-shrink-0">
            <Phone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-white">Helpline &amp; Customer Support</h3>
            <p className="text-[11px] text-gray-400 mt-0.5 font-mono">8123999769</p>
          </div>
        </a>

        <a
          href="mailto:feedodelivery@gmail.com"
          className="p-4 rounded-3xl bg-feedo-card border border-white/10 hover:border-white/20 transition-all text-left flex items-start gap-3"
        >
          <div className="w-10 h-10 rounded-2xl bg-white/5 text-sky-400 flex items-center justify-center flex-shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-white">Customer Support Email</h3>
            <p className="text-[11px] text-gray-400 mt-0.5 truncate">feedodelivery@gmail.com</p>
          </div>
        </a>
      </div>

      {/* FAQs Section */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 space-y-3">
        <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider pb-2 border-b border-white/10 flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-feedo-gold" />
          <span>Frequently Asked Questions</span>
        </h3>

        <div className="divide-y divide-white/5">
          {FAQS.map((faq, index) => {
            const isOpen = openFaqIndex === index;
            return (
              <div key={index} className="py-3">
                <button
                  onClick={() => toggleFaq(index)}
                  className="w-full text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-white"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-feedo-gold flex-shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <p className="text-xs text-gray-300 mt-2 leading-relaxed bg-black/40 p-3 rounded-2xl border border-white/5">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Report an Issue Form */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5">
        <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-3">
          Report an Issue or Submit Ticket
        </h3>

        {ticketSent ? (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
            <h4 className="text-sm font-bold text-white">Ticket Submitted Successfully!</h4>
            <p className="text-xs text-gray-300">
              Ticket #TKT-8921 has been registered. Our executive will reach out to you within 30 minutes.
            </p>
            <button
              onClick={() => {
                setTicketSent(false);
                setTicketDetails('');
              }}
              className="mt-2 text-xs text-feedo-gold underline font-semibold"
            >
              Submit another query
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitTicket} className="space-y-3">
            <div>
              <label className="text-xs text-gray-400 font-semibold block mb-1">Issue Category</label>
              <select
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value)}
                className="w-full bg-[#121217] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-feedo-gold/60"
              >
                <option value="Order Issues">Order Related Issue</option>
                <option value="Payment Issues">Payment / Refund Status</option>
                <option value="Delivery Delay">Delivery Partner Delay</option>
                <option value="Food Quality">Quality / Tamper Issue</option>
                <option value="App Feedback">App Feedback or Suggestions</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-gray-400 font-semibold block mb-1">Describe the Issue</label>
              <textarea
                rows={3}
                required
                value={ticketDetails}
                onChange={(e) => setTicketDetails(e.target.value)}
                placeholder="Please describe what happened..."
                className="w-full bg-[#121217] border border-white/10 rounded-xl p-3 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs shadow"
            >
              Submit Support Request
            </button>
          </form>
        )}
      </div>

      {/* Live Chat Modal Drawer */}
      {chatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md h-[550px] bg-feedo-card border border-feedo-gold/40 rounded-3xl flex flex-col shadow-2xl overflow-hidden">
            {/* Chat Header */}
            <div className="p-4 bg-[#14141C] border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-feedo-gold text-black flex items-center justify-center font-bold">
                  <Sparkles className="w-4 h-4 fill-black" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white">Feedo Smart Assistant</h3>
                  <span className="text-[10px] text-emerald-400 font-medium">● Online</span>
                </div>
              </div>
              <button
                onClick={() => setChatOpen(false)}
                className="text-xs text-gray-400 hover:text-white"
              >
                ✕ Close
              </button>
            </div>

            {/* Chat Body */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#0B0B0E]">
              {chatMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] p-3 rounded-2xl text-xs leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-feedo-gold text-black font-medium'
                        : 'bg-[#181824] text-white border border-white/10'
                    }`}
                  >
                    {msg.text}
                    <p
                      className={`text-[9px] mt-1 text-right ${
                        msg.sender === 'user' ? 'text-black/60' : 'text-gray-500'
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
                    onClick={() => sendChatMessage(reply)}
                    className="px-3 py-1.5 rounded-full text-[11px] font-medium bg-white/5 hover:bg-feedo-gold/20 text-gray-200 hover:text-feedo-gold border border-white/10 hover:border-feedo-gold/40 transition-all whitespace-nowrap flex-shrink-0 cursor-pointer"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            </div>

            {/* Chat Input */}
            <form onSubmit={handleSendMessage} className="p-3 bg-[#14141C] border-t border-white/10 flex gap-2">
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Type your message..."
                className="flex-1 bg-[#0E0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
              />
              <button
                type="submit"
                className="w-9 h-9 rounded-xl bg-gold-gradient text-black flex items-center justify-center font-bold shadow"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

