import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Button, Modal } from '../ui/Primitives';

export function PWAInstallButton({
  className = '',
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await promptInstall();
      if (outcome !== 'accepted' && isIOS) {
        setGuideOpen(true);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => void handleClick()}
        className={`whitespace-nowrap shrink-0 ${className}`}
        aria-label="Install DriveMithra mobile app"
      >
        <Download className="w-3.5 h-3.5 text-[#12A89D]" />
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </Button>

      <Modal
        open={guideOpen}
        title="Install DriveMithra on Your Phone"
        onClose={() => setGuideOpen(false)}
      >
        <div className="space-y-4 text-sm text-slate-700">
          <div className="p-3.5 rounded-xl bg-[#14243A] text-white flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="DriveMithra app icon"
              className="w-11 h-11 rounded-xl shrink-0 border border-white/20"
            />
            <div>
              <p className="font-semibold text-sm">DriveMithra — Your Car. Your Driver. Your Mithra.</p>
              <p className="text-xs text-slate-300">
                Fast home-screen launch, offline trip cache & live GPS dispatch.
              </p>
            </div>
          </div>

          {isIOS ? (
            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="font-semibold text-[#14243A] text-xs uppercase tracking-wider">
                iPhone & iPad (Safari)
              </p>
              <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside">
                <li className="flex items-start gap-2">
                  <Share className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                  <span>
                    Tap the <strong>Share</strong> button in the Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <PlusSquare className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                    <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="font-semibold text-[#14243A] text-xs uppercase tracking-wider">
                Android Chrome & Desktop
              </p>
              <ol className="space-y-1.5 text-xs text-slate-700 list-decimal list-inside">
                <li>Open your browser menu (three dots in Chrome or Edge).</li>
                <li>
                  Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </li>
                <li>Confirm to launch DriveMithra in standalone full-screen mode.</li>
              </ol>
            </div>
          )}

          <div className="flex items-start gap-2.5 text-xs text-slate-600">
            <Smartphone className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
            <p>
              For drivers: keeping the installed app open on screen during an active trip automatically enables screen wake-lock for uninterrupted GPS updates.
            </p>
          </div>

          <div className="flex justify-end pt-1">
            <Button size="sm" onClick={() => setGuideOpen(false)}>
              Got It
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950 shadow-md"
    >
      <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
      <span>Offline Mode — Cached trips & portal screens remain available</span>
    </div>
  );
}
