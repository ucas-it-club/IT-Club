export function hoursByCommittee(
  contributions: { memberId?: string | undefined; hours?: number | undefined }[],
  members: { id: string; committee?: string | undefined }[],
) {
  const committeeOf = new Map(members.map((member) => [member.id, member.committee]));
  const totals = new Map<string, number>();
  for (const { memberId, hours } of contributions) {
    const committee = memberId ? committeeOf.get(memberId) : undefined;
    if (committee && hours) totals.set(committee, (totals.get(committee) ?? 0) + hours);
  }
  return totals;
}
