import { canManageAllMembers, canManageMember, isSuperAdmin } from "@/lib/club/admin-access";
import { MemberPrivateFields } from "./MemberPrivateFields";
import { MemberSkillsFields } from "./MemberSkills";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from "@/components/ui/select";
import { MemberProfileFields } from "./MemberProfileFields";
import { useState } from "react";
import { membershipLength } from "@/lib/club/model";
import { MemberHistory } from "./MemberHistory";
import { useClub } from "../club-context";
import { EditorForm, type EditorProps } from "./EditorForm";
import type { ContentEditorField } from "./ContentFields";
import { saveMember } from "./member-save";

const memberFields: ContentEditorField[] = [
  { key: "githubUrl", ar: "رابط GitHub", en: "GitHub URL", type: "url" },
  { key: "linkedinUrl", ar: "رابط LinkedIn", en: "LinkedIn URL", type: "url" },
  { key: "behanceUrl", ar: "رابط Behance", en: "Behance URL", type: "url" },
  {
    key: "certificateName_en",
    ar: "الاسم الكامل بالإنجليزية (للشهادات)",
    en: "Full English name (for certificates)",
    type: "text",
  },
  { key: "major", ar: "التخصص", en: "Major", type: "text" },
];

export function MemberEditor({ memberRole, ...props }: EditorProps & { memberRole: string }) {
  const { lang, committees, data } = useClub();
  const saved = data.members.find((member) => member.id === props.item?.id);
  const item =
    props.item && saved
      ? {
          ...props.item,
          role: saved.role ?? "",
          role_en: saved.role_en ?? "",
          committee: saved.committee ?? "",
          isFounder: saved.isFounder ?? false,
        }
      : props.item;
  const ar = lang === "ar";
  const allowedCommittees = committees.filter(([key]) =>
    canManageMember(memberRole, { committee: key }),
  );
  const [picked, setCommittee] = useState<string>(allowedCommittees[0]?.[0] || "media");
  const committee = !item
    ? picked
    : item.isFounder || item.committee === "administrative"
      ? "administrative"
      : (item.committee ?? "");

  return (
    <EditorForm
      {...props}
      item={item}
      kind="members"
      extraFields={memberFields}
      clearMissing={[
        "displayOrder",
        "campusBranch",
        "graduationYear",
        "certificateName_en",
        "major",
        "joinedOn",
        "behanceUrl",
        "githubUrl",
        "linkedinUrl",
      ]}
      onSave={async (input) =>
        input.values["historyDraft"]
          ? ar
            ? "احفظ سطر اللجنة والمنصب المفتوح أو ألغه أولًا."
            : "Save or cancel the open committee and position row first."
          : saveMember(input, memberRole, committee, undefined, item)
      }
    >
      {(markDirty) => (
        <>
          <MemberProfileFields ar={ar} item={item} onDirty={markDirty} />
          {committee === "administrative" && (
            <label className="block">
              <span className="mb-2 block">
                {ar ? "ترتيب العرض في الهيئة الإدارية" : "Administrative board display order"}
              </span>
              <Input
                name="boardOrder"
                type="number"
                min={1}
                max={9999}
                step={1}
                defaultValue={item?.displayOrder ?? ""}
                placeholder="1"
              />
              <p className="mt-2 text-xs text-muted-foreground">
                {ar
                  ? "الرقم الأصغر أولًا: 1 ثم 2 ثم 3. اتركه فارغًا ليظهر بعد الأعضاء المرتّبين."
                  : "Lower numbers appear first: 1, 2, 3. Leave blank to appear after ranked members."}
              </p>
            </label>
          )}
          {item ? (
            <MemberHistory ar={ar} memberId={item.id} memberRole={memberRole} />
          ) : (
            <label className="block">
              <span className="mb-2 block">{ar ? "اللجنة" : "Committee"}</span>
              <Select
                dir={ar ? "rtl" : "ltr"}
                value={committee}
                onValueChange={(v) => {
                  setCommittee(v);
                  markDirty();
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir={ar ? "rtl" : "ltr"}>
                  <SelectGroup>
                    {canManageAllMembers(memberRole) && (
                      <SelectItem value="administrative">
                        {ar ? "الهيئة الإدارية" : "Administrative board"}
                      </SelectItem>
                    )}
                    {allowedCommittees.map(([key, a, en]) => (
                      <SelectItem key={key} value={key}>
                        {ar ? a : en}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block">{ar ? "حالة العضوية" : "Membership status"}</span>
              <Select
                dir={ar ? "rtl" : "ltr"}
                name="memberStatus"
                defaultValue={item?.memberStatus || "active"}
                onValueChange={() => markDirty()}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir={ar ? "rtl" : "ltr"}>
                  <SelectGroup>
                    {(
                      [
                        ["active", "نشط", "Active"],
                        ["inactive", "غير نشط", "Inactive"],
                        ["alumni", "خريج", "Alumni"],
                        ["withdrawn", "منسحب", "Withdrawn"],
                      ] as const
                    ).map(([key, a, en]) => (
                      <SelectItem key={key} value={key}>
                        {ar ? a : en}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
            <label className="block">
              <span className="mb-2 block">{ar ? "فرع الكلية" : "Campus branch"}</span>
              <Select
                dir={ar ? "rtl" : "ltr"}
                name="campusBranch"
                defaultValue={item?.campusBranch ?? "unset"}
                onValueChange={() => markDirty()}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir={ar ? "rtl" : "ltr"}>
                  <SelectGroup>
                    <SelectItem value="unset">{ar ? "غير محدد" : "Not set"}</SelectItem>
                    <SelectItem value="male">{ar ? "فرع الطلاب" : "Male branch"}</SelectItem>
                    <SelectItem value="female">{ar ? "فرع الطالبات" : "Female branch"}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
            <label className="block">
              <span className="mb-2 block">
                {ar ? "سنة التخرج المتوقعة" : "Expected graduation year"}
              </span>
              <Input
                name="graduationYear"
                type="number"
                min={2000}
                max={2100}
                step={1}
                defaultValue={item?.graduationYear ?? ""}
              />
            </label>
            <label className="block">
              <span className="mb-2 block">{ar ? "تاريخ الانضمام" : "Join date"}</span>
              <Input name="joinedOn" type="date" defaultValue={item?.joinedOn ?? ""} />
              <MembershipLength
                ar={ar}
                length={membershipLength(item?.joinedOn, new Date().toLocaleDateString("en-CA"))}
              />
            </label>
          </div>
          <MemberSkillsFields ar={ar} memberId={item?.id ?? ""} />
          {isSuperAdmin(memberRole) && <MemberPrivateFields ar={ar} memberId={item?.id ?? ""} />}
        </>
      )}
    </EditorForm>
  );
}
function MembershipLength({
  ar,
  length,
}: {
  ar: boolean;
  length: ReturnType<typeof membershipLength>;
}) {
  if (!length) return null;
  return (
    <span className="mt-2 block text-sm text-muted-foreground">
      {ar
        ? `مدة العضوية: ${length.years} سنة و${length.months} شهر`
        : `Member for ${length.years} years, ${length.months} months`}
    </span>
  );
}
