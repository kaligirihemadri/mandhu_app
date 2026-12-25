import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Download, Share, Smartphone, X } from 'lucide-react';
import type { AppRole } from '../../shared/types';
import { useAuth } from '../lib/auth';
import { APPS, canPromptInstall, isIos, isStandalone, onInstallChange, promptInstall, roleForPath } from '../lib/pwa';
import { Modal } from './Modal';
import { useToast } from '../lib/toast';

export function InstallBanner({ onLogin = false, appRole }: { onLogin?: boolean; appRole?: AppRole }) {
  const location = useLocation();
  const { user } = useAuth();
  const role = appRole ?? roleForPath(location.pathname, user?.role);
  const meta = APPS[role];
  const [installable, setInstallable] = useState(canPromptInstall());
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem('br_install_hidden') === '1'; } catch { return false; }
  });
  const [helpOpen, setHelpOpen] = useState(false);
  const { show } = useToast();

  useEffect(() => onInstallChange(() => setInstallable(canPromptInstall())), []);

  if (isStandalone() || hidden) return null;
  const ios = isIos();

  const install = async () => {
    if (canPromptInstall()) {
      const accepted = await promptInstall();
      if (accepted) show(`${meta.shortName} added to your home screen.`, 'success');
      else setHelpOpen(true);
    } else {
      setHelpOpen(true);
    }
  };

  return (
    <>
      <div className={`flex w-full max-w-[380px] items-center gap-3 rounded-2xl border border-brand/15 bg-white px-3.5 py-3 shadow-[var(--shadow-soft)] ${onLogin ? '' : 'lg:hidden'}`}>
        <img src={meta.icon} alt="" className="h-11 w-11 shrink-0 rounded-2xl object-cover" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold leading-tight">Install {meta.shortName}</p>
          <p className="mt-0.5 text-[11px] leading-snug text-muted">Add it to your home screen for quick access.</p>
          <Link to="/apps" className="mt-0.5 inline-block text-[11px] font-extrabold text-brand underline underline-offset-2">Get all three apps</Link>
        </div>
        <button type="button" onClick={install} className="btn-primary !min-h-10 shrink-0 px-3 text-xs">
          {installable ? <Download size={14} /> : <Share size={14} />} Install
        </button>
        <button type="button" onClick={() => { setHidden(true); try { sessionStorage.setItem('br_install_hidden', '1'); } catch { /* ignore */ } }} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-page" aria-label="Dismiss install banner">
          <X size={15} />
        </button>
      </div>

      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title={`Install ${meta.shortName}`} subtitle="No Play Store or App Store needed.">
        <div className="space-y-4 text-sm leading-relaxed">
          <div className="flex items-center gap-3 rounded-2xl bg-brand-soft p-3.5">
            <img src={meta.icon} alt="" className="h-12 w-12 rounded-2xl object-cover" />
            <div>
              <p className="font-extrabold">{meta.shortName}</p>
              <p className="text-xs text-muted">{meta.tagline}</p>
            </div>
          </div>
          <div className="rounded-2xl bg-brand-soft p-4">
            <p className="font-extrabold text-brand-dark">On Android (Chrome)</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-ink/80">
              <li>Tap the <strong>three-dot menu</strong> at the top right.</li>
              <li>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
              <li>Confirm. The {meta.shortName} icon appears on your home screen.</li>
            </ol>
          </div>
          <div className="rounded-2xl bg-page p-4">
            <p className="font-extrabold">On iPhone (Safari)</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-ink/80">
              <li>Tap the <strong>Share</strong> button at the bottom.</li>
              <li>Scroll and tap <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong>. Open it from the new icon for full-screen mode.</li>
            </ol>
          </div>
          <div className="rounded-2xl border border-line p-4">
            <p className="flex items-center gap-2 font-extrabold"><Smartphone size={16} className="text-brand" /> Three separate apps</p>
            <p className="mt-1.5 text-xs leading-relaxed text-ink/75">
              Customer, wine shop and driver each have their own installable app, icon and entry link. Open the app you need from the <strong>Get apps</strong> page and install it. On a laptop or desktop, the site opens in the full desktop layout with a sidebar.
            </p>
          </div>
          {ios && <p className="text-xs font-semibold text-brand">You are on an iPhone. Use Safari for the best experience.</p>}
        </div>
      </Modal>
    </>
  );
}
