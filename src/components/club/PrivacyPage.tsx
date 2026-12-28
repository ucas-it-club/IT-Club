import { useEffect, useState } from "react";
import { readConsent, setConsent, type Consent } from "@/lib/club/analytics";
import { useClub } from "./club-context";

const rows: [string, string, string, string, string, string][] = [
  [
    "ucas-theme",
    "كوكي",
    "cookie",
    "الوضع الفاتح أو الداكن، لتفادي وميض التبديل عند فتح الصفحة.",
    "Light or dark, so the page does not flash the wrong theme on load.",
    "سنة",
  ],
  [
    "club-visit-session",
    "تخزين الجلسة",
    "sessionStorage",
    "رقم عشوائي يمنع احتساب الزيارة الواحدة مرتين. لا يرتبط بك ولا بجهازك.",
    "A random id that stops one visit being counted twice. It is tied to neither you nor your device.",
    "الجلسة",
  ],
  [
    "ucas-analytics",
    "تخزين محلي",
    "localStorage",
    "هل وافقت على Google Analytics أم رفضته، حتى لا يعود السؤال.",
    "Whether you allowed or declined Google Analytics, so we do not ask again.",
    "دائم",
  ],
  [
    "_ga, _ga_*",
    "كوكي من Google",
    "Google cookie",
    "رقم عشوائي يميّز زيارتك عن غيرها في Google Analytics. يُضبط فقط إذا وافقت.",
    "A random id that tells your visits apart in Google Analytics. Set only if you allow analytics.",
    "سنتان",
  ],
];

export function PrivacyPage() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  const email = settings.email?.trim();
  const [consent, setChoice] = useState<Consent | null>(null);
  useEffect(() => setChoice(readConsent()), []);

  const change = (choice: Consent) => {
    setConsent(choice);
    location.reload();
  };

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-black text-primary sm:text-4xl">
        {ar ? "الخصوصية والكوكيز" : "Privacy & cookies"}
      </h1>

      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
        {ar
          ? "هذا الموقع لا يعرض إعلانات، ولا نبيع بياناتك ولا نشاركها مع أي جهة تسويقية. نستخدم Google Analytics لنعرف كيف يصل الناس إلى الموقع وأي الصفحات تفيدهم، لكنه لا يعمل إلا إذا وافقت. صفحة فعالية غير معلنة تعدّ أيضًا الزيارات والضغطات عبر GoatCounter بلا كوكيز ولا أي هوية."
          : "This site shows no ads, and we do not sell or share your data with any marketing party. We use Google Analytics to learn how people find the site and which pages help them, but it runs only if you allow it. An unlisted event page also counts visits and taps through GoatCounter, with no cookies and no identifiers."}
      </p>

      <section className="club-panel mt-8 p-5 sm:p-8">
        <h2 className="text-xl font-black">Google Analytics</h2>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          {ar
            ? "إذا وافقت، يرسل متصفحك إلى Google الصفحات التي تزورها، ومن أين جئت، ونوع جهازك ومتصفحك، ومدينتك التقريبية. لا يحفظ Google Analytics عنوان IP كاملًا. أوقفنا إشارات Google والإعلانات المخصّصة، فلا تُربط زيارتك بحسابك في Google. نقرأ الأرقام مجمّعة فقط."
            : "If you allow it, your browser sends Google the pages you visit, where you came from, your device and browser type, and your rough city. Google Analytics does not store your full IP address. We turned off Google signals and ad personalisation, so your visit is not linked to your Google account. We only read the totals."}
        </p>
        {consent && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted-foreground">
              {consent === "granted"
                ? ar
                  ? "اخترت: مسموح."
                  : "Your choice: allowed."
                : ar
                  ? "اخترت: غير مسموح."
                  : "Your choice: declined."}
            </span>
            <button
              type="button"
              onClick={() => change(consent === "granted" ? "denied" : "granted")}
              className="club-action inline-flex min-h-11 items-center justify-center rounded-full border border-border px-5 text-sm font-bold text-foreground"
            >
              {consent === "granted"
                ? ar
                  ? "أوقف التحليلات"
                  : "Turn analytics off"
                : ar
                  ? "اسمح بالتحليلات"
                  : "Allow analytics"}
            </button>
          </div>
        )}
      </section>

      <section className="club-panel mt-3 p-5 sm:p-8">
        <h2 className="text-xl font-black">{ar ? "ما الذي يُحفظ" : "What is stored"}</h2>
        <ul className="mt-4 space-y-2">
          {rows.map(([name, kindAr, kindEn, whyAr, whyEn, keep]) => (
            <li key={name} className="club-shape bg-background/60 p-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <code className="club-shape bg-brand-gradient-soft px-3 py-1 text-xs font-bold text-primary">
                  {name}
                </code>
                <span className="text-xs text-muted-foreground">{ar ? kindAr : kindEn}</span>
                <span className="text-xs text-muted-foreground">
                  ·{" "}
                  {ar
                    ? `يُحفظ ${keep}`
                    : keep === "الجلسة"
                      ? "kept for the session"
                      : keep === "سنة"
                        ? "kept a year"
                        : keep === "سنتان"
                          ? "kept two years"
                          : "kept until cleared"}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {ar ? whyAr : whyEn}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="club-panel mt-3 p-5 sm:p-8">
        <h2 className="text-xl font-black">{ar ? "بيانات النماذج" : "Form data"}</h2>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          {ar
            ? "طلب الانضمام والتسجيل في الفعاليات يُحفظان على Supabase، ويحتويان ما كتبتَه أنت، مثل الاسم والبريد الجامعي ورقم الطالب ورقم الهاتف والتخصص وإجاباتك. تطّلع عليهما إدارة النادي فقط، ولا يُرسلان إلى أي مزوّد بريد أو تسويق. لمنع الإرسال المزعج يحفظ الخادم بصمة مشفّرة لعنوان IP لمدة ساعة تقريبًا."
            : "Membership applications and event registrations are stored on Supabase and contain what you typed, such as your name, university email, student id, phone number, major and answers. Only the club's administrators read them, and they are sent to no mail or marketing provider. To stop spam, the server keeps a salted hash of your IP address for about an hour."}
        </p>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          {ar
            ? "الملاحظات على الموقع تُحفظ على Supabase مع الصفحة التي جئت منها واللغة والمظهر ونوع المتصفح، ومعها اسمك ووسيلة التواصل فقط إن كتبتهما. يقرؤها المحررون فقط. لمنع الرسائل المزعجة يحفظ الخادم بصمة مشفّرة لعنوان IP لمدة ساعة تقريبًا، ولا يحفظ العنوان نفسه."
            : "Site feedback is stored on Supabase with the page you came from, your language, theme and browser, and your name and contact only if you typed them. Only editors read it. To stop spam, the server keeps a salted hash of your IP address for about an hour, never the address itself."}
        </p>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          {ar
            ? "محتوى الموقع وصوره مستضاف على Supabase. صور الأعضاء والفعاليات عامة لأنها معروضة على الموقع."
            : "Site content and images are hosted on Supabase. Member and event images are public because they are displayed on the site."}
        </p>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          {ar
            ? "لمنع التلاعب بعدّاد الزيارات، يحفظ الخادم بصمة مشفّرة لعنوان IP مع كل زيارة، ولا يحفظ العنوان نفسه. تُحذف البصمة بعد يوم."
            : "To stop the visit counter being gamed, the server keeps a salted hash of your IP address with each visit, never the address itself. The hash is deleted after a day."}
        </p>
      </section>

      <section className="club-panel mt-3 p-5 sm:p-8">
        <h2 className="text-xl font-black">{ar ? "التحكم والحذف" : "Control and removal"}</h2>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          {ar
            ? "يمكنك مسح ما يحفظه الموقع في أي وقت من إعدادات المتصفح؛ لن يتعطّل شيء، وستعود الصفحة إلى اللغة والمظهر الافتراضيَّين. لطلب حذف طلب انضمام أو صورة عضو، راسل النادي."
            : "You can clear everything this site stores from your browser settings at any time; nothing breaks, and the page returns to its default language and theme. To have an application or a member photo removed, write to the club."}
        </p>
        {email && (
          <a
            href={`mailto:${email}`}
            className="club-action mt-6 inline-flex items-center gap-2 rounded-full bg-brand-gradient px-6 py-3 font-bold text-white shadow-card"
          >
            {email}
          </a>
        )}
      </section>
    </div>
  );
}
