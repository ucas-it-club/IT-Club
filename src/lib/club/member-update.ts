import Papa from "papaparse";
import { canManageMember, isSuperAdmin } from "./admin-access.ts";
import { committeeKey, importErrorLabels } from "./member-import.ts";
import {
  hasNoCommittee,
  isBoardPosition,
  memberStatuses,
  positions,
  type CommitteeList,
  type Position,
} from "./model.ts";
import { levelLabels, skillLevels, type Skill, type SkillLevel } from "./skills.ts";

type Text = [ar: string, en: string];
type Parse = (value: string) => string | null;

const length =
  (min: number, max: number): Parse =>
  (v) =>
    v.length >= min && v.length <= max ? v : null;
const oneOf =
  (options: Record<string, readonly string[]>): Parse =>
  (v) => {
    const wanted = v.toLowerCase();
    return (
      Object.entries(options).find(([key, names]) =>
        [key, ...names].some((name) => name.toLowerCase() === wanted),
      )?.[0] ?? null
    );
  };
const url: Parse = (v) => (v.startsWith("https://") && v.length <= 500 ? v : null);
const date: Parse = (v) =>
  /^\d{4}-\d\d-\d\d$/.test(v) && new Date(v + "T00:00:00Z").toJSON()?.startsWith(v) ? v : null;

const fields: Record<string, [string, Parse]> = {
  name_ar: ["title", length(2, 200)],
  name_en: ["title_en", length(2, 200)],
  role_ar: ["role", length(1, 200)],
  role_en: ["role_en", length(1, 200)],
  email: ["email", (v) => (v.length <= 254 && /^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(v) ? v : null)],
  status: [
    "member_status",
    oneOf(
      Object.fromEntries(
        memberStatuses.map((s) => [
          s,
          [{ active: "نشط", inactive: "غير نشط", alumni: "خريج", withdrawn: "منسحب" }[s]],
        ]),
      ),
    ),
  ],
  bio_ar: ["description", length(2, 20000)],
  bio_en: ["description_en", length(2, 20000)],
  certificate_name_en: ["certificate_name_en", length(2, 200)],
  campus: ["campus_branch", oneOf({ male: ["طلاب"], female: ["طالبات"] })],
  major: ["major", length(2, 200)],
  graduation_year: ["graduation_year", (v) => (/^(20\d\d|2100)$/.test(v) ? v : null)],
  joined_on: ["joined_on", date],
  github_url: ["github_url", url],
  linkedin_url: ["linkedin_url", url],
  behance_url: ["behance_url", url],
  software: ["software", length(1, 1000)],
};
const privateFields: Record<string, [string, Parse]> = {
  whatsapp: ["whatsapp", (v) => (/^[+]?[0-9 ]{7,20}$/.test(v) ? v : null)],
  shirt_size: [
    "shirt_size",
    (v) => (/^(XS|S|M|L|XL|XXL|XXXL)$/.test(v.toUpperCase()) ? v.toUpperCase() : null),
  ],
  equipment: ["equipment", length(1, 1000)],
  notes: ["notes", length(1, 5000)],
};

export const updateColumns = [
  "student_id",
  "committee",
  "position",
  ...Object.keys(fields),
  ...Object.keys(privateFields),
  "skills",
];
const misaligned = "__misaligned";
const wrongCellCount: Text = [
  "عدد خانات السطر لا يطابق الأعمدة",
  "The row has a different number of cells than the header",
];

export function parseUpdateSheet(rows: readonly (readonly unknown[])[]) {
  const cells = rows.map((row) =>
    row.map((cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : (cell ?? ""))),
  );
  return parseUpdateCsv(Papa.unparse(cells), ",");
}

export function parseUpdateCsv(text: string, delimiter = "") {
  const parsed = Papa.parse<Record<string, string>>(text, {
    delimiter,
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (name) => {
      const header = name.trim().toLowerCase();
      return header === "role" ? "role_ar" : header;
    },
  });
  const headers = parsed.meta.fields ?? [];
  for (const { type, row } of parsed.errors)
    if (type === "FieldMismatch" && row !== undefined && parsed.data[row])
      parsed.data[row][misaligned] = "yes";
  return {
    records: parsed.data,
    brokenQuotes: parsed.errors.some((error) => error.type === "Quotes"),
    missing: headers.includes("student_id") ? [] : ["student_id"],
    ignored: headers.filter((header) => !updateColumns.includes(header)),
  };
}

export type CurrentMember = {
  id: string;
  student_id: string | null;
  committee: string | null;
  is_founder: boolean;
  [column: string]: string | number | boolean | null;
};
export type ImportState = {
  members: CurrentMember[];
  private: ({ member_id: string } & Record<string, string | null>)[];
  roles: { member_id: string; committee: string | null; position: Position }[];
  skills: Skill[];
  levels: { member_id: string; skill_id: string; level: SkillLevel }[];
};

export type MemberPatch = Record<string, unknown>;
export type Change = { field: string; from: string; to: string };
export type PlannedRow = {
  line: number;
  name: string;
  status: "new" | "update" | "same" | "rejected";
  errors: Text[];
  changes: Change[];
  replacesTitle: boolean;
  patch: MemberPatch;
};

const invalid = (field: string): Text => [`قيمة غير صالحة: ${field}`, `Invalid value: ${field}`];
const noAccess: Text = ["لا يمكنك تعديل هذا العضو", "You cannot manage this member"];
const needPosition: Text = [
  "حدّد المنصب (position): للعضو منصب لا يُستبدل بتغيير اللجنة وحدها",
  "Fill in position: this member holds one that a committee alone would replace",
];
const needCommittee: Text = ["هذا المنصب يحتاج لجنة", "This position needs a committee"];
const emailTaken: Text = [
  "البريد لعضو آخر. إن كان نفس الشخص فأضف رقمه الجامعي إلى سجله أولًا",
  "Another member has this email. If it is the same person, add the student ID to their record first",
];
const positionNames = Object.fromEntries(positions.map(([id, ar, en]) => [id, [ar, en]]));
const levelNames = Object.fromEntries(skillLevels.map((level) => [level, levelLabels[level]]));

export function planImport(
  records: Record<string, string>[],
  state: ImportState,
  options: { role: string; committees?: CommitteeList },
): PlannedRow[] {
  const superAdmin = isSuperAdmin(options.role);
  const byId = new Map(state.members.map((m) => [m.student_id, m]));
  const byEmail = new Map(
    state.members.flatMap((m) => (m["email"] ? [[String(m["email"]).toLowerCase(), m]] : [])),
  );
  const fileIds = new Set<string>();
  const fileEmails = new Set<string>();
  const allowed = (committee: string | null, isFounder: boolean) =>
    canManageMember(options.role, { committee: committee ?? "", isFounder });

  return records.map((record, index) => {
    const value = (key: string) => record[key]?.trim() ?? "";
    const id = value("student_id");
    const member = byId.get(id);
    const errors: Text[] = [];
    const changes: Change[] = [];
    const patch: MemberPatch = { student_id: id };
    if (member) patch["id"] = member.id;

    if (record[misaligned]) errors.push(wrongCellCount);
    if (!/^[12]\d{8}$/.test(id)) errors.push(importErrorLabels.student_id);
    else if (fileIds.has(id)) errors.push(importErrorLabels.duplicate_file);

    const set = (
      header: string,
      [column, parse]: [string, Parse],
      current: Record<string, unknown>,
    ) => {
      const raw = value(header);
      if (!raw) return;
      const next = parse(raw);
      if (next === null) return void errors.push(invalid(header));
      const from = String(current[column] ?? "");
      if (column === "email" ? from.toLowerCase() === next.toLowerCase() : from === next) return;
      patch[column] = next;
      changes.push({ field: header, from, to: next });
    };
    for (const [header, field] of Object.entries(fields)) set(header, field, member ?? {});
    if (superAdmin) {
      const current = state.private.find((row) => row.member_id === member?.id) ?? {};
      for (const [header, field] of Object.entries(privateFields)) set(header, field, current);
    }

    const email = value("email").toLowerCase();
    const owner = byEmail.get(email);
    if (owner && owner !== member) errors.push(emailTaken);
    else if (email && fileEmails.has(email)) errors.push(importErrorLabels.duplicate_file);

    const onBoard = !!member && (member.is_founder || member.committee === "administrative");
    const open = state.roles.find((row) => row.member_id === member?.id);
    const committee = value("committee")
      ? committeeKey(value("committee"), options.committees)
      : undefined;
    if (value("committee") && !committee) errors.push(importErrorLabels.committee);
    const position = value("position")
      ? (oneOf(positionNames)(value("position")) as Position | null)
      : undefined;
    if (position === null) errors.push(invalid("position"));

    let next: { position: Position; committee: string | null } | undefined;
    if (position) {
      const unit = hasNoCommittee(position) ? null : (committee ?? open?.committee ?? null);
      if (!unit && !hasNoCommittee(position)) errors.push(needCommittee);
      else next = { position, committee: unit };
    } else if (committee && open?.committee !== committee) {
      if (member && (open ? open.position !== "member" : onBoard)) errors.push(needPosition);
      else next = { position: "member", committee };
    }
    if (next && open?.position === next.position && open.committee === next.committee)
      next = undefined;

    const board = next ? isBoardPosition(next.position) : onBoard;
    if (next) {
      if (next.committee !== (open?.committee ?? null))
        changes.push({
          field: "committee",
          from: open?.committee ?? member?.committee ?? "",
          to: next.committee ?? "—",
        });
      if (next.position !== open?.position)
        changes.push({ field: "position", from: open?.position ?? "", to: next.position });
    }

    if (member && next) {
      for (const header of ["role_ar", "role_en"]) {
        const column = fields[header]![0];
        const from = String(member[column] ?? "");
        const typed = value(header);
        if (typed) patch[column] = typed;
        else if (from)
          changes.push({
            field: header,
            from,
            to: next.position === "member" ? "—" : "من المنصب · set by the position",
          });
      }
    }

    const skills: { skill_id: string; level: SkillLevel }[] = [];
    const listed = new Set<string>();
    for (const part of value("skills").split(/[;,،؛]/)) {
      if (!part.trim()) continue;
      const [name = "", wanted = ""] = part.split(":").map((piece) => piece.trim().toLowerCase());
      const skill = state.skills.find((s) =>
        [s.name, s.name_en].some((n) => n && n.trim().toLowerCase() === name),
      );
      const current = state.levels.find(
        (l) => l.member_id === member?.id && l.skill_id === skill?.id,
      )?.level;
      const level = wanted
        ? (oneOf(levelNames)(wanted) as SkillLevel | null)
        : (current ?? "basic");
      const repeated = !!skill && listed.has(skill.id);
      if (skill) listed.add(skill.id);
      if (!skill || !level || repeated) errors.push(invalid(`skills (${part.trim()})`));
      else if (level !== current) {
        skills.push({ skill_id: skill.id, level });
        changes.push({
          field: `skills: ${skill.name_en || skill.name}`,
          from: current ?? "",
          to: level,
        });
      }
    }
    if (skills.length) patch["skills"] = skills;

    if (next) {
      if (member) {
        patch["from_position"] = open?.position ?? null;
        patch["from_committee"] = open?.committee ?? null;
      }
      patch["position"] = next.position;
      patch["position_committee"] = next.committee;
    }
    const unit = board ? "administrative" : (next?.committee ?? member?.committee ?? "");
    if (!member) {
      if (!value("name_ar") && !value("name_en")) errors.push(importErrorLabels.name);
      if (!next && !value("committee")) errors.push(importErrorLabels.committee);
      if (next) {
        patch["committee"] = next.committee;
        if (next.position === "member") {
          delete patch["position"];
          delete patch["position_committee"];
        }
      }
      if (!errors.length && !allowed(unit, board)) errors.push(importErrorLabels.committee_access);
    } else if (
      changes.length &&
      !errors.length &&
      !(allowed(member.committee, member.is_founder) && allowed(unit, board))
    )
      errors.push(noAccess);

    if (!errors.length) {
      fileIds.add(id);
      if (email) fileEmails.add(email);
    }

    return {
      line: index + 2,
      name:
        value("name_ar") ||
        value("name_en") ||
        String(member?.["title"] ?? member?.["title_en"] ?? id),
      status: errors.length ? "rejected" : !member ? "new" : changes.length ? "update" : "same",
      errors,
      changes,
      replacesTitle: !!member && !!next && !(value("role_ar") && value("role_en")),
      patch,
    };
  });
}
