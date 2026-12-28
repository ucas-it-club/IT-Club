import Papa from "papaparse";
import { committees, type CommitteeList } from "./model.ts";

export const importColumns = [
  "name_ar",
  "name_en",
  "committee",
  "role_ar",
  "role_en",
  "email",
  "whatsapp",
  "student_id",
] as const;
export type ImportRecord = Partial<Record<(typeof importColumns)[number] | "role", string>>;

export type ImportError =
  | "name"
  | "name_ar"
  | "name_en"
  | "committee"
  | "committee_access"
  | "email"
  | "whatsapp"
  | "student_id"
  | "duplicate_file"
  | "duplicate_existing";

export const importErrorLabels: Record<ImportError, [string, string]> = {
  name: ["الاسم مطلوب بإحدى اللغتين", "A name is required in Arabic or English"],
  name_ar: ["الاسم بالعربية من 2 إلى 200 حرف", "Arabic name must be 2 to 200 characters"],
  name_en: ["الاسم بالإنجليزية من 2 إلى 200 حرف", "English name must be 2 to 200 characters"],
  committee: ["لجنة غير معروفة", "Unknown committee"],
  committee_access: [
    "لا يمكنك إضافة أعضاء لهذه اللجنة",
    "You cannot add members to this committee",
  ],
  email: ["البريد الإلكتروني غير صالح", "Invalid email"],
  whatsapp: ["رقم واتساب غير صالح", "Invalid WhatsApp number"],
  student_id: [
    "الرقم الجامعي يجب أن يكون 9 أرقام ويبدأ بـ 1 أو 2",
    "Student ID must be 9 digits starting with 1 or 2",
  ],
  duplicate_file: ["مكرر في الملف", "Duplicate in this file"],
  duplicate_existing: [
    "عضو موجود مسبقًا بنفس الرقم الجامعي أو البريد",
    "A member with this student ID or email already exists",
  ],
};

export type ImportMember = {
  title: string;
  title_en: string;
  committee: string;
  role: string;
  role_en: string;
  email: string;
  whatsapp: string;
  student_id: string;
};

export type ImportRow = { line: number; errors: ImportError[]; member: ImportMember };

export function parseMemberCsv(text: string) {
  const parsed = Papa.parse<ImportRecord>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (name) => name.trim().toLowerCase(),
  });
  const headers = parsed.meta.fields ?? [];
  return {
    records: parsed.data,
    missing: [
      ...(headers.includes("name_ar") || headers.includes("name_en") ? [] : ["name_ar / name_en"]),
      ...(headers.includes("committee") ? [] : ["committee"]),
    ],
  };
}

export const committeeKey = (value: string, names: CommitteeList = []) => {
  const wanted = value.trim().toLowerCase();
  return [...names, ...committees].find((row) =>
    row.some((name) => name.toLowerCase() === wanted),
  )?.[0];
};
const nameOk = (name: string) => name.length >= 2 && name.length <= 200;
const emailOk = (email: string) => email.length <= 254 && /^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(email);
const whatsappOk = (phone: string) => /^[+]?[0-9 ]{7,20}$/.test(phone);
const studentIdOk = (id: string) => /^[12]\d{8}$/.test(id);

export function checkImport(
  records: ImportRecord[],
  options: {
    existing: { student_id?: string | null; email?: string | null }[];
    canManage: (committee: string) => boolean;
    whatsapp: boolean;
    committees?: CommitteeList;
  },
): ImportRow[] {
  const takenIds = new Set(options.existing.map((m) => m.student_id?.trim()).filter(Boolean));
  const takenEmails = new Set(
    options.existing.map((m) => m.email?.trim().toLowerCase()).filter(Boolean),
  );
  const fileIds = new Set<string>();
  const fileEmails = new Set<string>();

  return records.map((record, index) => {
    const value = (key: keyof ImportRecord) => record[key]?.trim() ?? "";
    const committee = committeeKey(value("committee"), options.committees);
    const member: ImportMember = {
      title: value("name_ar"),
      title_en: value("name_en"),
      committee: committee ?? value("committee"),
      role: value("role_ar") || value("role"),
      role_en: value("role_en"),
      email: value("email"),
      whatsapp: options.whatsapp ? value("whatsapp") : "",
      student_id: value("student_id"),
    };
    const errors: ImportError[] = [];
    if (!member.title && !member.title_en) errors.push("name");
    if (member.title && !nameOk(member.title)) errors.push("name_ar");
    if (member.title_en && !nameOk(member.title_en)) errors.push("name_en");
    if (!committee) errors.push("committee");
    else if (!options.canManage(committee)) errors.push("committee_access");
    if (member.email && !emailOk(member.email)) errors.push("email");
    if (member.whatsapp && !whatsappOk(member.whatsapp)) errors.push("whatsapp");
    if (member.student_id && !studentIdOk(member.student_id)) errors.push("student_id");

    const email = member.email.toLowerCase();
    const id = member.student_id;
    if ((id && takenIds.has(id)) || (email && takenEmails.has(email)))
      errors.push("duplicate_existing");
    else if ((id && fileIds.has(id)) || (email && fileEmails.has(email)))
      errors.push("duplicate_file");
    if (errors.length === 0) {
      if (id) fileIds.add(id);
      if (email) fileEmails.add(email);
    }

    return { line: index + 2, errors, member };
  });
}
