import { useEffect } from 'react';
import { ScrollText, X } from 'lucide-react';
import { TERMS_VERSION } from '../../shared/types';

export const USER_AGREEMENT: { title: string; body: string }[] = [
  {
    title: '1. Age and ID',
    body: 'You must be 21 years or older to use Rapid Mandhu. You must show a valid government photo ID at the door for every delivery. We do not sell alcohol to minors, to intoxicated persons, or for resale.',
  },
  {
    title: '2. Account and Google login',
    body: 'You sign in with your Google account. Give correct name, mobile number and details. One account is allowed per person and per role (customer, wine shop or delivery partner). Your mobile number is used for order updates and account recovery. Keep it up to date. Do not share your account or the 4-digit delivery code.',
  },
  {
    title: '3. Orders and payment',
    body: 'The price, delivery fee and platform fee are shown before you place the order. Pay the full amount at the door by cash or UPI after the ID check. Stock and prices may change. A shop may reject an order if stock is not available.',
  },
  {
    title: '4. Delivery rules',
    body: 'Deliveries go to the address you enter in the app. The rider checks your ID first, then collects payment, then asks for the delivery code. The rider can refuse delivery if the ID is missing, the person is under 21 or intoxicated, or the address is not serviceable. Government dry days and legal sale hours apply.',
  },
  {
    title: '5. Cancellation and failed delivery',
    body: 'You can cancel an order before the shop accepts it. If delivery fails, the bottles go back to the shop. Amounts are not collected for failed deliveries. Do not order alcohol for resale.',
  },
  {
    title: '6. Privacy and location',
    body: 'We store your name and email from Google, mobile number, date of birth (customers), saved addresses, order history and live location while an order is active. We use this data only to run the service: delivery updates, rider tracking, support and safety. Shop and rider licence photos are used to verify the partner. We do not sell your data. You can ask to delete your account through support.',
  },
  {
    title: '7. Wine shops and delivery partners',
    body: 'Shops and riders must give true licence, vehicle and identity details. New accounts wait for admin approval. Keep your excise licence, driving licence and vehicle documents valid. Follow all state excise and traffic rules.',
  },
  {
    title: '8. Safety and misuse',
    body: 'Never drink and drive. Alcohol is injurious to health. Do not place fake orders, abuse riders or shops, or use the app for any illegal activity. We can block or remove any account that breaks these rules.',
  },
  {
    title: '9. Changes to this agreement',
    body: 'We may update these terms. When you accept, we save the time of your acceptance on your account. Continued use after an update means you accept the new terms.',
  },
];

export function UserAgreementModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-ink/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Rapid Mandhu user agreement"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"><ScrollText size={20} /></span>
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">User Agreement</h2>
              <p className="text-[11px] text-muted">Rapid Mandhu · Terms, rules and privacy · {TERMS_VERSION}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-page"
            aria-label="Close user agreement"
          >
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <div className="space-y-3.5 text-[13px] leading-relaxed text-ink/80">
            {USER_AGREEMENT.map((section) => (
              <div key={section.title}>
                <p className="font-extrabold text-ink">{section.title}</p>
                <p className="mt-0.5">{section.body}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 rounded-2xl bg-page/70 px-4 py-3 text-[11px] leading-relaxed text-muted">
            21+ only. Show ID at the door. Never drink and drive. Alcohol is injurious to health.
          </p>
        </div>
        <div className="border-t border-line px-5 py-3">
          <button type="button" onClick={onClose} className="btn-primary w-full !min-h-[48px]">Close</button>
        </div>
      </div>
    </div>
  );
}
