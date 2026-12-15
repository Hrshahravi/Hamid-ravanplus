import React from 'react';
import { Moon, RotateCcw, Shield, Sun, UserCheck } from 'lucide-react';
import { PWAInstallControl } from '../../components/ds/GlassPrimitives';
import { GlassButton, GlassCard } from '../../components/ds/LiquidGlass';
import { faAgeTier, faPlatformRole } from '../../fa';
import { resetMindverseState } from '../../domain/storage';
import type { SafetyReport, MindverseAppState, UserPersona } from '../../domain/types';

function faReportStatus(status: SafetyReport['status']): string {
  switch (status) {
    case 'open':
      return 'باز';
    case 'resolved':
      return 'رسیدگی‌شده';
    default:
      return 'ردشده';
  }
}

export const SettingsAdminView: React.FC<{
  mode: 'settings' | 'admin';
  state: MindverseAppState;
  currentUser: UserPersona;
  onUpdateState: (updater: (prev: MindverseAppState) => MindverseAppState) => void;
}> = ({ mode, state, currentUser, onUpdateState }) => {
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[var(--mv-ink-secondary)]">
            {mode === 'admin' ? 'اداره و نظارت' : 'شخصی‌سازی و ایمنی سنی'}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            {mode === 'admin' ? 'کنسول اداره و ایمنی' : 'حریم خصوصی، ایمنی سنی و ظاهر'}
          </h1>
        </div>
        <PWAInstallControl />
      </div>

      {mode === 'settings' ? (
        <div className="grid lg:grid-cols-2 gap-6">
          <GlassCard className="p-6 space-y-5">
            <h2 className="text-base font-semibold">ظاهر و آسایش حسی</h2>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">پوسته</div>
                <div className="text-xs text-[var(--mv-ink-secondary)]">
                  شب کیهانی (تیره) یا مه روزانه (روشن)
                </div>
              </div>
              <GlassButton
                size="sm"
                variant="secondary"
                onClick={() =>
                  onUpdateState((prev) => ({
                    ...prev,
                    theme: prev.theme === 'dark' ? 'light' : 'dark',
                  }))
                }
              >
                {state.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {state.theme === 'dark' ? 'رفتن به روشن' : 'رفتن به تیره'}
              </GlassButton>
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <div>
                <div className="text-sm font-medium">حالت آرام حسی (کاهش حرکت)</div>
                <div className="text-xs text-[var(--mv-ink-secondary)]">
                  انیمیشن‌ها را کم می‌کند و جهان مراقبه را به حالت دوبعدی آرام می‌برد
                </div>
              </div>
              <GlassButton
                size="sm"
                variant={state.calmMode ? 'primary' : 'secondary'}
                onClick={() =>
                  onUpdateState((prev) => ({ ...prev, calmMode: !prev.calmMode }))
                }
              >
                {state.calmMode ? 'آرام: روشن' : 'روشن کردن حالت آرام'}
              </GlassButton>
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <div>
                <div className="text-sm font-medium">نمایش پروفایل</div>
                <div className="text-xs text-[var(--mv-ink-secondary)]">
                  کنترل کنید چه کسی پروفایل عمومی شما را ببیند
                </div>
              </div>
              <select
                aria-label="نمایش پروفایل"
                value={currentUser.profileVisibility}
                onChange={(e) =>
                  onUpdateState((prev) => ({
                    ...prev,
                    users: prev.users.map((u) =>
                      u.id === currentUser.id
                        ? { ...u, profileVisibility: e.target.value as UserPersona['profileVisibility'] }
                        : u
                    ),
                  }))
                }
                className="rounded-2xl px-3.5 py-2 text-xs bg-black/[0.04] dark:bg-[#0d1422]"
              >
                <option value="public">عمومی</option>
                <option value="friends">فقط دوستان</option>
                <option value="private">خصوصی</option>
              </select>
            </div>
          </GlassCard>

          <GlassCard className="p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">شخصیت فعال و پیش‌نمایش ردهٔ سنی</h2>
              <button
                type="button"
                onClick={() => onUpdateState(() => resetMindverseState())}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--mv-ink-secondary)] hover:text-[#7cc6ee] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                پاک کردن دادهٔ این دستگاه
              </button>
            </div>

            <p className="text-xs text-[var(--mv-ink-secondary)] leading-relaxed">
              پروفایل‌ها، پیام‌ها، انجمن‌ها و یادداشت‌های این ماژول فقط در حافظهٔ همین مرورگر
              می‌مانند؛ حساب یا سرور بیرونی‌ای پشت آن‌ها نیست و این داده‌ها با RavanPlus به اشتراک
              گذاشته نمی‌شوند.
            </p>

            <div className="space-y-2">
              {state.users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() =>
                    onUpdateState((prev) => ({ ...prev, currentUserId: u.id }))
                  }
                  className={`w-full text-start p-3.5 rounded-2xl transition flex items-center justify-between cursor-pointer ${
                    u.id === currentUser.id
                      ? 'bg-[#7cc6ee]/18'
                      : 'bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-medium">{u.displayName}</div>
                    <div className="text-xs text-[var(--mv-ink-secondary)]">
                      ردهٔ سنی: {faAgeTier(u.ageTier)} · نقش: {faPlatformRole(u.role)}
                    </div>
                  </div>
                  {u.id === currentUser.id && (
                    <span className="text-xs font-medium text-[#1a5b92] dark:text-[#7cc6ee]">فعال</span>
                  )}
                </button>
              ))}
            </div>
          </GlassCard>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <GlassCard className="lg:col-span-7 p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Shield className="w-4 h-4 text-[#e9b86b]" aria-hidden="true" />
              <span>صف گزارش‌ها و نظارت</span>
            </div>
            {state.reports.map((rep) => (
              <div
                key={rep.id}
                className="p-4 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-medium">{rep.targetLabel}</div>
                  <div className="text-xs text-[var(--mv-ink-secondary)]">
                    {rep.reason} · وضعیت: <strong>{faReportStatus(rep.status)}</strong> · {rep.createdAt}
                  </div>
                </div>
                {rep.status === 'open' && (
                  <div className="flex items-center gap-2">
                    <GlassButton
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          reports: prev.reports.map((r) =>
                            r.id === rep.id ? { ...r, status: 'resolved' } : r
                          ),
                        }))
                      }
                    >
                      رسیدگی
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          reports: prev.reports.map((r) =>
                            r.id === rep.id ? { ...r, status: 'dismissed' } : r
                          ),
                        }))
                      }
                    >
                      رد
                    </GlassButton>
                  </div>
                )}
              </div>
            ))}
          </GlassCard>

          <GlassCard className="lg:col-span-5 p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <UserCheck className="w-4 h-4 text-[#7cc6ee]" aria-hidden="true" />
              <span>پرچم‌های قابلیت‌های سکو</span>
            </div>
            {(
              [
                ['threeDWorldsEnabled', 'جهان‌های مراقبهٔ سه‌بعدی'],
                ['e2eeBadgeEnabled', 'نشانگرهای تأیید رمزنگاری سرتاسری'],
                ['localDiscoveryEnabled', 'رویدادهای محلی تقریبی ۱۸+'],
                ['aiCompanionEnabled', 'همراه آموزشی هوشمند'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between py-2">
                <span className="text-sm">{label}</span>
                <GlassButton
                  size="sm"
                  variant={state.featureFlags[key] ? 'primary' : 'secondary'}
                  onClick={() =>
                    onUpdateState((prev) => ({
                      ...prev,
                      featureFlags: {
                        ...prev.featureFlags,
                        [key]: !prev.featureFlags[key],
                      },
                    }))
                  }
                >
                  {state.featureFlags[key] ? 'فعال' : 'غیرفعال'}
                </GlassButton>
              </div>
            ))}
          </GlassCard>
        </div>
      )}
    </div>
  );
};
