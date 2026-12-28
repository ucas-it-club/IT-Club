import { committees, type CommitteeList, type Content, type Pair } from "./model";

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

const allGroups = (names: CommitteeList) => [
  {
    id: "board" as const,
    name: ["الهيئة الإدارية", "Board"] as const,
    purpose: ["قيادة النادي ومسؤولو اللجان.", "Club officers and committee leads."] as const,
    role: ["عضو الهيئة الإدارية", "Board member"] as const,
  },
  ...names
    .map(([id, ar, en]) => ({
      id: id as CommitteeId,
      name: [ar, en] as const,
      purpose: purposes[id as CommitteeId],
      role: [`عضو لجنة ${ar}`, `${en} committee`] as const,
    }))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
  {
    id: "others" as const,
    name: ["أعضاء النادي", "Club members"] as const,
    purpose: ["", ""] as const,
    role: ["عضو النادي", "Club member"] as const,
  },
];

export type TeamGroup = ReturnType<typeof allGroups>[number];

function groupOf(member: Content): TeamGroup["id"] {
  if (member.isFounder || member.committee === "administrative") return "board";
  return order.includes(member.committee ?? "") ? (member.committee as CommitteeId) : "others";
}

export function teamGroups(members: Content[], names: CommitteeList = committees) {
  const shown = members.filter((member) => member.showOnTeam !== false);

  return allGroups(names).flatMap((group) => {
    const inGroup = shown.filter((member) => groupOf(member) === group.id);
    if (group.id === "board")
      inGroup.sort((a, b) => (a.displayOrder ?? 10000) - (b.displayOrder ?? 10000));
    return inGroup.length ? [{ ...group, members: inGroup }] : [];
  });
}
