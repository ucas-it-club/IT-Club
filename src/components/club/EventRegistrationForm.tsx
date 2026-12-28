import { useEffect, useState } from "react";
import { useClub } from "./club-context";
import { FormFields, FormStatus } from "./FormPage";
import type { Content } from "@/lib/club/model";
import type { PublicForm } from "@/lib/club/forms";
import { loadEventForm } from "@/lib/club/public-api";
import { eventRegistrationIsAvailable } from "@/lib/club/event-timing";

export function EventRegistrationForm({ event }: { event: Content }) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const [form, setForm] = useState<PublicForm | null | undefined>();
  const [failed, setFailed] = useState(false);
  const available = eventRegistrationIsAvailable(event);

  useEffect(() => {
    if (available) loadEventForm(event.id).then(setForm, () => setFailed(true));
  }, [event.id, available]);

  if (!available) return null;

  return (
    <section className="mt-4" aria-labelledby={`event-registration-${event.id}`}>
      <div className="club-shape bg-background/60 p-4 sm:p-8">
        <div className="text-center">
          <span className="inline-flex rounded-full bg-brand-gradient-soft px-4 py-1.5 text-sm font-bold text-primary">
            {ar ? "فعالية قادمة" : "Upcoming event"}
          </span>
          <h2
            id={`event-registration-${event.id}`}
            className="mt-4 text-3xl font-black text-primary"
          >
            {ar ? "سجّل في الفعالية القادمة" : "Register for the upcoming event"}
          </h2>
          <p className="text-muted-foreground">
            {ar ? "احجز مكانك وشاركنا التجربة" : "Reserve your place and join the experience"}
          </p>
        </div>
        {form ? <FormFields form={form} /> : <FormStatus form={form} failed={failed} />}
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {ar
            ? "ستُستخدم بياناتك للتواصل بخصوص هذه الفعالية فقط"
            : "Your details will only be used for this event."}
        </p>
      </div>
    </section>
  );
}
