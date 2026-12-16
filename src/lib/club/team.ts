import type { Content, Lang } from "./model";

export const teamGroupText = {
  board: {
    name: ["الهيئة الإدارية", "Board"],
    purpose: ["قيادة النادي ومسؤولو اللجان.", "Club officers and committee leads."],
    role: ["عضو الهيئة الإدارية", "Board member"],
  },
  activities: {
    name: ["الأنشطة", "Activities"],
    purpose: [
      "التخطيط للورش والفعاليات وتنظيمها ومتابعتها.",
      "Plan, organise and support workshops and events.",
    ],
    role: ["عضو لجنة الأنشطة", "Activities committee"],
  },
  media: {
    name: ["الإعلام", "Media"],
    purpose: [
      "تصميم، تصوير، مونتاج وتغطية فعاليات النادي.",
      "Design, photo, video and event coverage.",
    ],
    role: ["عضو لجنة الإعلام", "Media committee"],
  },
  relations: {
    name: ["العلاقات العامة", "Public relations"],
    purpose: [
      "التواصل مع الشركاء والجامعات والجهات، واستقبال الضيوف.",
      "Partners, universities, outreach and hosting guests.",
    ],
    role: ["عضو لجنة العلاقات العامة", "Public relations committee"],
  },
  others: {
    name: ["أعضاء النادي", "Club members"],
    purpose: ["", ""],
    role: ["عضو النادي", "Club member"],
  },
} as const;

export type TeamGroupId = keyof typeof teamGroupText;

function groupOf(member: Content): TeamGroupId {
  if (member.isFounder || member.committee === "administrative") return "board";
  const id = member.committee || "";
  return id in teamGroupText ? (id as TeamGroupId) : "others";
}

export function teamGroups(members: Content[]) {
  const shown = members.filter((member) => member.showOnTeam !== false);

  return (Object.keys(teamGroupText) as TeamGroupId[]).flatMap((id) => {
    const inGroup = shown.filter((member) => groupOf(member) === id);
    if (id === "board")
      inGroup.sort((a, b) => (a.displayOrder ?? 10000) - (b.displayOrder ?? 10000));
    return inGroup.length ? [{ id, members: inGroup }] : [];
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
