import { type Content } from "@/lib/club/model";
import { Input } from "@/components/ui/input";

export function MemberProfileFields({
  ar,
  item,
  onDirty,
}: {
  ar: boolean;
  item: Content | null;
  onDirty: () => void;
}) {
  return (
    <>
      <fieldset className="rounded-2xl border border-primary/30 bg-brand-gradient-soft/30 p-5">
        <legend className="px-2 font-bold">
          {ar ? "المسمّى الظاهر على بطاقة العضو" : "Member title shown on the card"}
        </legend>
        <p className="mb-4 text-sm font-normal text-muted-foreground">
          {ar
            ? "نص البطاقة أسفل اسم العضو فقط. المنصب يُحدَّد في سطور اللجنة والمنصب، وتغييره يستبدل هذا النص."
            : "Only the card text below the member’s name. Set the position in the committee and position rows; changing it replaces this text."}
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          {(
            [
              ["role", "بالعربية", "Arabic", "نائب الرئيس"],
              ["role_en", "بالإنجليزية", "English", "Vice President"],
            ] as const
          ).map(([key, a, en, placeholder]) => (
            <label key={key} className="block text-sm font-bold">
              <span className="mb-2 block">{ar ? `المسمّى ${a}` : `${en} title`}</span>
              <Input
                key={item?.[key] ?? ""}
                name={key}
                maxLength={200}
                defaultValue={item?.[key] || ""}
                placeholder={placeholder}
                dir={key.endsWith("_en") ? "ltr" : "rtl"}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border p-4">
        <input
          type="checkbox"
          name="profileEnabled"
          defaultChecked={item?.profileEnabled !== false}
          className="mt-1 size-4 accent-primary"
        />
        <span>
          <span className="block font-bold">
            {ar ? "السماح بفتح صفحة العضو" : "Allow visitors to open this member’s page"}
          </span>
          <span className="mt-1 block text-sm font-normal text-muted-foreground">
            {ar
              ? "عند إيقاف الخيار تبقى البطاقة ظاهرة، لكن لا يمكن فتح صفحة العضو."
              : "When turned off, the member card stays visible but the profile page cannot be opened."}
          </span>
        </span>
      </label>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border p-4">
        <input
          type="checkbox"
          name="showOnTeam"
          defaultChecked={item?.showOnTeam !== false}
          className="mt-1 size-4 accent-primary"
        />
        <span>
          <span className="block font-bold">
            {ar ? "الإظهار في صفحة الفريق" : "Show on the team page"}
          </span>
          <span className="mt-1 block text-sm font-normal text-muted-foreground">
            {ar
              ? "الأعضاء المستوردون مخفيون حتى تفعّل هذا الخيار."
              : "Imported members stay hidden until you turn this on."}
          </span>
        </span>
      </label>
      <label className="block text-sm font-bold">
        <span className="mb-2 block">
          {ar ? "اسم رابط صفحة العضو (بالإنجليزية)" : "Member page URL name (English)"}
        </span>
        <Input
          name="slug"
          maxLength={80}
          defaultValue={item?.slug || ""}
          dir="ltr"
          placeholder="member-name"
          aria-describedby="member-slug-help"
          onChange={onDirty}
        />
        <span id="member-slug-help" className="mt-2 block font-normal text-muted-foreground">
          {ar
            ? "أحرف إنجليزية صغيرة وأرقام وشرطات فقط. اتركه فارغًا لإنشائه من الاسم الإنجليزي."
            : "Use lowercase English letters, numbers, and hyphens. Leave blank to generate it from the English name."}
        </span>
      </label>
    </>
  );
}
