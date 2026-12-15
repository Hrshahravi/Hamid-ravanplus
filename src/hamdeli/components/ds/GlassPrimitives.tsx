import React, { useEffect, useState } from 'react';
import { Download, HeartHandshake, Phone, ShieldAlert, Sparkles } from 'lucide-react';
import { GlassButton, GlassCard, GlassModal } from './LiquidGlass';

export { GlassCard };

export const SafeMediaImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({ src, alt, className = 'w-full h-48 object-cover', fallbackLabel = 'تصویر پناهگاه' }) => {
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
        نصب برنامه
      </GlassButton>
    );
  }

  if (isIOS) {
    return (
      <>
        <GlassButton size="sm" variant="secondary" onClick={() => setShowIOSGuide(true)}>
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          نصب روی iOS
        </GlassButton>
        <GlassModal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="نصب MINDVERSE روی iOS"
          maxWidthClass="max-w-sm"
        >
          <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
            ۱. در سافاری روی نماد <strong>اشتراک‌گذاری</strong> بزنید.
            <br />
            ۲. گزینهٔ <strong>افزودن به صفحه اصلی</strong> را انتخاب کنید تا MINDVERSE جداگانه باز شود.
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
      title="لازم نیست این بار را تنها حمل کنید"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        <div className="flex items-center gap-2 text-xs font-medium text-rose-500 dark:text-rose-300">
          <ShieldAlert className="w-4 h-4" aria-hidden="true" />
          <span>حمایت انسانی فوری</span>
        </div>

        <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
          اگر شما یا کسی نزدیک شما در خطر فوری هستید، احساس غرق‌شدن می‌کنید یا فکر آسیب به خود دارید،
          همین حالا با یک مشاور انسانی آموزش‌دیده تماس بگیرید. حمایت رایگان و محرمانه، ۲۴ ساعته در دسترس است.
        </p>

        <div className="grid sm:grid-cols-2 gap-3">
          <GlassCard tier="thin" className="p-4 space-y-1 bg-rose-500/10">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Phone className="w-4 h-4 text-rose-400" aria-hidden="true" />
              <span>آمریکا و کانادا: تماس یا پیامک به 988</span>
            </div>
            <p className="text-xs text-[var(--mv-ink-secondary)] leading-relaxed">
              خط بحران خودکشی · رایگان، ۲۴ ساعته، محرمانه
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium">
              <a href="tel:988" className="text-rose-600 dark:text-rose-300 underline underline-offset-4">
                تماس با 988
              </a>
              <a href="sms:988" className="text-rose-600 dark:text-rose-300 underline underline-offset-4">
                پیامک به 988
              </a>
            </div>
          </GlassCard>
          <GlassCard tier="thin" className="p-4 space-y-1 bg-sky-500/10">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <HeartHandshake className="w-4 h-4 text-[#7cc6ee]" aria-hidden="true" />
              <span>بریتانیا: 111 / 999 · اتحادیهٔ اروپا: 112</span>
            </div>
            <p className="text-xs text-[var(--mv-ink-secondary)] leading-relaxed">
              فهرست بین‌المللی: findahelpline.com
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium">
              <a href="tel:112" className="text-[#2b7cb8] dark:text-[#7cc6ee] underline underline-offset-4">
                تماس با 112
              </a>
              <a
                href="https://findahelpline.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#2b7cb8] dark:text-[#7cc6ee] underline underline-offset-4"
              >
                findahelpline.com
              </a>
              <a
                href="https://988lifeline.org"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#2b7cb8] dark:text-[#7cc6ee] underline underline-offset-4"
              >
                988lifeline.org
              </a>
            </div>
          </GlassCard>
        </div>

        <p className="text-xs text-[var(--mv-ink-secondary)] leading-relaxed">
          اگر در ایران هستید، با خط اورژانس اجتماعی ۱۲۳ یا صدای مشاور ۱۴۸۰ تماس بگیرید. MINDVERSE یک برنامهٔ
          آموزشی است و جای خدمات اضطراری یا درمان تخصصی را نمی‌گیرد.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
          <GlassButton
            variant="primary"
            onClick={() => {
              onClose();
              onStartBreathing();
            }}
          >
            شروع تمرین نفس ۴-۷-۸ برای زمین‌گیری
          </GlassButton>
          <GlassButton variant="ghost" onClick={onClose}>
            بازگشت به MINDVERSE
          </GlassButton>
        </div>
      </div>
    </GlassModal>
  );
};
