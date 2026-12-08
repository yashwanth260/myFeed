import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { legalService, LEGAL_VERSIONS } from '../../services/legalService';
import { PRIVACY_SECTIONS } from './PrivacyPolicyScreen';
import {
  Scale,
  FileText,
  ShieldCheck,
  Lock,
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  X,
  ExternalLink,
  Search,
  BookOpen,
} from 'lucide-react';

export interface TermsSection {
  number: number;
  category?: string;
  title: string;
  summary: string;
  content: string[];
}

export const PARTNER_TERMS_HEADER = {
  title: 'FEEDO – RESTAURANT & STORE PARTNER TERMS & CONDITIONS',
  lastUpdated: 'Last Updated: 8 December 2026',
  intro:
    'By registering and operating as a Partner on the Feedo platform, all restaurants, hotels, cafés, cloud kitchens, meat shops, grocery stores, fruit shops, and vegetable vendors agree to comply with the following Terms & Conditions.',
  closingBrand: 'FEEDO',
  closingTagline: 'Your Food. Your Choice. Delivered with Care.',
  closingThanks: 'Thank you for partnering with Feedo!',
};

export const TERMS_SECTIONS: TermsSection[] = [
  {
    number: 1,
    category: 'General Platform & Payment Conditions',
    title: 'Platform Commission',
    summary: '25% platform commission on every eligible order.',
    content: [
      'Feedo will charge a 25% platform commission on every eligible order received through the Feedo platform.',
    ],
  },
  {
    number: 2,
    category: 'General Platform & Payment Conditions',
    title: 'Payment Gateway Charges',
    summary: 'Additional 2% Razorpay payment gateway processing charge.',
    content: [
      'An additional 2% charge will apply towards Razorpay payment gateway processing.',
    ],
  },
  {
    number: 3,
    category: 'General Platform & Payment Conditions',
    title: 'Total Deductions',
    summary: '27% total deduction (25% Feedo + 2% Razorpay); Partner receives remaining 73%.',
    content: [
      'The total deduction will be 27% (25% Feedo commission + 2% Razorpay charges). The Partner will receive the remaining 73% of the applicable order value, subject to applicable adjustments and taxes.',
    ],
  },
  {
    number: 4,
    category: 'General Platform & Payment Conditions',
    title: 'Next-Day Payment Settlement',
    summary: 'Next-working-day settlement after bank opening in the morning.',
    content: [
      'Feedo follows a next-working-day settlement policy. Eligible partner payments will be processed on the next banking working day after the bank opens in the morning.',
    ],
  },
  {
    number: 5,
    category: 'General Platform & Payment Conditions',
    title: 'Sunday and Bank Holidays',
    summary: 'No settlements on Sundays or bank holidays; carried forward to next working day.',
    content: [
      'No payment settlements will be processed on Sundays or officially declared bank holidays. Payments scheduled for these days will be carried forward to the next available banking working day.',
    ],
  },
  {
    number: 6,
    category: 'General Platform & Payment Conditions',
    title: 'Bank Account Details',
    summary: 'Partners must provide valid bank details; delays from incorrect details excluded.',
    content: [
      'Partners must provide correct and valid bank account details. Feedo is not responsible for payment delays caused by incorrect account information or bank-side issues.',
    ],
  },
  {
    number: 7,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Food Quality',
    summary: 'Maintain food quality, freshness, taste, hygiene, and safety for every order.',
    content: [
      'Restaurants must maintain proper food quality, freshness, taste, hygiene, and safety standards for every order.',
    ],
  },
  {
    number: 8,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Food Safety Licence',
    summary: 'Maintain valid FSSAI registration or licences and comply with food safety rules.',
    content: [
      'Restaurants must maintain valid FSSAI registration or licences, as applicable, and comply with government food safety regulations.',
    ],
  },
  {
    number: 9,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Order Acceptance',
    summary: 'Accept or reject incoming orders promptly without unnecessary delay.',
    content: [
      'Restaurants must accept or reject incoming orders promptly and must not unnecessarily delay order confirmation.',
    ],
  },
  {
    number: 10,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Order Preparation',
    summary: 'Prepare accepted orders within estimated time with all items accurate.',
    content: [
      'Once an order is accepted, restaurants must prepare it within the estimated preparation time and ensure all ordered items are correct.',
    ],
  },
  {
    number: 11,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Order Availability',
    summary: 'Keep menu and item availability updated accurately.',
    content: [
      'Restaurants must keep their menu and item availability updated. Unavailable items must not be shown as available.',
    ],
  },
  {
    number: 12,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Order Accuracy',
    summary: 'Provide exact food items, quantities, customisations, and customer instructions.',
    content: [
      'Restaurants are responsible for providing the correct food items, quantities, customisations, and customer instructions.',
    ],
  },
  {
    number: 13,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Order Handover',
    summary: 'Hand over orders only to authorised Feedo delivery partners after verification.',
    content: [
      'Orders must be handed over only to authorised Feedo delivery partners after verifying the order details.',
    ],
  },
  {
    number: 14,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Order Cancellation',
    summary: 'Avoid cancelling accepted orders; repeated cancellations risk suspension.',
    content: [
      'Restaurants must avoid cancelling accepted orders. Unnecessary or repeated cancellations may result in warnings, restrictions, or account suspension.',
    ],
  },
  {
    number: 15,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Refunds and Complaints',
    summary: 'Refunds from restaurant issues may be adjusted against partner settlements.',
    content: [
      'Refunds arising from restaurant-related issues, including missing items, incorrect orders, or poor food quality, may be adjusted against partner settlements following investigation and applicable law.',
    ],
  },
  {
    number: 16,
    category: 'Restaurant & Food Partner Conditions',
    title: 'Menu and Pricing',
    summary: 'Keep menu descriptions, prices, and availability up to date.',
    content: [
      'Restaurants must provide accurate menu descriptions and prices and update Feedo whenever menu items, prices, or availability change.',
    ],
  },
  {
    number: 17,
    category: 'Meat & Non-Vegetarian Product Conditions',
    title: 'Meat Quality and Freshness',
    summary: 'Supply fresh, hygienically handled meat and poultry suitable for consumption.',
    content: [
      'Meat partners must supply fresh, hygienically handled meat and poultry products that are suitable for human consumption.',
    ],
  },
  {
    number: 18,
    category: 'Meat & Non-Vegetarian Product Conditions',
    title: 'Meat Storage and Packaging',
    summary: 'Store meat at proper temperatures and pack in leak-resistant, food-safe packaging.',
    content: [
      'Meat must be stored at appropriate temperatures and packed securely using clean, leak-resistant, food-safe packaging.',
    ],
  },
  {
    number: 19,
    category: 'Meat & Non-Vegetarian Product Conditions',
    title: 'Legal Compliance for Meat',
    summary: 'Legally sourced meat with FSSAI licences; no spoiled, contaminated, or expired meat.',
    content: [
      'Meat partners must sell only legally sourced products and maintain applicable FSSAI licences and other required permissions. Spoiled, contaminated, expired, or unsafe meat products must never be supplied.',
    ],
  },
  {
    number: 20,
    category: 'Grocery Product Conditions',
    title: 'Grocery Quality',
    summary: 'Supply genuine, properly packaged, and non-expired grocery products.',
    content: [
      'Grocery partners must supply genuine, properly packaged, and non-expired products. Counterfeit, damaged, defective, or expired products must not be supplied.',
    ],
  },
  {
    number: 21,
    category: 'Grocery Product Conditions',
    title: 'Product Information',
    summary: 'Packaged goods must carry name, MRP, manufacturing/packing & expiry dates.',
    content: [
      'Packaged products must carry legally required information, including product name, MRP, manufacturing or packing date, expiry or best-before date, and other applicable declarations.',
    ],
  },
  {
    number: 22,
    category: 'Grocery Product Conditions',
    title: 'Product Accuracy',
    summary: 'Match listed brand, description, quantity, specs, and live inventory.',
    content: [
      'Grocery products must match the listed brand, description, quantity, and specifications displayed on Feedo. Inventory and availability must be updated regularly.',
    ],
  },
  {
    number: 23,
    category: 'Fruits & Vegetables Conditions',
    title: 'Freshness and Quality',
    summary: 'Supply fresh, clean produce; no rotten, spoiled, or damaged items.',
    content: [
      'Fruits and vegetables must be fresh, clean, and suitable for consumption. Rotten, spoiled, damaged, or poor-quality produce must not be supplied.',
    ],
  },
  {
    number: 24,
    category: 'Fruits & Vegetables Conditions',
    title: 'Accurate Weight and Quantity',
    summary: 'Weigh produce accurately using legally compliant weighing equipment.',
    content: [
      "Fruits and vegetables must be weighed accurately using suitable and legally compliant weighing equipment. The quantity supplied must match the customer's order.",
    ],
  },
  {
    number: 25,
    category: 'Fruits & Vegetables Conditions',
    title: 'Fruits and Vegetables Packaging',
    summary: 'Pack produce securely to prevent damage, contamination, and spoilage.',
    content: [
      'Products must be packed properly to prevent damage, contamination, and spoilage during delivery.',
    ],
  },
  {
    number: 26,
    category: 'Common Product & Packaging Conditions',
    title: 'Product Weight, Quantity and Substitution',
    summary: 'Correct ordered weight/quantity; obtain customer approval before substitution.',
    content: [
      'Meat, grocery, fruit, and vegetable partners must supply the correct ordered weight and quantity. Unavailable items, substitutions, or price changes must be communicated through Feedo and must not be made without customer approval.',
    ],
  },
  {
    number: 27,
    category: 'Common Product & Packaging Conditions',
    title: 'Packaging and Plastic Restrictions',
    summary: 'Clean food-safe packaging; banned single-use plastic bags/covers prohibited.',
    content: [
      'All partners must use clean, hygienic, food-safe packaging and comply with applicable Indian government regulations. Government-banned single-use plastic carry bags, covers, and packaging materials must not be used.',
    ],
  },
  {
    number: 28,
    category: 'Common Product & Packaging Conditions',
    title: 'Eco-Friendly Packaging',
    summary: 'Encouraged to use paper bags, cardboard boxes, and food-safe eco alternatives.',
    content: [
      'Partners are encouraged to use permitted alternatives such as paper bags, cardboard boxes, and other environmentally friendly, food-safe packaging materials. Paper packaging must also meet applicable food safety requirements.',
    ],
  },
  {
    number: 29,
    category: 'General Platform Rules & Acceptance',
    title: 'Partner Responsibilities, Complaints, Suspension and Acceptance',
    summary: 'Conduct, customer data use, complaint investigations, suspension, and acceptance.',
    content: [
      '• Partners must treat customers and Feedo delivery partners professionally and must not engage in harassment, discrimination, threats, or misconduct.',
      '• Customer names, phone numbers, addresses, and other personal information must only be used for legitimate order-related purposes and must not be shared with unauthorised parties.',
      '• Partners are responsible for the quality, safety, authenticity, weight, and condition of the products they supply.',
      '• Feedo may investigate complaints involving spoiled meat, expired groceries, damaged products, incorrect weights, missing items, or poor-quality food.',
      '• Verified partner-related issues may result in refunds, settlement adjustments, warnings, or account suspension, subject to applicable law.',
      '• Feedo reserves the right to issue warnings, restrict, suspend, or deactivate partner accounts for fraud, repeated cancellations, poor quality, hygiene violations, prohibited packaging, misconduct, or violations of these Terms & Conditions.',
      '• Feedo reserves the right to update these Terms & Conditions. Material changes to commercial terms will be communicated before implementation.',
      '• By registering, selecting "I Agree", or continuing to use Feedo, Partners confirm that they have read, understood, and accepted all these Terms & Conditions, including the 27% total deduction and next-working-day payment settlement policy.',
    ],
  },
];

export const TermsConditionsScreen: React.FC = () => {
  const { setScreen, showToast, addAuditLog, restaurant } = useApp();

  // Exactly ONE checkbox for accepting both documents together
  const [isAgreed, setIsAgreed] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Modal reader state: null | 'TERMS' | 'PRIVACY'
  const [activeModal, setActiveModal] = useState<'TERMS' | 'PRIVACY' | null>(null);
  const [expandedSection, setExpandedSection] = useState<number | null>(1);
  const [searchQuery, setSearchQuery] = useState('');

  const toggleSection = (num: number) => {
    setExpandedSection((prev) => (prev === num ? null : num));
  };

  const expandAll = () => setExpandedSection(-1);
  const collapseAll = () => setExpandedSection(null);

  // Handle single Continue action
  const handleContinue = async () => {
    if (!isAgreed) {
      showToast('Please select the checkbox to agree to the Terms & Conditions and Privacy Policy.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      // Save acceptance of BOTH documents together in Supabase & local storage
      await legalService.recordAcceptance(undefined, restaurant?.id);

      addAuditLog({
        action: 'LEGAL_POLICIES_ACCEPTED',
        category: 'AUTH',
        actor: restaurant?.ownerName || 'Partner Applicant',
        actorRole: 'OWNER',
        details: `Accepted Terms & Conditions (${LEGAL_VERSIONS.terms}) and Privacy Policy (${LEGAL_VERSIONS.privacy}) with digital signature timestamp.`,
        status: 'SUCCESS',
      });

      showToast('Terms & Conditions and Privacy Policy accepted successfully.', 'success');

      // Proceed directly to existing next step: Permission Requests
      setScreen('permissions');
    } catch (err: any) {
      showToast('Failed to save legal acceptance: ' + (err?.message || 'Please try again'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 flex flex-col justify-center items-center select-none font-sans">
      <div className="max-w-4xl w-full bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-10 space-y-8 animate-in fade-in">
        {/* Header Section */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-3xl bg-slate-900 border border-slate-800 flex items-center justify-center p-3 shadow-lg mx-auto">
            <img
              src="/feedo-logo.png"
              alt="FEEDO"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-xs font-bold mb-1.5">
              <Scale className="w-3.5 h-3.5 text-amber-600" />
              <span>Partner Portal &bull; Legal Compliance</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight font-heading">
              Terms &amp; Conditions and Privacy Policy
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-xl mx-auto mt-1">
              Please review our statutory merchant agreement and data protection policies. Both documents must be accepted together before proceeding to permission requests.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-orange-50 text-feedo-700 border border-orange-200 rounded-full font-bold text-[11px]">
              <FileText className="w-3 h-3 text-feedo-600" />
              Terms &amp; Conditions {LEGAL_VERSIONS.terms}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full font-bold text-[11px]">
              <ShieldCheck className="w-3 h-3 text-emerald-600" />
              Privacy Policy {LEGAL_VERSIONS.privacy}
            </span>
            <span className="text-slate-400 text-[11px]">
              &bull; Effective: {LEGAL_VERSIONS.effectiveDate}
            </span>
          </div>
        </div>

        {/* =========================================================
            TWO CARDS SIDE BY SIDE (Terms & Conditions & Privacy Policy)
        ========================================================= */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1: Terms & Conditions */}
          <div className="bg-white hover:bg-orange-50/20 border-2 border-slate-200 hover:border-feedo-400 rounded-3xl p-6 transition-all shadow-xs flex flex-col justify-between group space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center text-feedo-600 group-hover:scale-105 transition-transform">
                  <FileText className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  29 Clauses
                </span>
              </div>

              <div>
                <h2 className="text-lg font-bold font-heading text-slate-900 group-hover:text-feedo-700 transition-colors">
                  Terms &amp; Conditions
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Restaurant &amp; Store Partner agreement covering:
                </p>
              </div>

              <ul className="text-xs text-slate-600 space-y-1.5 font-sans">
                <li className="flex items-start gap-2">
                  <span className="text-feedo-600 font-bold">•</span>
                  <span><strong>Platform Commission:</strong> 25% Feedo commission on eligible orders</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-feedo-600 font-bold">•</span>
                  <span><strong>Total Deductions:</strong> 27% (25% + 2% Razorpay); Partner gets 73%</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-feedo-600 font-bold">•</span>
                  <span><strong>Next-Day Settlement:</strong> Processed next banking working day morning</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-feedo-600 font-bold">•</span>
                  <span><strong>Sundays &amp; Holidays:</strong> Carried forward to next banking working day</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-feedo-600 font-bold">•</span>
                  <span><strong>Quality &amp; Packaging:</strong> FSSAI, meat/grocery/produce &amp; plastic rules</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              id="read-terms-btn"
              onClick={() => {
                setActiveModal('TERMS');
                setExpandedSection(1);
                setSearchQuery('');
              }}
              className="w-full py-2.5 px-4 rounded-xl border border-feedo-200 bg-orange-50/80 hover:bg-orange-100/80 text-feedo-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-feedo-600" />
              <span>Read Full Terms &amp; Conditions (29 Clauses)</span>
              <ArrowRight className="w-3.5 h-3.5 text-feedo-600" />
            </button>
          </div>

          {/* Card 2: Privacy Policy */}
          <div className="bg-white hover:bg-emerald-50/20 border-2 border-slate-200 hover:border-emerald-400 rounded-3xl p-6 transition-all shadow-xs flex flex-col justify-between group space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 group-hover:scale-105 transition-transform">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  22 Mandatory Sections
                </span>
              </div>

              <div>
                <h2 className="text-lg font-bold font-heading text-slate-900 group-hover:text-emerald-700 transition-colors">
                  Privacy Policy
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Statutory data protection standards under Indian IT &amp; DPDP Acts:
                </p>
              </div>

              <ul className="text-xs text-slate-600 space-y-1.5 font-sans">
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold">•</span>
                  <span><strong>DPDP Act 2023:</strong> Full compliance with digital privacy regulations</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold">•</span>
                  <span><strong>Customer Phone Masking:</strong> Proxy routing protects phone numbers</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold">•</span>
                  <span><strong>Financial Encryption:</strong> TLS 1.3 in transit &amp; AES-256 bank encryption</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold">•</span>
                  <span><strong>Aadhaar 8-Digit Masking:</strong> Strict voluntary redaction protocols</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold">•</span>
                  <span><strong>Camera Permissions:</strong> Exclusively for live FSSAI certificate capture</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              id="read-privacy-btn"
              onClick={() => {
                setActiveModal('PRIVACY');
                setExpandedSection(1);
                setSearchQuery('');
              }}
              className="w-full py-2.5 px-4 rounded-xl border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
              <span>Read Full Privacy Policy (22 Sections)</span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-600" />
            </button>
          </div>
        </div>

        {/* =========================================================
            ONLY ONE CHECKBOX BELOW BOTH CARDS
        ========================================================= */}
        <div
          className={`p-4 sm:p-5 rounded-2xl border-2 transition-all ${
            isAgreed
              ? 'border-feedo-500 bg-feedo-50/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <label className="flex items-start gap-3.5 cursor-pointer select-none">
            <input
              type="checkbox"
              id="single-acceptance-checkbox"
              checked={isAgreed}
              onChange={(e) => setIsAgreed(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded-md border-slate-300 text-feedo-600 focus:ring-feedo-500 cursor-pointer accent-feedo-600 shrink-0"
            />
            <div className="text-xs sm:text-sm text-slate-800 leading-snug">
              <span className="font-bold text-slate-900 block text-sm sm:text-base">
                I have read and agree to the Terms &amp; Conditions and Privacy Policy.
              </span>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-1 font-sans">
                By selecting this box and continuing, you legally assent to both FEEDO's 29-clause Restaurant &amp; Store Partner Terms &amp; Conditions and 22-section Partner Privacy Policy under Indian IT and DPDP Acts.
              </p>
            </div>
          </label>
        </div>

        {/* =========================================================
            ONLY ONE CONTINUE BUTTON
        ========================================================= */}
        <div className="space-y-4">
          <button
            type="button"
            id="terms-continue-btn"
            disabled={!isAgreed || isSubmitting}
            onClick={handleContinue}
            className={`w-full py-4 px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              isAgreed && !isSubmitting
                ? 'bg-gradient-to-r from-feedo-500 to-feedo-600 hover:from-feedo-600 hover:to-feedo-700 text-white shadow-lg shadow-feedo-500/25 active:scale-98'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-75'
            }`}
          >
            <span>{isSubmitting ? 'Saving Legal Agreement...' : 'Continue'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-500 flex items-center justify-center gap-2 text-center">
            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Digital assent is timestamped and recorded under Indian IT &amp; DPDP Statutes.</span>
          </div>
        </div>
      </div>

      {/* Footer Branding */}
      <div className="max-w-4xl mx-auto w-full text-center text-xs text-slate-400 py-3">
        FEEDO Technologies Private Limited &bull; Legal Compliance Division &bull; Support: partner@feedodelivery.com
      </div>

      {/* =========================================================
          DOCUMENT READER MODAL (Terms or Privacy)
      ========================================================= */}
      {activeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    activeModal === 'TERMS'
                      ? 'bg-orange-50 text-feedo-600 border border-orange-200'
                      : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                  }`}
                >
                  {activeModal === 'TERMS' ? (
                    <FileText className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold font-heading text-slate-900">
                    {activeModal === 'TERMS'
                      ? 'Restaurant & Store Partner Terms & Conditions (29 Clauses)'
                      : 'Partner Privacy Policy (22 Sections)'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Version {activeModal === 'TERMS' ? LEGAL_VERSIONS.terms : LEGAL_VERSIONS.privacy} &bull; Effective {LEGAL_VERSIONS.effectiveDate}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close document reader"
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Controls (Search & Expand/Collapse) */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search legal clauses..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:border-feedo-500 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={expandAll}
                  className="font-bold text-feedo-600 hover:text-feedo-700 px-2 py-1 rounded hover:bg-white transition-colors cursor-pointer"
                >
                  Expand All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="font-bold text-slate-500 hover:text-slate-700 px-2 py-1 rounded hover:bg-white transition-colors cursor-pointer"
                >
                  Collapse
                </button>
              </div>
            </div>

            {/* Modal Scrollable Document Body */}
            <div className="p-5 overflow-y-auto space-y-3 flex-1 font-sans">
              {activeModal === 'TERMS' && (
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                      {PARTNER_TERMS_HEADER.title}
                    </h4>
                    <span className="text-[11px] font-bold text-amber-800">
                      {PARTNER_TERMS_HEADER.lastUpdated}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {PARTNER_TERMS_HEADER.intro}
                  </p>
                </div>
              )}

              {(activeModal === 'TERMS' ? TERMS_SECTIONS : PRIVACY_SECTIONS)
                .filter(
                  (sec) =>
                    !searchQuery ||
                    sec.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    sec.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    sec.content.some((p) => p.toLowerCase().includes(searchQuery.toLowerCase()))
                )
                .map((sec) => {
                  const isExpanded = expandedSection === -1 || expandedSection === sec.number;

                  return (
                    <div
                      key={sec.number}
                      className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs hover:border-slate-300 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSection(sec.number)}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg text-white flex items-center justify-center text-xs font-black shrink-0 mt-0.5 ${
                              activeModal === 'TERMS' ? 'bg-slate-900' : 'bg-emerald-700'
                            }`}
                          >
                            {sec.number}
                          </span>
                          <div className="min-w-0">
                            {'category' in sec && sec.category && (
                              <div className="text-[10px] font-bold uppercase tracking-wider text-feedo-600 mb-0.5">
                                {sec.category}
                              </div>
                            )}
                            <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                              {sec.title}
                            </h4>
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {sec.summary}
                            </p>
                          </div>
                        </div>
                        <div className="text-slate-400 shrink-0">
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="p-4 pt-1 pb-4 bg-slate-50/70 border-t border-slate-100 text-xs text-slate-700 space-y-2.5">
                          {sec.content.map((paragraph, pIdx) => (
                            <p key={pIdx} className="leading-relaxed whitespace-pre-line">
                              {paragraph}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

              {activeModal === 'TERMS' && (
                <div className="p-4 rounded-2xl bg-slate-900 text-white text-center space-y-1 mt-2">
                  <div className="text-sm font-black tracking-wider text-[#FACC15]">
                    {PARTNER_TERMS_HEADER.closingBrand}
                  </div>
                  <div className="text-xs italic text-slate-200">
                    {PARTNER_TERMS_HEADER.closingTagline}
                  </div>
                  <div className="text-xs font-bold text-white pt-0.5">
                    {PARTNER_TERMS_HEADER.closingThanks}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-between bg-slate-50 rounded-b-3xl shrink-0">
              <span className="text-[11px] text-slate-500">
                Verified under Indian IT &amp; FSSAI Regulations.
              </span>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-5 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Done Reading
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TermsConditionsScreen;
