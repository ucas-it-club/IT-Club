import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BrandButton } from "../BrandButton";
import { deleteSkill, loadMemberSkills, memberSkillsKey, saveSkill } from "@/lib/club/supabase";
import { levelLabels, skillLevels } from "@/lib/club/skills";

const useMemberSkills = (enabled = true) =>
  useQuery({ queryKey: memberSkillsKey, queryFn: loadMemberSkills, enabled });

/**
 * A member's skill levels and software, for admins who can manage the member.
 * The inputs appear only once the saved values have loaded, so a save can
 * never overwrite them with blanks.
 */
export function MemberSkillsFields({ ar, memberId }: { ar: boolean; memberId: string }) {
  const query = useMemberSkills();
  const data = query.data;

  return (
    <fieldset className="space-y-5 rounded-2xl border border-border p-5">
      <legend className="px-2 font-bold">
        {ar ? "المهارات (للمشرفين فقط)" : "Skills (admins only)"}
      </legend>
      {query.error ? (
        <p role="alert" className="text-sm text-destructive">
          {ar
            ? "تعذّر تحميل المهارات؛ لن تُحفظ تغييراتها."
            : "Could not load the skills; they will not be saved."}
        </p>
      ) : !data ? (
        <p className="text-sm text-muted-foreground">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {data.skills.map((skill) => (
            <label key={skill.id} className="block text-sm font-bold">
              <span className="mb-2 block">{ar ? skill.name : skill.name_en}</span>
              <Select
                dir={ar ? "rtl" : "ltr"}
                name={`skill:${skill.id}`}
                defaultValue={
                  data.levels.find((row) => row.member_id === memberId && row.skill_id === skill.id)
                    ?.level ?? "none"
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir={ar ? "rtl" : "ltr"}>
                  <SelectGroup>
                    <SelectItem value="none">{ar ? "لا يملكها" : "None"}</SelectItem>
                    {skillLevels.map((level) => (
                      <SelectItem key={level} value={level}>
                        {levelLabels[level][ar ? 0 : 1]}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
          ))}
          <label className="block text-sm font-bold sm:col-span-2">
            <span className="mb-2 block">{ar ? "البرامج التي يستخدمها" : "Software they use"}</span>
            <Textarea
              name="software"
              rows={2}
              maxLength={1000}
              defaultValue={data.software[memberId] ?? ""}
            />
          </label>
        </div>
      )}
    </fieldset>
  );
}

/** Add, rename and delete skills. The database lets editors and super admins only. */
export function SkillListEditor({ ar }: { ar: boolean }) {
  const queryClient = useQueryClient();
  const { data } = useMemberSkills();
  const [error, setError] = useState("");

  async function run(task: () => Promise<void>) {
    setError("");
    try {
      await task();
      await queryClient.invalidateQueries({ queryKey: memberSkillsKey });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    void run(async () => {
      await saveSkill({ id, name: values["name"]!.trim(), name_en: values["name_en"]!.trim() });
      if (!id) form.reset();
    });
  }

  const fields = (name = "", nameEn = "") => (
    <>
      <Input
        name="name"
        required
        minLength={2}
        maxLength={100}
        defaultValue={name}
        aria-label={ar ? "الاسم بالعربية" : "Arabic name"}
        placeholder={ar ? "الاسم بالعربية" : "Arabic name"}
      />
      <Input
        name="name_en"
        required
        minLength={2}
        maxLength={100}
        dir="ltr"
        defaultValue={nameEn}
        aria-label={ar ? "الاسم بالإنجليزية" : "English name"}
        placeholder={ar ? "الاسم بالإنجليزية" : "English name"}
      />
    </>
  );

  return (
    <details className="mb-6 rounded-2xl border border-border p-5">
      <summary className="cursor-pointer font-bold">{ar ? "قائمة المهارات" : "Skill list"}</summary>
      <div className="mt-4 space-y-3">
        {data?.skills.map((skill) => (
          <form
            key={skill.id}
            onSubmit={(event) => submit(event, skill.id)}
            className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]"
          >
            {fields(skill.name, skill.name_en)}
            <BrandButton type="submit" variant="outline" size="sm">
              {ar ? "حفظ" : "Save"}
            </BrandButton>
            <BrandButton
              type="button"
              variant="outline"
              size="sm"
              aria-label={ar ? `حذف ${skill.name}` : `Delete ${skill.name_en}`}
              onClick={() => {
                if (
                  window.confirm(
                    ar
                      ? "حذف المهارة يزيلها من كل الأعضاء. متابعة؟"
                      : "Deleting the skill removes it from every member. Continue?",
                  )
                )
                  void run(() => deleteSkill(skill.id));
              }}
            >
              <Trash2 size={16} />
            </BrandButton>
          </form>
        ))}
        <form
          onSubmit={(event) => submit(event)}
          className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        >
          {fields()}
          <BrandButton type="submit" size="sm">
            {ar ? "إضافة مهارة" : "Add skill"}
          </BrandButton>
        </form>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
