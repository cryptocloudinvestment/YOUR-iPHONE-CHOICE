import React, { useState } from 'react';
import { ArrowUpRight, CheckCircle2, ChevronDown, Mail, Phone } from 'lucide-react';
import {
  OFFICIAL_CONTACT_EMAIL,
  OFFICIAL_CONTACT_PHONE,
  OFFICIAL_WHATSAPP_MESSAGE,
  type SiteSettings,
} from '../../shared/types';
import { detectClientDeviceInfo, syncInquiryToFirestore } from '../firebase';

interface ContactViewProps {
  settings: SiteSettings;
  visitorCountry?: string;
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .08 5.38.08 11.98c0 2.11.55 4.18 1.6 6L0 24l6.2-1.63a11.9 11.9 0 0 0 5.86 1.5h.01c6.6 0 11.98-5.38 11.98-11.98 0-3.2-1.25-6.21-3.53-8.41ZM12.07 21.85h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.68.97.98-3.59-.24-.37a9.84 9.84 0 0 1-1.51-5.29c0-5.44 4.42-9.86 9.86-9.86 2.63 0 5.1 1.03 6.96 2.89a9.78 9.78 0 0 1 2.89 6.97c0 5.44-4.43 9.87-9.86 9.87Zm5.41-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
  </svg>
);

const FAQ_ITEMS = [
  {
    q: 'Do I need to create an account to place an iPhone order?',
    a: 'No. YOUR iPHONE CHOICE supports fast guest checkout. Simply choose your iPhone, enter your delivery details, and receive a unique order number to track your status anytime.',
  },
  {
    q: 'How are prices displayed in NGN, USD, and IDR?',
    a: 'You can switch between Nigerian Naira (NGN), US Dollars (USD), and Indonesian Rupiah (IDR) at any time from the top bar. Selling prices are set by the store administrator and converted using live or administrator-configured exchange rates.',
  },
  {
    q: 'How do payments work right now?',
    a: 'Online payment gateways are not activated yet. Once you submit your order, the administrator reviews stock and regional delivery arrangements and provides payment instructions once the payment system is configured.',
  },
  {
    q: 'Is international shipping available to my country?',
    a: 'You can submit orders from Nigeria, the United States, Indonesia, and supported countries worldwide. Worldwide delivery timelines and regional shipping fees are confirmed once the necessary shipping arrangements have been configured by the administrator.',
  },
  {
    q: 'How can I enquire about an existing order?',
    a: 'Use the Track Order page with your Order Number and checkout email/phone, or submit an enquiry below including your Order Number in the dedicated field.',
  },
];

function extractPhoneDigits(rawPhone: string): string {
  return rawPhone.replace(/[^\d]/g, '');
}

function buildTelHref(rawPhone: string): string {
  const digits = extractPhoneDigits(rawPhone);
  if (!digits) return '';
  return `tel:+${digits}`;
}

function buildWhatsAppHref(rawPhone: string): string {
  const digits = extractPhoneDigits(rawPhone);
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(OFFICIAL_WHATSAPP_MESSAGE)}`;
}

export const ContactView: React.FC<ContactViewProps> = ({ settings, visitorCountry }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const officialEmail = settings.supportEmail?.trim() || OFFICIAL_CONTACT_EMAIL;
  const officialPhone = settings.supportPhone?.trim() || OFFICIAL_CONTACT_PHONE;
  const telHref = buildTelHref(officialPhone);
  const whatsappHref = buildWhatsAppHref(officialPhone);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const clientDevice = detectClientDeviceInfo();
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone,
          subject,
          orderNumber,
          message,
          devicePlatform: clientDevice.devicePlatform,
          country: visitorCountry || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to send your message.');
        return;
      }
      if (data.id) {
        await syncInquiryToFirestore({
          id: String(data.id),
          name,
          email,
          phone,
          subject,
          orderNumber: orderNumber.toUpperCase(),
          message,
          devicePlatform: data.devicePlatform || clientDevice.devicePlatform,
          country: visitorCountry || '',
        }).catch(() => {});
      }
      setSent(true);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setOrderNumber('');
      setMessage('');
    } catch {
      setError('Network error while sending message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white dark:bg-zinc-950 py-12 sm:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-14">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Customer Support &amp; Enquiries
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Contact YOUR iPHONE CHOICE
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Reach our team directly via email, phone call, or WhatsApp for device availability, regional delivery details, or existing order enquiries.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Contact Channels + Order Enquiry Instructions */}
          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-5">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">Direct Contact Channels</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Choose any of our three verified support options below.
                </p>
              </div>

              {/* Displayed Official Contact Details */}
              <div className="p-4 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Official Email</span>
                  <span className="font-semibold text-zinc-950 dark:text-zinc-50 truncate">{officialEmail}</span>
                </div>
                <div className="h-px bg-zinc-100 dark:bg-zinc-800" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Official Phone</span>
                  <span className="font-semibold font-mono text-zinc-950 dark:text-zinc-50">{officialPhone}</span>
                </div>
              </div>

              {/* Three Contact Action Buttons */}
              <div className="space-y-3">
                {/* 1. Email Us */}
                <a
                  href={`mailto:${officialEmail}`}
                  aria-label={`Email Us at ${officialEmail}`}
                  className="group flex items-center justify-between gap-3 w-full px-4 py-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 hover:border-zinc-950 dark:hover:border-zinc-300 hover:shadow-sm transition-all duration-200 active:scale-[0.99] min-h-[52px]"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                      <Mail className="w-4 h-4" />
                    </span>
                    <span className="text-left min-w-0">
                      <span className="block text-sm font-semibold leading-tight">Email Us</span>
                      <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {officialEmail}
                      </span>
                    </span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-50 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>

                {/* 2. Call Us & 3. Chat with Us on WhatsApp */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
                  <a
                    href={telHref}
                    aria-label={`Call Us at ${officialPhone}`}
                    className="group flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-xl bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-sm font-semibold hover:shadow-sm transition-all duration-200 active:scale-[0.98] min-h-[52px]"
                  >
                    <Phone className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                    <span>Call Us</span>
                  </a>

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Chat with Us on WhatsApp at ${officialPhone}`}
                    className="group flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 hover:shadow-sm transition-all duration-200 active:scale-[0.98] min-h-[52px] text-center leading-tight"
                  >
                    <WhatsAppIcon className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                    <span>Chat with Us on WhatsApp</span>
                  </a>
                </div>
              </div>

              {settings.businessAddress && (
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200 block mb-0.5">
                    Business Location
                  </span>
                  {settings.businessAddress}
                </div>
              )}
            </div>

            <div className="p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
              <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">Order Enquiry Instructions</h2>
              <ol className="text-sm text-zinc-600 dark:text-zinc-400 space-y-1.5 list-decimal list-inside">
                <li>Locate your unique Order Number (e.g. YIC-261217-XXXXXX).</li>
                <li>Check real-time status anytime on the Track Order page.</li>
                <li>
                  For delivery updates or changes, include your Order Number in the contact form alongside your checkout email.
                </li>
              </ol>
            </div>
          </div>

          {/* Contact Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 p-6 sm:p-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4"
          >
            <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">Send a Message</h2>

            {sent && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center gap-2.5 text-sm text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Your enquiry has been saved for administrator review.</span>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 text-sm text-red-800 dark:text-red-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Order Number (Optional)
                </label>
                <input
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="YIC-..."
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Message *</label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-sm font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Submit Enquiry'}
            </button>
          </form>
        </div>

        {/* FAQ */}
        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-10 space-y-5">
          <h2 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">Frequently Asked Questions</h2>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => (
              <div key={item.q} className="bg-white dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 cursor-pointer"
                >
                  <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 dark:text-zinc-400 transition-transform shrink-0 ${
                      openFaq === idx ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openFaq === idx && (
                  <div className="px-6 pb-4 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{item.a}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

interface LegalPageViewProps {
  page: 'privacy' | 'terms' | 'shipping';
  settings: SiteSettings;
  onBack: () => void;
}

export const LegalPageView: React.FC<LegalPageViewProps> = ({ page, settings, onBack }) => {
  return (
    <section className="bg-white dark:bg-zinc-950 py-12 sm:py-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 cursor-pointer"
        >
          ← Back to Storefront
        </button>

        {page === 'privacy' && (
          <article className="space-y-4">
            <h1 className="text-3xl font-bold text-zinc-950 dark:text-zinc-50">Privacy Policy</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              YOUR iPHONE CHOICE operates exclusively with guest ordering. We collect only the contact and delivery details you submit at checkout (name, email address, phone number, country, state/region, and delivery address) to process and track your order.
            </p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Customer order records are protected on our server and are never listed publicly. Individual order details can only be retrieved through verified order tracking using both your unique order number and matching checkout email or phone number.
            </p>
          </article>
        )}

        {page === 'terms' && (
          <article className="space-y-4">
            <h1 className="text-3xl font-bold text-zinc-950 dark:text-zinc-50">Terms &amp; Conditions</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              All orders submitted on YOUR iPHONE CHOICE are reviewed and approved by the store administrator prior to fulfillment. Stock availability and selling prices are verified server-side at checkout.
            </p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {settings.paymentNotice}
            </p>
          </article>
        )}

        {page === 'shipping' && (
          <article className="space-y-4">
            <h1 className="text-3xl font-bold text-zinc-950 dark:text-zinc-50">Shipping Information</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {settings.shippingConfigured
                ? 'Regional delivery logistics are configured for supported destinations. Courier fees and estimated delivery dates are confirmed with your order approval.'
                : settings.shippingNotice}
            </p>
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-700 dark:text-zinc-300">
              <strong className="block mb-1 text-zinc-950 dark:text-zinc-50">Selectable Checkout Regions</strong>
              <p>{settings.enabledCountries.join(' · ')}</p>
            </div>
          </article>
        )}
      </div>
    </section>
  );
};
