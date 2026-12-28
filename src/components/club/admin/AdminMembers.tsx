import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminMembersKey, adminPolling } from "@/lib/club/admin-queries";
import { columnList, fromColumns, type Row } from "@/lib/club/public-api";
import { supabase } from "@/lib/club/supabase";
import type { Content } from "@/lib/club/model";
import { ClubContext, emptyClubData, useClub } from "../club-context";

async function loadAdminMembers() {
  const members: Content[] = [];

  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase()
      .from("club_members")
      .select<string, Row>(`id,slug,created_at,updated_at,updated_by,${columnList("members")}`)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(offset, offset + 499);

    if (error) throw new Error(error.message);

    for (const row of data)
      members.push({
        title: "",
        title_en: "",
        description: "",
        description_en: "",
        ...fromColumns("members", row),
        id: String(row["id"]),
        ...(typeof row["slug"] === "string" ? { slug: row["slug"] } : {}),
        createdAt: String(row["created_at"] ?? ""),
        updatedAt: String(row["updated_at"] ?? ""),
        updatedBy: String(row["updated_by"] || ""),
      });

    if (data.length < 500) break;
  }

  return { data: { ...emptyClubData, members } };
}

export function AdminMembers({ children }: { children: ReactNode }) {
  const club = useClub();
  const ar = club.lang === "ar";
  const query = useQuery({
    ...adminPolling,
    queryKey: adminMembersKey,
    queryFn: loadAdminMembers,
  });
  const members = query.data?.data.members;
  const value = useMemo(
    () => members && { ...club, data: { ...club.data, members } },
    [club, members],
  );

  if (value) return <ClubContext.Provider value={value}>{children}</ClubContext.Provider>;

  return query.isError ? (
    <p role="alert">
      {ar ? "تعذر تحميل الأعضاء. حدّث الصفحة." : "Could not load members. Refresh the page."}
    </p>
  ) : (
    <p role="status">{ar ? "جارٍ تحميل الأعضاء…" : "Loading members…"}</p>
  );
}
