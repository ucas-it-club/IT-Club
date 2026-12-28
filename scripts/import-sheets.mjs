import { readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import Papa from "papaparse";
import { committees } from "../src/lib/club/committee-forms.ts";
import { joinAnswers, joinQuestionId } from "../src/lib/club/join-form.ts";
import { committees as committeeNames, majors } from "../src/lib/club/model.ts";

const joinForm = "60000000-0000-4000-8000-000000000000";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const applyColumns = {
  why: "لماذا الانضمام",
  contribution: "المساهمة",
  skills: "المهارات",
  experience: "الخبرة",
  portfolio: "رابط الأعمال",
  leadership: "القيادة",
  hasExperience: "سبق المشاركة التطوعية",
  commitment: "الالتزام الأسبوعي",
  hours: "الساعات الأسبوعية",
  lateTask: "التأخر عن موعد التسليم",
  outsidePreference: "مهمة خارج مجال التفضيل",
  eventIdea: "فكرة الفعالية والفائدة",
  workshopPrep: "الاستعداد للورشة",
  initiative: "المبادرة عند ملاحظة نقص",
  teamIssue: "التعامل مع عدم التزام عضو",
  eventChange: "التعامل مع تغيير مفاجئ",
};
const currentHeader = [
  ...["معرّف الطلب", "التاريخ", "اللجنة", "الاسم الكامل", "الرقم الجامعي", "الواتساب"],
  ...["البريد الإلكتروني", "التخصص", "السنة الدراسية", "لماذا الانضمام", "المساهمة", "المهارات"],
  ...["المجالات", "الخبرة", "رابط الأعمال", "القيادة"],
  ...Object.values(applyColumns).slice(6),
];

const questions = committees.flatMap((c) => c.steps.flatMap((s) => [...s.questions]));
const radioOptions = (field) => questions.find((q) => q.name === field).options;
const roleOptions = questions
  .flatMap((q) => (q.name === "roles" ? q.options : []))
  .map((o) => o[1]);
const bare = (text) => text.replace(/[.\s]+$/, "");

function choice(field, value) {
  return radioOptions(field).find(([, label]) => bare(label) === bare(value))?.[0] ?? value;
}

function roles(cell) {
  const inner = roleOptions.filter((option) => option.includes("، "));
  let text = cell;
  inner.forEach((option, i) => (text = text.replace(bare(option), `#${i}`)));
  return text
    .split("، ")
    .filter(Boolean)
    .map((part) => {
      const found = /^#(\d+)\.?$/.exec(part);
      const value = found ? inner[found[1]] : part;
      return roleOptions.find((option) => bare(option) === bare(value)) ?? value;
    });
}

const phone = (value) => {
  const local = /^0?(5[69]\d{7})$/.exec(value);
  if (local) return `+970${local[1]}`;
  return /^[1-9]\d{7,15}$/.test(value) ? `+${value}` : value;
};
const realDate = (text) => {
  const day = text.slice(0, 10);
  return !Number.isNaN(Date.parse(text)) && new Date(day).toISOString().startsWith(day);
};
const committeeKey = (value) => committeeNames.find(([, name]) => name === value)?.[0] ?? value;

const known = {
  apply: [
    ...currentHeader,
    ...["التعهد", "التخصص والسنة الدراسية", "مساهمة المتقدم"],
    ...["التخصص المحدد", "السنة الدراسية المحددة"],
  ],
  short: [
    ...["معرّف الطلب", "التاريخ", "الاسم الكامل", "البريد الإلكتروني", "الهاتف"],
    ...["الرقم الجامعي", "التخصص", "اللجنة", "عرّفنا بنفسك"],
  ],
  event: [
    ...["معرّف الطلب", "التاريخ", "معرّف الفعالية", "اسم الفعالية", "الاسم الكامل"],
    ...["مقدمة الهاتف", "رقم الهاتف", "الالتزام بالحضور"],
  ],
};

function layout(header) {
  const has = (...names) => names.every((name) => header.includes(name));
  if (has("معرّف الطلب", "التاريخ", "معرّف الفعالية", "الاسم الكامل", "رقم الهاتف")) return "event";
  if (has("معرّف الطلب", "التاريخ", "اللجنة", "الرقم الجامعي", "الواتساب", "لماذا الانضمام"))
    return "apply";
  if (has("معرّف الطلب", "التاريخ", "اللجنة", "الرقم الجامعي", "الهاتف", "عرّفنا بنفسك"))
    return "short";
  return null;
}

function application(cell) {
  const [major, studyYear] = cell("التخصص والسنة الدراسية").split(" - ");
  const data = {
    committee: committeeKey(cell("اللجنة")),
    fullName: cell("الاسم الكامل"),
    studentId: cell("الرقم الجامعي"),
    whatsapp: phone(cell("الواتساب")),
    email: cell("البريد الإلكتروني"),
    major: cell("التخصص") || cell("التخصص المحدد") || major || "",
    studyYear: cell("السنة الدراسية") || cell("السنة الدراسية المحددة") || studyYear || "",
    roles: roles(cell("المجالات")),
  };
  for (const [field, column] of Object.entries(applyColumns)) data[field] = cell(column);
  data.contribution ||= cell("مساهمة المتقدم");
  data.hasExperience = { نعم: "yes", لا: "no" }[data.hasExperience] ?? data.hasExperience;
  for (const field of ["commitment", "hours"]) data[field] = choice(field, data[field]);
  return joinAnswers(data);
}

const shortApplication = (cell) =>
  joinAnswers({
    committee: committeeKey(cell("اللجنة")),
    fullName: cell("الاسم الكامل"),
    studentId: cell("الرقم الجامعي"),
    whatsapp: phone(cell("الهاتف")),
    email: cell("البريد الإلكتروني"),
    major: cell("التخصص"),
    why: cell("عرّفنا بنفسك"),
  });

export function readSheets(files) {
  const rows = [];
  const sheets = [];
  const errors = [];
  const warnings = [];
  const seen = new Set();
  const students = new Set();
  for (const { name, text } of files) {
    const [header = [], ...lines] = Papa.parse(text.replace(/^\u{FEFF}/u, ""), {
      skipEmptyLines: "greedy",
    }).data;
    const kind = layout(header);
    if (!kind) {
      errors.push(`${name}: unknown column headers`);
      continue;
    }
    const sheet = { name, rows: lines.length, repeated: 0 };
    sheets.push(sheet);
    lines.forEach((line, index) => {
      const at = `${name} row ${index + 2}`;
      const shifted = kind === "apply" && majors.includes(line[7]) && /^[1-4]$/.test(line[8] ?? "");
      const columns = shifted ? currentHeader : header;
      const cell = (column) => (line[columns.indexOf(column)] ?? "").replaceAll("\0", "").trim();
      const stray = line.findIndex((value, i) => value.trim() && !known[kind].includes(columns[i]));
      if (stray >= 0) return errors.push(`${at}: data in unknown column ${stray + 1}`);
      const id = cell("معرّف الطلب").toLowerCase();
      const created = cell("التاريخ");
      if (!uuid.test(id)) return errors.push(`${at}: the request id is missing or not a UUID`);
      if (
        !/^\d{4}-\d\d-\d\d( \d\d:\d\d|T\d\d:\d\d:\d\d(\.\d+)?Z)$/.test(created) ||
        !realDate(created)
      )
        return errors.push(`${at} (${id}): unreadable date`);
      if (seen.has(id)) {
        sheet.repeated += 1;
        return warnings.push(`${at}: request id ${id} appeared before, imported once`);
      }
      seen.add(id);
      const row = { sheet: sheets.length - 1, id, created };
      if (kind === "event") {
        const event = cell("معرّف الفعالية").toLowerCase();
        if (!uuid.test(event)) return errors.push(`${at} (${id}): the event id is not a UUID`);
        const number = cell("رقم الهاتف").replace(/^0/, "");
        const code = cell("مقدمة الهاتف").replace(/^\+/, "");
        if (number && !["970", "972"].includes(code))
          return errors.push(`${at} (${id}): the phone has no 970 or 972 country code`);
        rows.push({
          ...row,
          event,
          name: cell("الاسم الكامل") || null,
          phone: number ? `+${code}${number}` : null,
          attendance: cell("الالتزام بالحضور") === "نعم",
        });
      } else {
        const answers = kind === "apply" ? application(cell) : shortApplication(cell);
        const student = answers[joinQuestionId("studentId")];
        if (student && students.has(student))
          warnings.push(`${at} (${id}): this student ID applied before, both are imported`);
        students.add(student);
        rows.push({ ...row, answers });
      }
    });
  }
  return { rows, sheets, errors, warnings };
}

export function importSql({ rows, sheets }, { apply = false } = {}) {
  const data = JSON.stringify({ rows, sheets });
  let tag = "import";
  while (data.includes(`$${tag}$`)) tag += "x";
  return `do $${tag}$
declare
  data jsonb;
  event public.club_events;
  wanted record;
  sheet record;
  report text := '';
  missing text;
begin
  begin
  data := '${data.replaceAll("'", "''")}';
  create temp table import_rows on commit drop as
    select r.*, case when r.event is null then '${joinForm}'::uuid end as form_id,
      case when r.created like '%Z' then r.created::timestamptz
        else r.created::timestamp at time zone 'Asia/Hebron' end as at,
      false as existed
    from jsonb_to_recordset(data->'rows') r(sheet int, id uuid, event uuid, created text,
      answers jsonb, name text, phone text, attendance boolean);

  alter table public.club_events disable trigger club_events_audit;
  for event in select * from public.club_events
    where id in (select i.event from import_rows i) and form_slug is null loop
    update public.club_events set form_slug = club_private.create_event_form(event)
      where id = event.id;
  end loop;
  alter table public.club_events enable trigger club_events_audit;

  update import_rows i set form_id = f.id from public.club_forms f
    where i.event is not null and f.slug = coalesce(
      (select e.form_slug from public.club_events e where e.id = i.event), 'event-' || i.event);
  select string_agg(distinct (data->'sheets'->i.sheet->>'name') || ' (event ' || i.event || ')', ', ')
    into missing from import_rows i where i.form_id is null;
  if missing is not null then
    raise exception 'These sheets belong to deleted events, take their files out of the folder: %', missing;
  end if;

  for wanted in
    select distinct i.form_id, k.kind, k.label, k.label_en, k.options
    from import_rows i cross join lateral (values
      ('short_text', 'الاسم الكامل', 'Full name', null::text[], i.name is not null),
      ('phone', 'رقم الهاتف', 'Phone number', null, i.phone is not null),
      ('checkboxes', 'الالتزام بالحضور', 'Attendance commitment',
        array['ألتزم بالحضور في موعد الفعالية'], coalesce(i.attendance, false))
    ) k(kind, label, label_en, options, used)
    where i.event is not null and k.used and not exists (
      select 1 from public.club_form_questions q where q.form_id = i.form_id and q.kind = k.kind and q.label = k.label)
  loop
    insert into public.club_form_questions(form_id, position, kind, label, label_en, options)
      select wanted.form_id, coalesce(max(q.position) + 1, 0), wanted.kind, wanted.label,
        wanted.label_en, wanted.options
      from public.club_form_questions q where q.form_id = wanted.form_id;
  end loop;

  update import_rows i set answers = (
    select coalesce(jsonb_object_agg(q.id, case q.kind
        when 'short_text' then to_jsonb(i.name)
        when 'phone' then to_jsonb(i.phone)
        else to_jsonb(q.options[1:1]) end), '{}')
    from (select distinct on (kind) * from public.club_form_questions
      where form_id = i.form_id and (kind, label) in (('short_text','الاسم الكامل'),
        ('phone','رقم الهاتف'), ('checkboxes','الالتزام بالحضور'))
      order by kind, position) q
    where case q.kind when 'short_text' then i.name is not null
      when 'phone' then i.phone is not null else i.attendance end
  ) where i.event is not null;

  update import_rows i set existed = true
    where exists (select 1 from public.club_form_responses r where r.id = i.id);
  insert into public.club_form_responses(id, form_id, answers, created_at)
    select id, form_id, answers, at from import_rows where not existed
    on conflict (id) do nothing;

  for sheet in
    select s.value->>'name' as name, (s.value->>'rows')::int as rows,
      (s.value->>'repeated')::int as repeated, count(i.id) as expected, count(r.id) as found,
      count(r.id) filter (where i.existed) as already
    from jsonb_array_elements(data->'sheets') with ordinality s(value, n)
    left join import_rows i on i.sheet = s.n - 1
    left join public.club_form_responses r on r.id = i.id and r.form_id = i.form_id
    group by s.n, s.value order by s.n
  loop
    if sheet.found <> sheet.expected or sheet.expected + sheet.repeated <> sheet.rows then
      raise exception 'Count mismatch in %: % rows, % repeated, % found',
        sheet.name, sheet.rows, sheet.repeated, sheet.found;
    end if;
    report := report || format(E'\\n%s: %s rows = %s new + %s already in the database + %s repeated',
      sheet.name, sheet.rows, sheet.found - sheet.already, sheet.already, sheet.repeated);
  end loop;
  ${apply ? "report := 'Imported.' || report;" : "raise exception 'DRY RUN, nothing was saved.%', report;"}
  exception when others then
    report := case when sqlerrm like 'DRY RUN%' then sqlerrm else 'Nothing was imported. ' || sqlerrm end;
  end;
  perform set_config('club.import_report', report, false);
end
$${tag}$;
select current_setting('club.import_report') as report;
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const folder = process.argv.slice(2).find((arg) => arg !== "--apply");
  if (!folder) {
    console.error(
      "Usage: node scripts/import-sheets.mjs <folder of CSV files> [--apply] > import.sql",
    );
    process.exit(1);
  }
  const result = readSheets(
    readdirSync(folder)
      .filter((file) => file.toLowerCase().endsWith(".csv"))
      .sort()
      .map((file) => ({ name: basename(file), text: readFileSync(join(folder, file), "utf8") })),
  );
  for (const sheet of result.sheets)
    console.error(`${sheet.name}: ${sheet.rows} rows, ${sheet.repeated} repeated`);
  for (const line of [...result.warnings, ...result.errors]) console.error(line);
  if (result.errors.length || !result.rows.length) {
    console.error("No SQL written.");
    process.exit(1);
  }
  process.stdout.write(importSql(result, { apply: process.argv.includes("--apply") }));
}
