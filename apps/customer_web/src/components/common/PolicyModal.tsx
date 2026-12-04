import React, { useState } from 'react';
import { X, Shield, FileText, Lock, Smartphone, Check } from 'lucide-react';

export type PolicyTab = 'terms' | 'privacy' | 'user-agreement' | 'permissions';

interface PolicyModalProps {
  isOpen: boolean;
  initialTab?: PolicyTab;
  onClose: () => void;
  onAccept?: () => void;
}

export const PolicyModal: React.FC<PolicyModalProps> = ({
  isOpen,
  initialTab = 'terms',
  onClose,
  onAccept
}) => {
  const [activeTab, setActiveTab] = useState<PolicyTab>(initialTab);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-xl bg-[#0E0E14] border border-feedo-gold/30 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-[#14141D]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-feedo-gold/15 border border-feedo-gold/40 flex items-center justify-center text-feedo-gold">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">FEEDO Legal & Privacy Policies</h3>
              <p className="text-[11px] text-feedo-gold font-medium">Policy Version: v2.4 (2026 Edition)</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close policies"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Policy Tabs */}
        <div className="flex border-b border-white/10 bg-[#101018] overflow-x-auto no-scrollbar">
          {[
            { id: 'terms', label: 'Terms & Conditions', icon: FileText },
            { id: 'privacy', label: 'Privacy Policy', icon: Lock },
            { id: 'user-agreement', label: 'User Agreement', icon: Shield },
            { id: 'permissions', label: 'Data Usage & Permissions', icon: Smartphone }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as PolicyTab)}
                className={`flex-1 min-w-[120px] py-3 px-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-all border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'border-feedo-gold text-feedo-gold bg-feedo-gold/5'
                    : 'border-transparent text-gray-400 hover:text-gray-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-gray-300 leading-relaxed">
          {/* 1. Terms & Conditions */}
          {activeTab === 'terms' && (
            <div className="space-y-3.5">
              <h4 className="text-sm font-bold text-white uppercase tracking-wider text-feedo-gold">
                1. FEEDO Customer Terms & Conditions
              </h4>
              <p>
                Welcome to <strong>FEEDO</strong>. By accessing or using the FEEDO platform, mobile application, or web application, you enter into a binding agreement with FEEDO Logistics & Technologies Pvt. Ltd.
              </p>
              <div>
                <h5 className="font-bold text-white mb-1">1.1 Eligibility & Account Registration</h5>
                <p>
                  You must be at least 18 years old or under adult supervision to register. Registration requires a verified mobile number via OTP. You agree that all information supplied is truthful and updated.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">1.2 Discovery Perimeter & Geodesic Restrictions</h5>
                <p>
                  FEEDO operates within a strict maximum <strong>20 KM radius</strong> from your selected GPS location. Merchants, restaurants, and cloud kitchens located outside 20 KM are strictly excluded to maintain food freshness and delivery timeliness.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">1.3 Pricing, Taxes & Platform Charges</h5>
                <p>
                  All menu item and product prices are displayed in Indian Rupees (₹) and include applicable taxes (GST). An itemized bill detailing subtotal, 5% GST, platform fee (₹5), delivery fee, and optional driver tips is provided prior to payment confirmation.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">1.4 Single-Merchant & Single-Category Cart Policy</h5>
                <p>
                  To guarantee order integrity, a customer order may only contain items from a single restaurant or merchant per food delivery, and items from exactly one primary category (FOOD, FEEDOMART, MEAT, or SEA FOOD) per transaction.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">1.5 Cancellations & Refunds</h5>
                <p>
                  Orders can be cancelled before kitchen acceptance. Once cooking commences or fresh butchery cutting starts, cancellations are subject to merchant approval. Defective or damaged items reported with photographic evidence in Help & Support are eligible for immediate refund.
                </p>
              </div>
            </div>
          )}

          {/* 2. Privacy Policy */}
          {activeTab === 'privacy' && (
            <div className="space-y-3.5">
              <h4 className="text-sm font-bold text-white uppercase tracking-wider text-feedo-gold">
                2. FEEDO Privacy & Data Protection Policy
              </h4>
              <p>
                Your privacy is paramount. FEEDO complies with all applicable personal data protection laws and the Digital Personal Data Protection Act (DPDPA).
              </p>
              <div>
                <h5 className="font-bold text-white mb-1">2.1 Information We Collect</h5>
                <p>
                  - <strong>Account Information</strong>: Verified phone number, full name, optional email address.
                  <br />
                  - <strong>Location Data</strong>: Accurate GPS coordinates obtained solely when discovering restaurants within 20 KM and routing delivery partners to your drop point.
                  <br />
                  - <strong>Transaction Details</strong>: Order history, payment confirmation references (we never store CVV or bank passwords).
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">2.2 Masked Calling & Contact Privacy</h5>
                <p>
                  When you contact a delivery partner or when a delivery partner contacts you, FEEDO routes the call through virtual masked numbers. Your personal telephone number is never exposed to third-party drivers or restaurant staff.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">2.3 Zero Third-Party Selling</h5>
                <p>
                  FEEDO never rents, trades, or sells customer identity, search histories, or location coordinates to third-party advertisers or data brokers.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">2.4 Data Retention & Account Deletion</h5>
                <p>
                  You may request complete account data deletion at any time via Profile & Support.
                </p>
              </div>
            </div>
          )}

          {/* 3. User Agreement */}
          {activeTab === 'user-agreement' && (
            <div className="space-y-3.5">
              <h4 className="text-sm font-bold text-white uppercase tracking-wider text-feedo-gold">
                3. FEEDO End-User Agreement
              </h4>
              <p>
                This agreement governs your rights and responsibilities when ordering food, groceries, fresh poultry, meat, and seafood through FEEDO.
              </p>
              <div>
                <h5 className="font-bold text-white mb-1">3.1 Fair Usage & Anti-Fraud</h5>
                <p>
                  Discount coupons, promotional welcome codes (e.g. WELCOME50), and loyalty credits must be redeemed in accordance with their designated terms. Fraudulent multi-accounting or fraudulent chargeback claims will result in immediate termination.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">3.2 Delivery Partner Safety & Respect</h5>
                <p>
                  FEEDO maintains a strict zero-tolerance policy against physical, verbal, or discriminatory abuse of delivery partners and customer support agents.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">3.3 Tamper-Evident Bag Verification</h5>
                <p>
                  Every restaurant order is dispatched with a sealed, tamper-evident bag. If the safety seal is broken upon arrival, customers are instructed to reject the delivery and request immediate re-dispatch through the app.
                </p>
              </div>
            </div>
          )}

          {/* 4. Permission and Data Usage Policy */}
          {activeTab === 'permissions' && (
            <div className="space-y-3.5">
              <h4 className="text-sm font-bold text-white uppercase tracking-wider text-feedo-gold">
                4. Permission & Data Usage Policy
              </h4>
              <p>
                FEEDO adheres strictly to the principle of data minimization. We only request permissions necessary to provide features you explicitly interact with.
              </p>
              <div>
                <h5 className="font-bold text-white mb-1">4.1 Phone & Calling</h5>
                <p>
                  Enables one-tap voice calling between you and your delivery rider when they reach your gate. We do not read call logs, contacts, or phone hardware states.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">4.2 Microphone</h5>
                <p>
                  Required only when recording voice delivery instructions (e.g. "leave package at flat 402") or utilizing voice search for dishes and groceries. No background audio recording occurs.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">4.3 Camera & Photos</h5>
                <p>
                  Required solely when you choose to take a photo of an order issue for refund validation, scan an on-delivery payment QR code, or upload a profile picture. We use system photo pickers wherever supported.
                </p>
              </div>
              <div>
                <h5 className="font-bold text-white mb-1">4.4 Push Notifications</h5>
                <p>
                  Used to transmit critical order lifecycle milestones (Order Accepted, Cooking, Rider Assigned, Arrived at Location) and safety alerts. Optional marketing notifications can be disabled in settings at any time.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 bg-[#12121A] flex items-center justify-between">
          <p className="text-[11px] text-gray-400">
            Last Updated: January 2026 • Verified Legal Record
          </p>
          <div className="flex gap-2">
            {onAccept && (
              <button
                onClick={() => {
                  onAccept();
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-gold-gradient text-black font-extrabold text-xs flex items-center gap-1.5 shadow-gold-sm hover:opacity-95 transition-all"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Agree & Accept</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white font-bold text-xs border border-white/10 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

