import { AlertTriangle, HeartHandshake, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import type { LocaleCode } from '../types/mindsync';

/*
 * Trust, privacy, clinical scope and emergency information.
 *
 * The page states what RavanPlus is and is not: an anonymous-first Persian
 * mental-health space whose AI companion (Noor) is not a licensed human
 * psychologist and does not diagnose or prescribe. It describes where data is
 * kept, what may reach Petros, how to export or delete an anonymous account,
 * and real emergency/crisis destinations. Nothing here is a legal opinion;
 * legal review of the final policy text is still an owner action.
 */
export function TrustCenter({ lang }: { lang: LocaleCode }) {
  const fa = lang === 'fa';
  return (
    <section data-testid="trust-center" className="mx-auto max-w-4xl space-y-5">
      <header className="spatial-glass rounded-3xl p-5 sm:p-6">
        <p className="text-xs font-medium text-sky-200">{fa ? 'شفافیت، ایمنی و حریم خصوصی' : 'Transparency, safety & privacy'}</p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-slate-50 sm:text-3xl">
          {fa ? 'RavanPlus چگونه کار می‌کند و چه چیزهایی را تضمین می‌کند؟' : 'How RavanPlus works and what it promises'}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          {fa
            ? 'روان‌پلاس یک فضای فارسی‌زبان برای آرام‌سازی، آموزش روان‌شناسی، گفت‌وگو با همراه هوش مصنوعی «نور» و آشنایی با روان‌شناسان واقعی کلینیک بینش نوین است. حساب بی‌نام پیش‌فرض است؛ برای شروع نه نام لازم است و نه شماره موبایل یا ورود با گوگل.'
            : 'RavanPlus is a Persian-first space for calming practices, psychological education, conversation with the AI companion Noor, and finding real psychologists from the Binesh Novin clinic directory. Anonymous use is the default: no name, phone number or Google login is required to start.'}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          {fa
            ? 'این صفحه راهنمای شفافیت محصول است و جای مشاوره حقوقی یا بالینی مستقل را نمی‌گیرد.'
            : 'This page is a product transparency guide, not a substitute for independent legal or clinical advice.'}
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <article className="spatial-glass space-y-2 rounded-3xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-50">
            <Sparkles aria-hidden="true" className="h-4 w-4 text-sky-300" />
            <h2>{fa ? 'نقش نور و مرزهای هوش مصنوعی' : 'Noor’s role and AI boundaries'}</h2>
          </div>
          <ul className="list-disc space-y-1.5 ps-5 text-xs leading-relaxed text-slate-300">
            <li>
              {fa
                ? 'نور یک دستیار هوش مصنوعی است، نه روان‌شناس دارای مجوز انسانی؛ تشخیص نمی‌دهد و دارو تجویز نمی‌کند.'
                : 'Noor is an AI assistant, not a licensed human psychologist; she does not diagnose or prescribe medication.'}
            </li>
            <li>
              {fa
                ? 'پاسخ‌ها با برچسب منبع نمایش داده می‌شوند: پاسخ مدل، پاسخ ایمنی کلینیک، خطا یا موتور محلی. پاسخ محلی هرگز به‌جای پاسخ مدل جا زده نمی‌شود.'
                : 'Answers carry a source label: model, clinic safety, error or local engine. A local answer is never passed off as a model answer.'}
            </li>
            <li>
              {fa
                ? 'پیام بحران (خطر جان، خشونت، کودک‌آزاری، ترک یا اجبار) پیش از هر فراخوانی مدل با متن ثابت ایمنی پاسخ داده می‌شود.'
                : 'Crisis and safeguarding signals (risk to life, violence, child abuse, withdrawal, coercion) are answered with fixed safety text before any model call.'}
            </li>
            <li>
              {fa
                ? 'هشت اتاق کلینیک زمینهٔ تخصصی متفاوت دارند، اما یک نور واحد و یک هویت ثابت دارند. پروتکل‌های بالینی در حال بازبینی توسط روان‌شناس دارای مجوز هستند.'
                : 'The eight clinic rooms add specialist context, but there is one shared Noor with one identity. The clinical protocols are being reviewed by a licensed psychologist.'}
            </li>
          </ul>
        </article>

        <article className="spatial-glass space-y-2 rounded-3xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-50">
            <Lock aria-hidden="true" className="h-4 w-4 text-emerald-200" />
            <h2>{fa ? 'حریم خصوصی و داده‌ها' : 'Privacy and data'}</h2>
          </div>
          <ul className="list-disc space-y-1.5 ps-5 text-xs leading-relaxed text-slate-300">
            <li>
              {fa
                ? 'حساب بی‌نام یک شناسهٔ تصادفی است؛ از توکن نشست فقط هش SHA-256 در پایگاه داده نگه داشته می‌شود و توکن در کوکی HttpOnly قرار می‌گیرد.'
                : 'The anonymous account is a random opaque id; only a SHA-256 hash of the session token is stored, and the token sits in an HttpOnly cookie.'}
            </li>
            <li>
              {fa
                ? 'پیش از ارسال پیام به درگاه Petros، شماره تلفن، رایانامه، پیوند و کد درخواست از متن حذف می‌شوند. کلید Petros هرگز در مرورگر نیست.'
                : 'Phone numbers, e-mail addresses, links and booking references are redacted before a message is sent to the Petros gateway. The Petros key is never in the browser.'}
            </li>
            <li>
              {fa
                ? 'پروفایل شخصی کاملاً اختیاری است. در بخش «پروندهٔ خصوصی من» می‌توانید داده‌های حساب را به‌صورت JSON دانلود یا کل حساب را حذف کنید.'
                : 'The personal profile is entirely optional. In “My private case file” you can download your account data as JSON or delete the whole account.'}
            </li>
            <li>
              {fa
                ? 'ارسال خلاصهٔ پرونده به درمانگر فقط با انتخاب شما و تیک رضایت صریح انجام می‌شود؛ می‌توانید دسترسی را لغو کنید. پیام‌ها و یادداشت‌های محلی این دستگاه (چک‌این و ژورنال) جدا از حساب سرور هستند.'
                : 'Sharing a case summary with a therapist requires your explicit choice and consent; you can revoke access. Local check-ins and journal notes stay separate from the server account.'}
            </li>
            <li>
              {fa
                ? 'ورود با گوگل کاملاً اختیاری است؛ اگر بخواهید تاریخچهٔ گفت‌وگوها روی حسابتان بماند و در دستگاه‌های دیگر هم باز شود، می‌توانید با گوگل وارد شوید. حساب بی‌نام همچنان پیش‌فرض است و هیچ ورود اجباری وجود ندارد.'
                : 'Google sign-in is optional: use it if you want your conversation history kept with your account and available on other devices. Anonymous use remains the default; there is no mandatory login.'}
            </li>
          </ul>
        </article>

        <article className="spatial-glass space-y-2 rounded-3xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-50">
            <HeartHandshake aria-hidden="true" className="h-4 w-4 text-sky-300" />
            <h2>{fa ? 'کلینیک، درمانگران و رزرو' : 'Clinic, therapists and booking'}</h2>
          </div>
          <ul className="list-disc space-y-1.5 ps-5 text-xs leading-relaxed text-slate-300">
            <li>
              {fa
                ? 'دایرکتوری درمانگران از صفحهٔ عمومی کلینیک بینش نوین خوانده شده است. هرچه کلینیک اعلام نکرده باشد (تعرفه، شماره تماس، ساعات کاری، شماره پروانه) «نیازمند تأیید از کلینیک» نمایش داده می‌شود و ساخته نمی‌شود.'
                : 'The directory is read from the Binesh Novin clinic’s public page. Anything the clinic has not stated (fees, phone, hours, licence number) is shown as needing confirmation instead of being invented.'}
            </li>
            <li>
              {fa
                ? 'ثبت درخواست نوبت به‌معنای تأیید نوبت نیست. اگر سرویس رزرو کلینیک در دسترس نباشد، رسید صادقانه می‌گوید درخواست روی همین دستگاه مانده و به کلینیک نرسیده است.'
                : 'Sending a booking request is not a confirmed appointment. If the clinic booking service is unavailable, the receipt says honestly that the request stayed on this device and did not reach the clinic.'}
            </li>
            <li>
              {fa
                ? 'مشاورهٔ صفحهٔ «مشاورهٔ محرمانه» یک گفت‌وگوی متنی/صوتی با نور است، نه ویدیوکانفرنس انسانی؛ برای جلسهٔ انسانی از دایرکتوری و درخواست نوبت استفاده کنید.'
                : 'The “Private consultation” page is a text/voice conversation with Noor, not a human video call; use the directory and booking request for a human session.'}
            </li>
          </ul>
        </article>

        <article className="spatial-glass space-y-2 rounded-3xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-50">
            <AlertTriangle aria-hidden="true" className="h-4 w-4 text-amber-300" />
            <h2>{fa ? 'در لحظهٔ خطر و بحران' : 'In danger or crisis'}</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {fa
              ? 'RavanPlus جایگزین اورژانس یا درمان تخصصی نیست. اگر در خطر فوری هستید یا فکر آسیب به خود دارید، همین حالا با شمارهٔ اورژانس محل زندگی‌تان یا یکی از خطوط زیر تماس بگیرید و تنها نمانید:'
              : 'RavanPlus is not an emergency service or a substitute for professional care. If you are in immediate danger or thinking of harming yourself, call your local emergency number or one of these lines now, and try not to be alone:'}
          </p>
          <ul className="space-y-1.5 text-xs text-slate-200">
            <li>
              {fa ? 'ایران: ' : 'Iran: '}
              <a className="text-sky-200 underline" href="tel:123">۱۲۳ / 123</a>
              {fa ? ' (اورژانس اجتماعی) — ' : ' (social emergency) — '}
              <a className="text-sky-200 underline" href="tel:1480">۱۴۸۰ / 1480</a>
              {fa ? ' (صدای مشاور)' : ' (counselling line)'}
            </li>
            <li>
              {fa ? 'آمریکا و کانادا: ' : 'US & Canada: '}
              <a className="text-sky-200 underline" href="tel:988">988</a>
              {' · '}
              <a className="text-sky-200 underline" href="sms:988">SMS 988</a>
            </li>
            <li>
              {fa ? 'اروپا: ' : 'Europe: '}
              <a className="text-sky-200 underline" href="tel:112">112</a>
              {fa ? ' · بریتانیا: ' : ' · UK: '}
              <a className="text-sky-200 underline" href="tel:999">999</a>
              {' / '}
              <a className="text-sky-200 underline" href="tel:111">111</a>
            </li>
            <li>
              <a
                className="text-sky-200 underline"
                href="https://findahelpline.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                findahelpline.com
              </a>
              {fa ? ' — فهرست خطوط بحران کشورها' : ' — crisis lines by country'}
            </li>
          </ul>
          <p className="text-xs text-slate-400">
            {fa
              ? 'برای دیدن منابع بحران در خود برنامه، در چت پیام بحرانی بنویسید یا بخش پشتیبانی بحران را باز کنید.'
              : 'Inside the app, type a crisis message in chat or open the crisis support panel to see these resources.'}
          </p>
        </article>
      </div>

      <footer className="spatial-glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5 text-xs text-slate-300">
        <p className="flex items-center gap-2">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-emerald-200" />
          {fa
            ? 'برای شروع امن، می‌توانید بی‌نام گفت‌وگو کنید و هر زمان خواستید داده‌هایتان را دانلود یا حذف کنید.'
            : 'You can start anonymously and download or delete your data whenever you want.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <a href="#/chat" className="liquid-pill inline-flex min-h-[44px] items-center rounded-xl px-3 font-medium text-sky-200 hover:bg-white/10">
            {fa ? 'شروع گفت‌وگو' : 'Start chat'}
          </a>
          <a href="#/pathways" className="liquid-pill inline-flex min-h-[44px] items-center rounded-xl px-3 font-medium text-sky-200 hover:bg-white/10">
            {fa ? 'دایرکتوری درمانگران' : 'Therapist directory'}
          </a>
          <a href="#/consult" className="liquid-pill inline-flex min-h-[44px] items-center rounded-xl px-3 font-medium text-sky-200 hover:bg-white/10">
            {fa ? 'مشاورهٔ محرمانه' : 'Private consultation'}
          </a>
        </div>
      </footer>
    </section>
  );
}
