import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { BrandButton } from "../BrandButton";
import { DeleteButton } from "./DeleteButton";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { inLang, pick, type Pair } from "@/lib/club/model";
import { resourcesKey } from "@/lib/club/admin-queries";
import {
  groupResources,
  loadResources,
  removeResource,
  resourceCosts,
  resourceLanguages,
  resourceLevels,
  resourceProblem,
  resourceStatuses,
  resourceTracks,
  resourceTypes,
  saveResource,
  type Resource,
} from "@/lib/club/resources";

const empty: Resource = {
  id: "",
  title: "",
  title_en: "",
  description: "",
  description_en: "",
  url: "",
  track: "web",
  type: "course",
  level: "beginner",
  content_language: "en",
  cost: "free",
  featured: false,
  display_order: null,
  status: "published",
};

const tracks = Object.fromEntries(
  resourceTracks.map(([key, ar, en]) => [key, [ar, en]]),
) as unknown as Record<Resource["track"], Pair>;

export function ResourcesWorkspace({
  ar,
  onDirtyChange,
}: {
  ar: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const t = inLang(ar ? "ar" : "en");
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: resourcesKey, queryFn: loadResources });
  const [form, setForm] = useState<Resource>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  const open = (next?: Resource) => {
    setForm(next);
    setFailure("");
    onDirtyChange(false);
  };

  const set = <K extends keyof Resource>(key: K, value: Resource[K]) => {
    setForm((current) => current && { ...current, [key]: value });
    onDirtyChange(true);
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailure("");
    try {
      await action();
    } catch {
      setFailure(
        t([
          "تعذر حفظ التغيير. تحقق من الصلاحية والاتصال.",
          "Could not save the change. Check access and connection.",
        ]),
      );
    } finally {
      await queryClient.invalidateQueries({ queryKey: resourcesKey });
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const problem = resourceProblem(form);
    if (problem) return setFailure(t(problem));
    void run(async () => {
      await saveResource(form);
      open();
    });
  }

  const alert = failure && (
    <p role="alert" className="text-primary">
      {failure}
    </p>
  );

  if (form) {
    const text = (
      key: "title" | "title_en" | "url",
      label: Pair,
      dir: "rtl" | "ltr",
      type = "text",
    ) => (
      <label className="grid gap-1 text-sm font-bold">
        <span>{t(label)}</span>
        <Input type={type} dir={dir} value={form[key]} onChange={(e) => set(key, e.target.value)} />
      </label>
    );
    const area = (key: "description" | "description_en", label: Pair, dir: "rtl" | "ltr") => (
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">
        <span>{t(label)}</span>
        <Textarea
          dir={dir}
          maxLength={300}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
        />
      </label>
    );
    const choice = <K extends "track" | "type" | "level" | "content_language" | "cost" | "status">(
      key: K,
      label: Pair,
      options: Record<Resource[K], Pair>,
    ) => (
      <label className="grid gap-1 text-sm font-bold">
        <span>{t(label)}</span>
        <Select
          dir={ar ? "rtl" : "ltr"}
          value={form[key]}
          onValueChange={(value) => set(key, value as Resource[K])}
        >
          <SelectTrigger aria-label={t(label)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent dir={ar ? "rtl" : "ltr"}>
            {(Object.keys(options) as Resource[K][]).map((value) => (
              <SelectItem key={value} value={value}>
                {t(options[value])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    );

    return (
      <form onSubmit={submit} noValidate className="space-y-5">
        <h2 className="text-2xl font-black">
          {form.id ? t(["تعديل مصدر", "Edit resource"]) : t(["إضافة مصدر", "Add resource"])}
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {text("title", ["العنوان بالعربية", "Arabic title"], "rtl")}
          {text("title_en", ["العنوان بالإنجليزية", "English title"], "ltr")}
          {area("description", ["لماذا يستحق الوقت (بالعربية)", "Arabic description"], "rtl")}
          {area("description_en", ["الوصف بالإنجليزية", "English description"], "ltr")}
          {text("url", ["الرابط", "Link"], "ltr", "url")}
          {choice("track", ["المسار", "Track"], tracks)}
          {choice("type", ["النوع", "Type"], resourceTypes)}
          {choice("level", ["المستوى", "Level"], resourceLevels)}
          {choice("content_language", ["لغة المادة", "Material language"], resourceLanguages)}
          {choice("cost", ["التكلفة", "Cost"], resourceCosts)}
          {choice("status", ["الحالة", "Status"], resourceStatuses)}
          <label className="grid gap-1 text-sm font-bold">
            <span>{t(["الترتيب داخل المسار (اختياري)", "Order in track (optional)"])}</span>
            <Input
              type="number"
              min={1}
              max={9999}
              value={form.display_order ?? ""}
              onChange={(e) => set("display_order", e.target.value ? Number(e.target.value) : null)}
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-bold">
            <Checkbox
              checked={form.featured}
              onCheckedChange={(checked) => set("featured", checked === true)}
            />
            <span>{t(["مميز في الصفحة الرئيسية", "Featured on the home page"])}</span>
          </label>
        </div>
        {alert}
        <div className="flex gap-2">
          <BrandButton type="submit" disabled={busy}>
            {t(["حفظ", "Save"])}
          </BrandButton>
          <BrandButton type="button" variant="outline" disabled={busy} onClick={() => open()}>
            {t(["إلغاء", "Cancel"])}
          </BrandButton>
        </div>
      </form>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-black">{t(["مصادر التعلّم", "Learning resources"])}</h2>
        <BrandButton size="sm" onClick={() => open(empty)}>
          <Plus size={18} aria-hidden />
          {t(["إضافة مصدر", "Add resource"])}
        </BrandButton>
      </div>
      {alert}
      {!data && !error && <p role="status">{t(["جارٍ التحميل…", "Loading…"])}</p>}
      {error && (
        <p role="alert" className="text-primary">
          {t([
            "تعذر تحميل المصادر. تحقق من الصلاحية والاتصال.",
            "Could not load resources. Check access and connection.",
          ])}
        </p>
      )}
      {data?.length === 0 && <p>{t(["لا توجد مصادر بعد.", "No resources yet."])}</p>}
      {groupResources(data ?? []).map(([[track, trackAr, trackEn], items]) => (
        <section key={track} className="space-y-3">
          <h3 className="text-lg font-bold">
            {t([trackAr, trackEn])} ({items.length})
          </h3>
          {items.map((item) => {
            const name = pick(ar ? "ar" : "en", item.title, item.title_en);
            return (
              <article
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted/50 px-5 py-4"
              >
                <div className="min-w-0">
                  <h4 className="break-words font-extrabold">{name}</h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[
                      resourceTypes[item.type],
                      resourceLevels[item.level],
                      resourceLanguages[item.content_language],
                      ...(item.featured ? [["مميز", "Featured"] as const] : []),
                      ...(item.status === "draft" ? [resourceStatuses.draft] : []),
                    ]
                      .map(t)
                      .join(" · ")}
                  </p>
                  <p className="mt-1 break-all text-xs text-muted-foreground" dir="ltr">
                    {item.url}
                  </p>
                </div>
                <div className="flex gap-2">
                  <BrandButton variant="outline" size="sm" onClick={() => open(item)}>
                    <Pencil size={16} aria-hidden />
                    {t(["تعديل", "Edit"])}
                  </BrandButton>
                  <DeleteButton label={name} onDelete={() => run(() => removeResource(item.id))} />
                </div>
              </article>
            );
          })}
        </section>
      ))}
    </section>
  );
}
