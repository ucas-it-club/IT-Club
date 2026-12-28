import type { Position } from "./model";
import { supabase } from "./supabase";

export type HistoryRow = {
  id: string;
  member_id: string;
  kind: "role" | "development";
  committee: string | null;
  position: Position | null;
  from_date: string | null;
  to_date: string | null;
};

export const memberHistoryKey = (memberId: string) => ["member-history", memberId] as const;

export async function loadMemberHistory(memberId: string): Promise<HistoryRow[]> {
  const { data, error } = await supabase()
    .from("club_member_history")
    .select("id,member_id,kind,committee,position,from_date,to_date")
    .eq("member_id", memberId)
    .order("from_date", { ascending: false, nullsFirst: false });
  if (error) throw new Error(error.message);
  return data as HistoryRow[];
}

export async function saveHistoryRow({ id, ...row }: Omit<HistoryRow, "id"> & { id?: string }) {
  const table = supabase().from("club_member_history");
  const { error } = await (id ? table.update(row).eq("id", id) : table.insert(row))
    .select("id")
    .single();
  if (error) throw new Error(error.message);
}

export async function saveCommitteeName(id: string, name_ar: string, name_en: string) {
  const { error } = await supabase()
    .from("club_committees")
    .update({ name_ar, name_en })
    .eq("id", id)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
}
