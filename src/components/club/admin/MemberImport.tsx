import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { BrandButton } from "../BrandButton";
import { isSuperAdmin } from "@/lib/club/admin-access";
import {
  parseUpdateCsv,
  parseUpdateSheet,
  planImport,
  updateColumns,
  type PlannedRow,
} from "@/lib/club/member-update";
import {
  importMembers,
  loadImportState,
  memberRecordsKey,
  memberSkillsKey,
} from "@/lib/club/supabase";
import { clubPublicKey } from "@/lib/club/public-api";
import { useClub } from "../club-context";

export function ImportPreview({ ar, rows }: { ar: boolean; rows: PlannedRow[] }) {
  const t = (pair: readonly [string, string]) => pair[ar ? 0 : 1];
  const count = (status: PlannedRow["status"]) => rows.filter((r) => r.status === status).length;
  const labels = {
    new: ["جديد", "New"],
    update: ["تعديل", "Update"],
    rejected: ["مرفوض", "Rejected"],
  } as const;

  return (
    <>
      <p>
        {ar
          ? `${count("new")} جديد، ${count("update")} تعديل، ${count("same")} بلا تغيير، ${count("rejected")} مرفوض ولن يُحفظ.`
          : `${count("new")} new, ${count("update")} changed, ${count("same")} unchanged, ${count("rejected")} rejected and skipped.`}
      </p>
      <ul className="max-h-80 space-y-2 overflow-auto">
        {rows.map(
          (row) =>
            row.status !== "same" && (
              <li
                key={row.line}
                className={row.status === "rejected" ? "text-destructive" : "text-muted-foreground"}
              >
                <strong>{t(labels[row.status])}</strong> · {ar ? "سطر" : "Line"} {row.line}:{" "}
                <bdi>{row.name}</bdi>
                {row.status === "rejected" ? (
                  <> — {row.errors.map(t).join("، ")}</>
                ) : (
                  <ul className="ms-4">
                    {row.changes.map((change) => (
                      <li key={change.field} className="break-words">
                        <code dir="ltr">{change.field}</code>:{" "}
                        {change.from && (
                          <>
                            <del>
                              <bdi>{change.from}</bdi>
                            </del>{" "}
                          </>
                        )}
                        <bdi>{change.to}</bdi>
                      </li>
                    ))}
                    {row.replacesTitle && (
                      <li>
                        {ar
                          ? "تغيير المنصب يستبدل مسمّى البطاقة."
                          : "The position change replaces the card title."}
                      </li>
                    )}
                  </ul>
                )}
              </li>
            ),
        )}
      </ul>
    </>
  );
}

export function MemberImport({ ar, role }: { ar: boolean; role: string }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<PlannedRow[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { committees } = useClub();
  const superAdmin = isSuperAdmin(role);
  const saved = rows.filter((row) => row.status === "new" || row.status === "update");

  async function preview(file: File) {
    setRows([]);
    setMessage("");
    try {
      const text = await file.text();
      const excel = text.startsWith("PK");
      if (!excel && text.includes("\u{FFFD}")) {
        setMessage(
          ar
            ? "تعذّرت قراءة الملف. احفظه بصيغة .xlsx أو CSV UTF-8 ثم ارفعه."
            : "The file cannot be read. Save it as .xlsx or CSV UTF-8, then upload it.",
        );
        return;
      }
      let parsed;
      if (excel) {
        const { readSheet } = await import("read-excel-file/browser");
        const sheet = await readSheet(file).catch(() => null);
        if (!sheet) {
          setMessage(
            ar
              ? "ملف Excel تالف أو ليس بصيغة .xlsx."
              : "The Excel file is damaged or is not an .xlsx workbook.",
          );
          return;
        }
        parsed = parseUpdateSheet(sheet);
      } else parsed = parseUpdateCsv(text);
      const { records, missing, ignored, brokenQuotes } = parsed;
      if (brokenQuotes) {
        setMessage(
          ar
            ? 'علامة اقتباس (") غير مغلقة أو في غير مكانها، فلا يمكن تحديد الأسطر. صحّح الملف ثم ارفعه.'
            : 'A quotation mark (") is unclosed or misplaced, so rows cannot be told apart. Fix the file, then upload it.',
        );
        return;
      }
      if (missing.length) {
        setMessage((ar ? "أعمدة ناقصة: " : "Missing columns: ") + missing.join(", "));
        return;
      }
      if (ignored.length)
        setMessage((ar ? "أعمدة لن تُقرأ: " : "Columns that are not read: ") + ignored.join(", "));
      setRows(planImport(records, await loadImportState(superAdmin), { role, committees }));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }

  async function confirm() {
    setBusy(true);
    try {
      await importMembers(saved.map((row) => row.patch));
      const stale = [
        clubPublicKey,
        memberRecordsKey,
        memberSkillsKey,
        ["member-private"],
        ["member-history"],
      ];
      await Promise.all(stale.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      const added = saved.filter((row) => row.status === "new").length;
      setMessage(
        ar
          ? `أضيف ${added} وعُدّل ${saved.length - added}. الأعضاء الجدد مخفيون من صفحة الفريق حتى تفعّل الإظهار.`
          : `Added ${added} and updated ${saved.length - added}. New members stay off the team page until switched on.`,
      );
      setRows([]);
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      const moved = /import_position_changed (\S+)/.exec(text)?.[1];
      if (moved) setRows([]);
      setMessage(
        !moved
          ? text
          : ar
            ? `تغيّر منصب العضو ${moved} بعد المعاينة ولم يُحفظ شيء. اختر الملف من جديد.`
            : `The position of member ${moved} changed after the preview. Nothing was saved. Choose the file again.`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mb-6 rounded-2xl border border-border p-5">
      <summary className="cursor-pointer font-bold">
        {ar ? "استيراد أعضاء من ملف CSV أو Excel" : "Import members from CSV or Excel"}
      </summary>
      <div className="mt-4 space-y-3 text-sm">
        <p className="text-muted-foreground">
          {ar ? "الأعمدة:" : "Columns:"}{" "}
          <code dir="ltr" className="break-all">
            {updateColumns.join(",")}
          </code>
          .{" "}
          {ar
            ? "الرقم الجامعي مطلوب. العضو الموجود يتغير في الخانات المعبّأة فقط، والخانة الفارغة لا تمسح شيئًا. العضو الجديد يحتاج اسمًا ولجنة. المهارات: اسم:basic أو good أو expert مفصولة بـ ;"
            : "student_id is required. An existing member changes only in the cells you fill; an empty cell erases nothing. A new member needs a name and a committee. Skills: name:basic, good or expert, separated by ;"}{" "}
          {ar
            ? "في Excel تُقرأ الورقة الأولى فقط. نسّق عمود whatsapp كنص حتى لا يضيع الصفر أو + في أوله."
            : "From Excel, only the first sheet is read. Format the whatsapp column as Text, or a leading 0 or + is lost."}
        </p>
        {!superAdmin && (
          <p role="note" className="font-bold">
            {ar
              ? "أعمدة واتساب ومقاس القميص والمعدات والملاحظات ستُتجاهل: يحفظها المشرف العام فقط."
              : "The whatsapp, shirt_size, equipment and notes columns will be skipped: only super admins save them."}
          </p>
        )}
        <Input
          type="file"
          accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label={ar ? "ملف CSV أو Excel" : "CSV or Excel file"}
          onClick={(event) => {
            event.currentTarget.value = "";
          }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void preview(file);
          }}
        />
        {rows.length > 0 && (
          <>
            <ImportPreview ar={ar} rows={rows} />
            {saved.length > 500 && (
              <p role="alert" className="text-destructive">
                {ar
                  ? "الحد 500 عضو في المرة. قسّم الملف."
                  : "The limit is 500 members at once. Split the file."}
              </p>
            )}
            <BrandButton
              size="sm"
              disabled={busy || saved.length === 0 || saved.length > 500}
              onClick={confirm}
            >
              {ar ? `حفظ ${saved.length} عضو` : `Save ${saved.length} members`}
            </BrandButton>
          </>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  );
}
