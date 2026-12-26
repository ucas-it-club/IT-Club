import { useState } from "react";
import { LayerCard } from "./LayerCard";
import { contentImageUrls } from "@/lib/club/google-drive";
import { BrandButton } from "../BrandButton";
import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useClub } from "@/components/club/club-context";
import { loadContributions } from "@/lib/club/supabase";
import { hoursByCommittee } from "@/lib/club/contribution-hours";
import { committees, contributionRoles, inLang, safeUrl } from "@/lib/club/model";

const roleNames: Record<string, [string, string]> = {
  presenter: ["تقديم", "Presenter"],
  organizer: ["تنظيم", "Organizer"],
  ...Object.fromEntries(contributionRoles.map(([key, a, en]) => [key, [a, en]])),
};
const committeeNames: Record<string, [string, string]> = {
  administrative: ["الهيئة الإدارية", "Administrative board"],
  ...Object.fromEntries(committees.map(([key, a, en]) => [key, [a, en]])),
};

export function ContributionsWorkspace({ ar }: { ar: boolean }) {
  const { data } = useClub();
  const t = inLang(ar ? "ar" : "en");
  const [memberId, setMemberId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const contributions = useQuery({ queryKey: ["club-contributions"], queryFn: loadContributions });
  const events = new Map(data.events.map((event) => [event.id, event]));
  const mine = (contributions.data ?? [])
    .filter((row) => row.memberId === memberId)
    .map((row, index) => ({ ...row, id: row.id || row.eventId + "-" + index }));
  const totals = hoursByCommittee(contributions.data ?? [], data.members);

  if (contributions.isPending)
    return <p role="status">{t(["جارٍ تحميل المساهمات…", "Loading contributions…"])}</p>;
  if (contributions.error)
    return (
      <p role="alert" className="text-destructive">
        {t(["تعذر تحميل المساهمات.", "Could not load contributions."])}
      </p>
    );

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-xl font-black">
          {t(["مجموع الساعات حسب اللجنة", "Total hours per committee"])}
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-start">{t(["اللجنة", "Committee"])}</TableHead>
              <TableHead className="text-start">{t(["الساعات", "Hours"])}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...totals].map(([committee, hours]) => (
              <TableRow key={committee}>
                <TableCell>{t(committeeNames[committee] ?? [committee, committee])}</TableCell>
                <TableCell>{hours}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-black">{t(["مساهمات عضو", "A member's contributions"])}</h2>
        <Select
          dir={ar ? "rtl" : "ltr"}
          value={memberId}
          onValueChange={(id) => {
            setMemberId(id);
            setSelectedId("");
          }}
        >
          <SelectTrigger className="max-w-sm" aria-label={t(["اختر عضوًا", "Choose a member"])}>
            <SelectValue placeholder={t(["اختر عضوًا", "Choose a member"])} />
          </SelectTrigger>
          <SelectContent>
            {data.members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {ar ? member.title : member.title_en}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {memberId && (
          <>
            <p className="font-bold">
              {t(["المجموع", "Total"])}: {mine.reduce((sum, row) => sum + (row.hours ?? 0), 0)}{" "}
              {t(["ساعة", "hours"])}
            </p>
            {!mine.some((row) => row.id === selectedId) ? (
              <div className="layer-grid">
                {mine.length === 0 && <p>{t(["لا توجد مساهمات.", "No contributions."])}</p>}
                {mine.map((row) => {
                  const event = events.get(row.eventId);
                  return (
                    <LayerCard
                      key={row.id}
                      kind="contributions"
                      ar={ar}
                      title={
                        event
                          ? ar
                            ? event.title
                            : event.title_en || event.title
                          : t(["مساهمة", "Contribution"])
                      }
                      image={event ? contentImageUrls(event)[0] : undefined}
                      meta={event?.date}
                      caption={
                        t(roleNames[row.role] ?? [row.role, row.role]) +
                        " · " +
                        (row.hours ?? "—") +
                        " " +
                        t(["ساعة", "hours"])
                      }
                      open={() => setSelectedId(row.id)}
                    />
                  );
                })}
              </div>
            ) : (
              <>
                <BrandButton variant="outline" onClick={() => setSelectedId("")}>
                  {t(["العودة إلى المساهمات", "Back to contributions"])}
                </BrandButton>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">{t(["الفعالية", "Event"])}</TableHead>
                      <TableHead className="text-start">{t(["الدور", "Role"])}</TableHead>
                      <TableHead className="text-start">
                        {t(["ما قام به", "What they did"])}
                      </TableHead>
                      <TableHead className="text-start">{t(["الساعات", "Hours"])}</TableHead>
                      <TableHead className="text-start">{t(["الإثبات", "Proof"])}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mine
                      .filter((row) => row.id === selectedId)
                      .map((row) => {
                        const event = events.get(row.eventId);
                        const proof = safeUrl(row.proofUrl);
                        return (
                          <TableRow key={row.id}>
                            <TableCell>
                              {event ? (ar ? event.title : event.title_en) : "—"}
                              {event?.date && (
                                <span className="block text-xs text-muted-foreground">
                                  {event.date}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>{t(roleNames[row.role] ?? [row.role, row.role])}</TableCell>
                            <TableCell className="whitespace-pre-line">
                              {row.details || "—"}
                            </TableCell>
                            <TableCell>{row.hours ?? "—"}</TableCell>
                            <TableCell>
                              {proof ? (
                                <a
                                  href={proof}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-primary underline"
                                >
                                  {t(["فتح", "Open"])}
                                </a>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
