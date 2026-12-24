import { Link } from 'react-router-dom';
import { ArrowRight, Bike, Download, Share, Smartphone, Store, UserRound } from 'lucide-react';
import type { AppRole } from '../../shared/types';
import { APPS } from '../lib/pwa';
import { Logo } from '../components/Logo';

const ORDER: AppRole[] = ['customer', 'shop', 'rider'];
const ICONS = { customer: UserRound, shop: Store, rider: Bike };

export function AppsPage() {
  return (
    <div className="min-h-dvh bg-page">
      <header className="glass sticky top-0 z-20 border-b border-line">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link to="/apps" aria-label="BottleRoute apps"><Logo compact /></Link>
          <Link to="/customer" className="btn-secondary !min-h-10 px-3 text-xs">Log in <ArrowRight size={14} /></Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-7 sm:py-10">
        <div className="text-center">
          <span className="badge bg-brand-soft text-brand"><Download size={13} /> Separate apps for each role</span>
          <h1 className="mt-3 font-display text-[32px] font-extrabold leading-tight sm:text-[42px]">Get the BottleRoute apps</h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-[15px]">
            Like Rapido, each role has its own app, icon and entry link. Customer app for ordering, Shop Partner app for wine shops, and Driver app for delivery partners. No Play Store or App Store needed.
          </p>
        </div>

        <div className="mt-7 grid gap-4 lg:grid-cols-3">
          {ORDER.map((role) => {
            const meta = APPS[role];
            const Icon = ICONS[role];
            return (
              <div key={role} className="card flex flex-col p-5">
                <div className="flex items-center gap-3">
                  <img src={meta.icon} alt={`${meta.shortName} app icon`} className="h-16 w-16 rounded-2xl object-cover shadow-sm" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">{role === 'rider' ? 'Driver app' : role === 'shop' ? 'Wine shop app' : 'Customer app'}</p>
                    <h2 className="font-display text-lg font-extrabold leading-tight">{meta.shortName}</h2>
                  </div>
                </div>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{meta.tagline}</p>
                <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-ink/75">
                  {role === 'customer' && (
                    <>
                      <li>• Google login + mandatory mobile number</li>
                      <li>• 21+ and rules acceptance</li>
                      <li>• Live rider tracking and delivery code</li>
                    </>
                  )}
                  {role === 'shop' && (
                    <>
                      <li>• Google login + mandatory mobile number</li>
                      <li>• Shop address, live location, licence number and photos</li>
                      <li>• Stock, orders and earnings</li>
                    </>
                  )}
                  {role === 'rider' && (
                    <>
                      <li>• Rapido-style driver sign-up</li>
                      <li>• Vehicle, driving licence and photo</li>
                      <li>• Go online, claim jobs, track earnings</li>
                    </>
                  )}
                </ul>
                <Link to={meta.entry} className="btn-primary mt-4 w-full !min-h-[48px] text-sm">
                  <Icon size={17} /> Open {role === 'rider' ? 'Driver' : role === 'shop' ? 'Shop' : 'Customer'} app <ArrowRight size={15} />
                </Link>
              </div>
            );
          })}
        </div>

        <div className="card mt-6 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-extrabold"><Smartphone size={20} className="text-brand" /> How to install each app on your phone</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-brand-soft p-4">
              <p className="font-extrabold text-brand-dark">Android (Chrome)</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink/80">
                <li>Open the app you need from the cards above.</li>
                <li>Tap the <strong>three-dot menu</strong> at the top right.</li>
                <li>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
                <li>Confirm. Its own icon and name appear on your phone.</li>
              </ol>
            </div>
            <div className="rounded-2xl bg-page p-4">
              <p className="font-extrabold">iPhone (Safari)</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink/80">
                <li>Open the app you need from the cards above.</li>
                <li>Tap the <strong>Share</strong> button at the bottom.</li>
                <li>Scroll and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong>. Open it from the new icon.</li>
              </ol>
            </div>
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
            <Share size={14} className="mt-0.5 shrink-0 text-brand" />
            These are installable web apps (PWAs). They open full screen with their own icon. The three apps share one account system, so a customer, shop or driver uses only their own app link.
          </p>
        </div>

        <p className="mt-6 text-center text-[11px] leading-relaxed text-muted">21+ only · valid ID at the door · never drink and drive · demo project</p>
      </main>
    </div>
  );
}
