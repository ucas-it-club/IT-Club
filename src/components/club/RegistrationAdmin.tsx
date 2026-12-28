import { adminPolling, registrationKey } from "@/lib/club/admin-queries";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { clubPublicKey, useClub } from "./club-context";
import { BrandButton } from "@/components/club/BrandButton";
import { DashboardLink } from "@/components/club/admin/DashboardLink";
import { Input } from "@/components/ui/input";
import { sheetLinks } from "@/lib/club/sheets";
import { loadJoinStatus, saveJoinLimit, saveRegistrationOpen } from "@/lib/club/supabase";

export function RegistrationAdmin({ canEdit }: { canEdit: boolean }) {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  const client = useQueryClient();
  const { data: status, isError: unavailable } = useQuery({
    ...adminPolling,
    queryKey: registrationKey,
    queryFn: loadJoinStatus,
  });
  const [draftLimit, setLimit] = useState<string>();
  const [draftEnabled, setEnabled] = useState<boolean>();
  const limit = draftLimit ?? String(status?.limit ?? 40);
  const enabled = draftEnabled ?? settings.registrationOpen === true;
  const full = status?.limit != null && status.count >= status.limit;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  return (
    <section className="space-y-5 rounded-3xl border border-border bg-card p-6">
      <h2 className="text-2xl font-black">
        {ar ? "استقبال الأعضاء الجدد" : "Membership registration"}
      </h2>
      {unavailable && (
        <p role="alert">
          {ar
            ? "تعذر تحميل العداد. تحقق من الصلاحية والاتصال."
            : "Could not load the count. Check access and connection."}
        </p>
      )}
      {!status && !unavailable && (
        <p role="status">{ar ? "جارٍ تحميل العداد…" : "Loading registration count…"}</p>
      )}
      {status && (
        <>
          <p className="text-xl font-bold text-primary">
            {ar
              ? `المسجلون: ${status.count} / ${status.limit ?? "∞"}`
              : `Registered: ${status.count} / ${status.limit ?? "∞"}`}
          </p>
          <p>
            {settings.registrationOpen === true && !full
              ? ar
                ? "التسجيل مفتوح"
                : "Registration is open"
              : ar
                ? "تم وقف استقبال الأعضاء الجدد"
                : "Registration is closed"}
          </p>
          {canEdit && (
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();

                if (busy) return;
                setBusy(true);
                setNotice("");

                try {
                  if (draftLimit !== undefined) await saveJoinLimit(Number(limit));
                  if (draftEnabled !== undefined) await saveRegistrationOpen(draftEnabled);
                  await client.invalidateQueries({ queryKey: registrationKey });
                  void client.invalidateQueries({ queryKey: clubPublicKey });
                  setLimit(undefined);
                  setEnabled(undefined);
                  setNotice(ar ? "تم حفظ إعدادات التسجيل." : "Registration settings saved.");
                } catch {
                  setNotice(
                    ar
                      ? "تعذر حفظ الإعدادات. تحقق من الصلاحية والاتصال."
                      : "Could not save the settings. Check access and connection.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="block font-bold">
                {ar ? "الحد الإجمالي للتسجيل" : "Total registration limit"}
                <Input
                  className="mt-2 max-w-xs"
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  required
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                />
              </label>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                {ar
                  ? "فتح استقبال الطلبات حتى بلوغ الحد"
                  : "Accept applications until the limit is reached"}
              </label>
              <BrandButton type="submit" disabled={busy || unavailable}>
                {busy
                  ? ar
                    ? "جارٍ الحفظ…"
                    : "Saving…"
                  : ar
                    ? "حفظ التحكم بالتسجيل"
                    : "Save registration settings"}
              </BrandButton>
            </form>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      <p>
        <DashboardLink hash="responses" className="font-bold text-primary underline">
          {ar ? "عرض الطلبات في ردود النماذج" : "Read applications under Form responses"}
        </DashboardLink>
      </p>
      {canEdit && (
        <a
          className="inline-block font-bold text-primary underline"
          href={sheetLinks.applications}
          target="_blank"
          rel="noopener noreferrer"
        >
          {ar ? "فتح أرشيف شيتات الطلبات" : "Open the old application sheets"}
        </a>
      )}
    </section>
  );
}
