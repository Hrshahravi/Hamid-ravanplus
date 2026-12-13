import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * The last line of defence against a render error.
 *
 * An unexpected exception anywhere in the tree left #root empty: a blank page
 * with nothing to read, nothing to press, and no way back. This keeps the
 * visitor on a calm page that says in both languages what happened, offers a
 * reload, and still carries the crisis lines — the one thing that must never
 * disappear from a mental-health product.
 *
 * Nothing is reported to a server, because this build has none.
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('RavanPlus stopped rendering:', error.message, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;

    return (
      <main
        id="main"
        role="alert"
        data-testid="app-error"
        className="relative z-10 mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 px-5 py-10 text-slate-100"
      >
        <h1 className="font-display text-2xl font-semibold text-slate-50">
          نمایش این صفحه متوقف شد
        </h1>
        <p className="text-sm leading-relaxed text-slate-300">
          یک خطای غیرمنتظره رخ داد. هیچ‌کدام از یادداشت‌ها و حال‌وهوای شما به جایی فرستاده نشد؛ همه
          در همین مرورگر مانده است. صفحه را دوباره بارگذاری کنید.
        </p>
        <p className="text-sm leading-relaxed text-slate-400" lang="en" dir="ltr">
          Drawing this page stopped after an unexpected error. Nothing you wrote was sent anywhere; it
          stayed in this browser. Reload the page to start again.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-sky-200 px-4 text-sm font-semibold text-slate-950 hover:bg-sky-100"
          >
            بارگذاری دوباره · Reload
          </button>
          <a
            href="https://findahelpline.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-rose-300/40 bg-rose-300/15 px-4 text-sm font-semibold text-rose-100 hover:bg-rose-300/25"
          >
            خط بحران در کشور شما · Crisis lines
          </a>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          در خطر فوری با اورژانس محل زندگی خود تماس بگیرید. · In immediate danger, call your local
          emergency number.
        </p>
      </main>
    );
  }
}
