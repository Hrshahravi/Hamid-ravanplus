import React, { useEffect, useState } from 'react';
import { Download, HeartHandshake, Phone, ShieldAlert, Sparkles } from 'lucide-react';
import { GlassButton, GlassCard, GlassModal } from './LiquidGlass';

export { GlassCard };

export const SafeMediaImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({ src, alt, className = 'w-full h-48 object-cover', fallbackLabel = 'Sanctuary Visual' }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-gradient-to-br from-slate-800/80 via-slate-900 to-[#0e2238] text-slate-300`}
        role="img"
        aria-label={alt}
      >
        <Sparkles className="w-6 h-6 text-[#7cc6ee] mb-2" aria-hidden="true" />
        <span className="text-xs font-medium tracking-tight">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallControl: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    setIsIOS(/iphone|ipad|ipod/i.test(window.navigator.userAgent));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled) return null;

  if (deferredPrompt) {
    return (
      <GlassButton
        size="sm"
        variant="secondary"
        onClick={async () => {
          await deferredPrompt.prompt();
          const choice = await deferredPrompt.userChoice;
          if (choice.outcome === 'accepted') setIsInstalled(true);
          setDeferredPrompt(null);
        }}
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        Install App
      </GlassButton>
    );
  }

  if (isIOS) {
    return (
      <>
        <GlassButton size="sm" variant="secondary" onClick={() => setShowIOSGuide(true)}>
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Install on iOS
        </GlassButton>
        <GlassModal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install MINDVERSE on iOS"
          maxWidthClass="max-w-sm"
        >
          <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
            1. Tap the <strong>Share</strong> icon in Safari.
            <br />
            2. Select <strong>Add to Home Screen</strong> for standalone sanctuary access.
          </p>
        </GlassModal>
      </>
    );
  }

  return null;
};

export const CrisisSanctuaryModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onStartBreathing: () => void;
}> = ({ open, onClose, onStartBreathing }) => {
  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title="You Do Not Have to Carry This Alone"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        <div className="flex items-center gap-2 text-xs font-medium text-rose-500 dark:text-rose-300">
          <ShieldAlert className="w-4 h-4" aria-hidden="true" />
          <span>Immediate Human Support</span>
        </div>

        <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
          If you or someone near you is in immediate danger, feeling overwhelmed, or having thoughts of self-harm, please connect with a trained human counselor right now. Free, confidential support is available 24/7.
        </p>

        <div className="grid sm:grid-cols-2 gap-3">
          <GlassCard tier="thin" className="p-4 space-y-1 bg-rose-500/10">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Phone className="w-4 h-4 text-rose-400" aria-hidden="true" />
              <span>US &amp; Canada: Call or Text 988</span>
            </div>
            <p className="text-xs text-[var(--mv-ink-secondary)]">
              Suicide &amp; Crisis Lifeline · Free, 24/7, confidential
            </p>
          </GlassCard>
          <GlassCard tier="thin" className="p-4 space-y-1 bg-sky-500/10">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <HeartHandshake className="w-4 h-4 text-[#7cc6ee]" aria-hidden="true" />
              <span>UK: 111 / 999 · EU: 112</span>
            </div>
            <p className="text-xs text-[var(--mv-ink-secondary)]">
              International directory: findahelpline.com
            </p>
          </GlassCard>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
          <GlassButton
            variant="primary"
            onClick={() => {
              onClose();
              onStartBreathing();
            }}
          >
            Open 4-7-8 Grounding Breath
          </GlassButton>
          <GlassButton variant="ghost" onClick={onClose}>
            Return to MINDVERSE
          </GlassButton>
        </div>
      </div>
    </GlassModal>
  );
};
