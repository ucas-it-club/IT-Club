import { useClub } from "./club-context";
import type { EventRegistration } from "@/lib/club/model";

export function EventRegistrationAdmin({
  value,
  onChange,
}: {
  value: EventRegistration;
  onChange: (value: EventRegistration) => void;
}) {
  const { lang } = useClub();
  const ar = lang === "ar";

  return (
    <fieldset className="space-y-4 rounded-2xl border border-border p-5">
      <legend className="px-2 font-bold">
        {ar ? "نموذج تسجيل الفعالية" : "Event registration form"}
      </legend>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={() => onChange({ ...value, enabled: !value.enabled })}
        />
        {ar ? "إظهار نموذج التسجيل" : "Show registration form"}
      </label>
      <p className="text-sm text-muted-foreground">
        {ar
          ? "يُنشأ نموذج التسجيل عند حفظ الفعالية، وتظهر التسجيلات في «ردود النماذج»."
          : "Saving the event creates its registration form. Registrations appear under Form responses."}
      </p>
    </fieldset>
  );
}
