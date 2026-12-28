import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { BrandButton } from "../BrandButton";
import { canManageMember, isSuperAdmin } from "@/lib/club/admin-access";
import {
  checkImport,
  importColumns,
  importErrorLabels,
  parseMemberCsv,
  type ImportRow,
} from "@/lib/club/member-import";
import { importMembers, loadMemberIdentities, memberRecordsKey } from "@/lib/club/supabase";
import { clubPublicKey } from "@/lib/club/public-api";
import { useClub } from "../club-context";
import { pick } from "@/lib/club/model";

export function MemberImport({ ar, role }: { ar: boolean; role: string }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { committees } = useClub();
  const superAdmin = isSuperAdmin(role);
  const valid = rows.filter((row) => row.errors.length === 0);

  async function preview(file: File) {
    setRows([]);
    setMessage("");
    try {
      const { records, missing } = parseMemberCsv(await file.text());
      if (missing.length) {
        setMessage((ar ? "أعمدة ناقصة: " : "Missing columns: ") + missing.join(", "));
        return;
      }
      setRows(
        checkImport(records, {
          existing: await loadMemberIdentities(),
          committees,
          canManage: (committee) => canManageMember(role, { committee }),
          whatsapp: superAdmin,
        }),
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }

  async function confirm() {
    setBusy(true);
    try {
      await importMembers(valid.map((row) => row.member));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: clubPublicKey }),
        queryClient.invalidateQueries({ queryKey: memberRecordsKey }),
      ]);
      setMessage(
        ar
          ? `تم استيراد ${valid.length} عضو. هم مخفيون من صفحة الفريق حتى تفعّل الإظهار.`
          : `Imported ${valid.length} members. They stay off the team page until switched on.`,
      );
      setRows([]);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mb-6 rounded-2xl border border-border p-5">
      <summary className="cursor-pointer font-bold">
        {ar ? "استيراد أعضاء من ملف CSV" : "Import members from CSV"}
      </summary>
      <div className="mt-4 space-y-3 text-sm">
        <p className="text-muted-foreground">
          {ar ? "الأعمدة:" : "Columns:"} <code dir="ltr">{importColumns.join(",")}</code>.{" "}
          {ar
            ? "اسم واحد على الأقل (بالعربية أو الإنجليزية) واللجنة مطلوبة. اللجنة: media أو relations أو activities."
            : "One name (Arabic or English) and the committee are required. Committee: media, relations or activities."}
        </p>
        {!superAdmin && (
          <p role="note" className="font-bold">
            {ar
              ? "عمود واتساب سيُتجاهل: يحفظه المشرف العام فقط."
              : "The WhatsApp column will be skipped: only super admins save it."}
          </p>
        )}
        <Input
          type="file"
          accept=".csv,text/csv"
          aria-label={ar ? "ملف CSV" : "CSV file"}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void preview(file);
          }}
        />
        {rows.length > 0 && (
          <>
            <ul className="max-h-80 space-y-1 overflow-auto">
              {rows.map((row) => (
                <li
                  key={row.line}
                  className={row.errors.length ? "text-destructive" : "text-muted-foreground"}
                >
                  {ar ? "سطر" : "Line"} {row.line}:{" "}
                  {pick(ar ? "ar" : "en", row.member.title, row.member.title_en)}
                  {row.errors.length > 0 &&
                    " — " + row.errors.map((e) => importErrorLabels[e][ar ? 0 : 1]).join("، ")}
                </li>
              ))}
            </ul>
            <p>
              {ar
                ? `${valid.length} صالح، ${rows.length - valid.length} فيه أخطاء ولن يُحفظ.`
                : `${valid.length} valid, ${rows.length - valid.length} with errors will be skipped.`}
            </p>
            <BrandButton size="sm" disabled={busy || valid.length === 0} onClick={confirm}>
              {ar ? `استيراد ${valid.length} عضو` : `Import ${valid.length} members`}
            </BrandButton>
          </>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  );
}
