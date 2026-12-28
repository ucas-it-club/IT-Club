import { memberStatuses, type Content } from "@/lib/club/model";
import { canManageMember, isSuperAdmin } from "@/lib/club/admin-access";
import {
  memberPrivateFromForm,
  memberPrivateKey,
  memberSkillsKey,
  memberRecordsKey,
  saveMemberPrivate,
  saveMemberSkills,
} from "@/lib/club/supabase";
import { fromColumns, toColumns } from "@/lib/club/public-api";
import { memberSkillsFromForm } from "@/lib/club/skills";
import { addLinks, type SaveInput } from "./editor-save";

export function memberData({
  values,
  committee,
  ar,
  original,
}: Pick<SaveInput, "values" | "ar"> & {
  committee: string;
  original?: Content | null | undefined;
}) {
  const role = values["role"] || "";
  const role_en = values["role_en"] || "";
  const retitled =
    !original || role !== (original.role ?? "") || role_en !== (original.role_en ?? "");
  const data: Partial<Content> = {
    ...(retitled ? { role, role_en } : {}),
    profileEnabled: values["profileEnabled"] === "on",
    showOnTeam: values["showOnTeam"] === "on",
    ...(committee ? { committee } : {}),
    isFounder: committee === "administrative",
    memberStatus: memberStatuses.find((s) => s === values["memberStatus"]) ?? "active",
  };
  const branch = values["campusBranch"];
  if (branch === "male" || branch === "female") data.campusBranch = branch;
  for (const key of ["certificateName_en", "major", "joinedOn"] as const) {
    const text = values[key]?.trim();
    if (text) data[key] = text;
  }
  if (values["graduationYear"]?.trim()) {
    const year = Number(values["graduationYear"]);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return {
        error: ar
          ? "سنة التخرج المتوقعة يجب أن تكون بين 2000 و2100."
          : "Expected graduation year must be from 2000 to 2100.",
      };
    }
    data.graduationYear = year;
  }
  if (data.isFounder && values["boardOrder"]?.trim()) {
    const order = Number(values["boardOrder"]);
    if (!Number.isInteger(order) || order < 1 || order > 9999) {
      return {
        error: ar
          ? "ترتيب العرض يجب أن يكون رقمًا صحيحًا من 1 إلى 9999."
          : "Display order must be an integer from 1 to 9999.",
      };
    }
    data.displayOrder = order;
  }
  return { data };
}

export async function saveMember(
  input: SaveInput,
  memberRole: string,
  committee: string,
  api = { saveMemberPrivate, saveMemberSkills },
  original?: Content | null,
) {
  const { ar, values, value, queryClient, persist } = input;
  if (!canManageMember(memberRole, { committee, isFounder: committee === "administrative" }))
    return ar ? "ليس لديك صلاحية لإدارة هذه اللجنة." : "You cannot manage this committee.";
  const result = memberData({ ar, values, committee, original });
  if ("error" in result) return result.error;
  Object.assign(value, result.data);
  const problem = addLinks(input, ["githubUrl", "linkedinUrl", "behanceUrl"]);
  if (problem) return problem;
  try {
    const savedId = await persist(value);
    const row = toColumns("memberRecord", value) as Parameters<typeof fromColumns>[1];
    const record = fromColumns("memberRecord", row);
    queryClient.setQueryData<Record<string, Partial<Content>>>(memberRecordsKey, (old) => ({
      ...old,
      [savedId]: record as Partial<Content>,
    }));
    void queryClient.invalidateQueries({ queryKey: memberRecordsKey });
    const privateDetails = isSuperAdmin(memberRole) ? memberPrivateFromForm(values) : null;
    if (privateDetails) {
      await api.saveMemberPrivate(savedId, privateDetails);
      queryClient.setQueryData(memberPrivateKey(savedId), privateDetails);
    }
    const skills = memberSkillsFromForm(values);
    if (skills) {
      await api.saveMemberSkills(savedId, skills);
      void queryClient.invalidateQueries({ queryKey: memberSkillsKey });
    }

    return undefined;
  } catch (error) {
    if (error instanceof Error && error.message.includes("club_members_data_check"))
      return ar
        ? "قاعدة البيانات ترفض بيانات العضو. تأكد من تشغيل تحديث ترتيب الهيئة الإدارية في Supabase."
        : "The database rejected member data. Check that the board order migration has been applied in Supabase.";

    throw error;
  }
}
