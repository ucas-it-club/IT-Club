import { useState, type KeyboardEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { canManageAllMembers, canManageMember } from "@/lib/club/admin-access";
import { adminPolling } from "@/lib/club/admin-queries";
import {
  loadMemberHistory,
  memberHistoryKey,
  saveHistoryRow,
  type HistoryRow,
} from "@/lib/club/member-history";
import { hasNoCommittee, isBoardPosition, positions, type Position } from "@/lib/club/model";
import { clubPublicKey } from "@/lib/club/public-api";
import { BrandButton } from "../BrandButton";
import { useClub } from "../club-context";

type Draft = Omit<HistoryRow, "id" | "member_id"> & { id?: string };

const today = () => new Date().toLocaleDateString("en-CA");

export function MemberHistory({
  ar,
  memberId,
  memberRole,
}: {
  ar: boolean;
  memberId: string;
  memberRole: string;
}) {
  const t = (arabic: string, english: string) => (ar ? arabic : english);
  const { committees } = useClub();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...adminPolling,
    queryKey: memberHistoryKey(memberId),
    queryFn: () => loadMemberHistory(memberId),
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const allowedCommittees = committees.filter(([id]) =>
    canManageMember(memberRole, { committee: id }),
  );
  const allowedPositions = positions.filter(
    ([key]) => canManageAllMembers(memberRole) || !isBoardPosition(key),
  );
  const canEdit = (row: HistoryRow) =>
    row.kind === "development" ||
    canManageAllMembers(memberRole) ||
    (!isBoardPosition(row.position!) &&
      canManageMember(memberRole, { committee: row.committee ?? "" }));
  const blank = (): Draft => ({
    kind: "role",
    committee: allowedCommittees[0]?.[0] ?? null,
    position: "member",
    from_date: today(),
    to_date: null,
  });
  const describe = (row: HistoryRow) => {
    if (row.kind === "development") return t("فريق التطوير", "Development team");
    const position = positions.find(([key]) => key === row.position);
    const committee = committees.find(([id]) => id === row.committee);
    return [position?.[ar ? 1 : 2], committee?.[ar ? 1 : 2]].filter(Boolean).join(" · ");
  };

  async function save(row: Draft) {
    const role = row.kind === "role";
    const position = role ? row.position : null;
    const committee = position && !hasNoCommittee(position) ? row.committee : null;
    const end = row.to_date || null;
    if (!row.id && !row.from_date)
      return setError(t("تاريخ البداية مطلوب.", "Enter a start date."));
    if ((row.from_date ?? "") > today() || (end ?? "") > today())
      return setError(t("لا يمكن اختيار تاريخ في المستقبل.", "Dates cannot be in the future."));
    if (end && row.from_date && end < row.from_date)
      return setError(t("تاريخ النهاية قبل البداية.", "The end date is before the start date."));
    setBusy(true);
    setError("");
    try {
      await saveHistoryRow({
        ...(row.id ? { id: row.id } : {}),
        member_id: memberId,
        kind: row.kind,
        committee,
        position,
        from_date: row.from_date || null,
        to_date: end,
      });
      setDraft(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: memberHistoryKey(memberId) }),
        queryClient.invalidateQueries({ queryKey: clubPublicKey }),
      ]);
    } catch {
      setError(
        t(
          "لم يُحفظ. تحقق من الصلاحية ومن عدم وجود سطر مفتوح آخر.",
          "Not saved. Check your access, and that no other row of this kind is open.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  const stopEnter = (event: KeyboardEvent) => {
    if (event.key === "Enter") event.preventDefault();
  };

  const select = (
    label: string,
    value: string,
    options: readonly (readonly [string, string, string])[],
    onChange: (value: string) => void,
  ) => (
    <label className="block text-sm font-bold">
      <span className="mb-2 block">{label}</span>
      <Select dir={ar ? "rtl" : "ltr"} value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent dir={ar ? "rtl" : "ltr"}>
          <SelectGroup>
            {options.map(([key, arabic, english]) => (
              <SelectItem key={key} value={key}>
                {t(arabic, english)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </label>
  );

  const date = (label: string, key: "from_date" | "to_date", row: Draft) => (
    <label className="block text-sm font-bold">
      <span className="mb-2 block">{label}</span>
      <Input
        type="date"
        max={today()}
        value={row[key] ?? ""}
        onKeyDown={stopEnter}
        onChange={(event) => setDraft({ ...row, [key]: event.target.value || null })}
      />
    </label>
  );

  return (
    <fieldset
      className="space-y-4 rounded-2xl border border-border p-5"
      onChange={(event) => event.stopPropagation()}
    >
      <legend className="px-2 font-bold">
        {t("اللجنة والمنصب وفريق التطوير", "Committee, position and Development team")}
      </legend>
      <p className="text-sm text-muted-foreground">
        {t(
          "تُحفظ هذه السطور فورًا. السطر المفتوح هو الحالي، وإضافة سطر مفتوح تنهي السابق.",
          "These rows save at once. The open row is the current one; adding an open row ends the previous one.",
        )}
      </p>
      {query.error ? (
        <p role="alert" className="text-sm text-destructive">
          {t("تعذّر تحميل السجل.", "Could not load the history.")}
        </p>
      ) : !query.data ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("جارٍ التحميل…", "Loading…")}
        </p>
      ) : (
        <ul className="space-y-2">
          {query.data.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-bold">{describe(row)}</span>
              <span className="text-muted-foreground" dir="ltr">
                {row.from_date ?? "?"} → {row.to_date ?? t("الآن", "now")}
              </span>
              {canEdit(row) && (
                <span className="ms-auto flex gap-2">
                  <BrandButton
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`${t("تعديل", "Edit")} ${describe(row)}`}
                    onClick={() => setDraft(row)}
                  >
                    {t("تعديل", "Edit")}
                  </BrandButton>
                  {!row.to_date &&
                    (row.kind === "development" || canManageAllMembers(memberRole)) && (
                      <BrandButton
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        aria-label={`${t("إنهاء", "End")} ${describe(row)}`}
                        onClick={() => {
                          const from = row.from_date ?? "";
                          void save({ ...row, to_date: from > today() ? from : today() });
                        }}
                      >
                        {t("إنهاء", "End")}
                      </BrandButton>
                    )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {draft ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="historyDraft" value="open" />
          {!draft.id &&
            select(
              t("النوع", "Type"),
              draft.kind,
              [
                ["role", "لجنة ومنصب", "Committee and position"],
                ["development", "فريق التطوير", "Development team"],
              ],
              (kind) => setDraft({ ...draft, kind: kind as Draft["kind"] }),
            )}
          {draft.kind === "role" &&
            select(t("المنصب", "Position"), draft.position ?? "member", allowedPositions, (key) =>
              setDraft({
                ...draft,
                position: key as Position,
                committee: draft.committee ?? allowedCommittees[0]?.[0] ?? null,
              }),
            )}
          {draft.kind === "role" &&
            !hasNoCommittee(draft.position ?? "member") &&
            select(t("اللجنة", "Committee"), draft.committee ?? "", allowedCommittees, (id) =>
              setDraft({ ...draft, committee: id }),
            )}
          {date(t("من تاريخ", "From"), "from_date", draft)}
          {date(t("إلى تاريخ (اتركه فارغًا للحالي)", "To (blank while current)"), "to_date", draft)}
          <div className="flex gap-2 sm:col-span-2">
            <BrandButton type="button" size="sm" disabled={busy} onClick={() => void save(draft)}>
              {t("حفظ السطر", "Save row")}
            </BrandButton>
            <BrandButton type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
              {t("إلغاء", "Cancel")}
            </BrandButton>
          </div>
        </div>
      ) : (
        <BrandButton type="button" variant="outline" size="sm" onClick={() => setDraft(blank())}>
          {t("إضافة سطر", "Add row")}
        </BrandButton>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
