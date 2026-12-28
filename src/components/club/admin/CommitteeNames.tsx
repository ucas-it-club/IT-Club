import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { saveCommitteeName } from "@/lib/club/member-history";
import { clubPublicKey } from "@/lib/club/public-api";
import { BrandButton } from "../BrandButton";
import { useClub } from "../club-context";

export function CommitteeNames({ ar }: { ar: boolean }) {
  const { committees } = useClub();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setMessage("");
    try {
      await saveCommitteeName(
        id,
        String(values.get("name_ar")).trim(),
        String(values.get("name_en")).trim(),
      );
      await queryClient.invalidateQueries({ queryKey: clubPublicKey });
      setMessage(ar ? "تم الحفظ." : "Saved.");
    } catch {
      setMessage(
        ar ? "لم يُحفظ. تحقق من الصلاحية والاتصال." : "Not saved. Check access and connection.",
      );
    }
  }

  return (
    <details className="mb-6 rounded-2xl border border-border p-5">
      <summary className="cursor-pointer font-bold">
        {ar ? "أسماء اللجان" : "Committee names"}
      </summary>
      <div className="mt-4 space-y-3">
        {committees.map(([id, arabic, english]) => (
          <form
            key={`${id}:${arabic}:${english}`}
            onSubmit={(event) => void submit(event, id)}
            className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
          >
            <Input
              name="name_ar"
              dir="rtl"
              required
              minLength={2}
              maxLength={100}
              defaultValue={arabic}
              aria-label={`${ar ? "الاسم بالعربية" : "Arabic name"}: ${english}`}
            />
            <Input
              name="name_en"
              dir="ltr"
              required
              minLength={2}
              maxLength={100}
              defaultValue={english}
              aria-label={`${ar ? "الاسم بالإنجليزية" : "English name"}: ${english}`}
            />
            <BrandButton type="submit" variant="outline" size="sm">
              {ar ? "حفظ" : "Save"}
            </BrandButton>
          </form>
        ))}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
      </div>
    </details>
  );
}
