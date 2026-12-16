import { committees, type Content, type Lang, type Pair } from "./model";

type CommitteeId = (typeof committees)[number][0];

const purposes: Record<CommitteeId, Pair> = {
  activities: [
    "التخطيط للورش والفعاليات وتنظيمها ومتابعتها.",
    "Plan, organise and support workshops and events.",
  ],
  media: [
    "تصميم، تصوير، مونتاج وتغطية فعاليات النادي.",
    "Design, photo, video and event coverage.",
  ],
  relations: [
    "التواصل مع الشركاء والجامعات والجهات، واستقبال الضيوف.",
    "Partners, universities, outreach and hosting guests.",
  ],
};
const order = Object.keys(purposes);

const committeeGroups = committees
  .map(([id, ar, en]) => ({
    id,
    name: [ar, en] as const,
    purpose: purposes[id],
    role: [`عضو لجنة ${ar}`, `${en} committee`] as const,
  }))
  .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

const allGroups = [
  {
    id: "board" as const,
    name: ["الهيئة الإدارية", "Board"] as const,
    purpose: ["قيادة النادي ومسؤولو اللجان.", "Club officers and committee leads."] as const,
    role: ["عضو الهيئة الإدارية", "Board member"] as const,
  },
  ...committeeGroups,
  {
    id: "others" as const,
    name: ["أعضاء النادي", "Club members"] as const,
    purpose: ["", ""] as const,
    role: ["عضو النادي", "Club member"] as const,
  },
];

export type TeamGroup = (typeof allGroups)[number];

function groupOf(member: Content): TeamGroup["id"] {
  if (member.isFounder || member.committee === "administrative") return "board";
  return committeeGroups.find((group) => group.id === member.committee)?.id ?? "others";
}

export function teamGroups(members: Content[]) {
  const shown = members.filter((member) => member.showOnTeam !== false);

  return allGroups.flatMap((group) => {
    const inGroup = shown.filter((member) => groupOf(member) === group.id);
    if (group.id === "board")
      inGroup.sort((a, b) => (a.displayOrder ?? 10000) - (b.displayOrder ?? 10000));
    return inGroup.length ? [{ ...group, members: inGroup }] : [];
  });
}

const arabicPlural = new Intl.PluralRules("ar");

export function memberCount(count: number, lang: Lang) {
  if (lang === "en") return `${count} ${count === 1 ? "member" : "members"}`;
  const form = arabicPlural.select(count);
  if (form === "one") return "عضو واحد";
  if (form === "two") return "عضوان";
  return `${count} ${form === "few" ? "أعضاء" : form === "many" ? "عضوًا" : "عضو"}`;
}
