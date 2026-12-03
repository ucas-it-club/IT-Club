import { useQuery } from "@tanstack/react-query";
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
import { loadMemberPrivate, memberPrivateKey, type MemberPrivate } from "@/lib/club/supabase";

const shirtSizes = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
const empty: MemberPrivate = { whatsapp: null, shirt_size: null, equipment: null, notes: null };

/**
 * WhatsApp, shirt size, equipment and internal notes, for super admins only.
 * The inputs appear only once the saved details have loaded, so a save can
 * never overwrite them with blanks.
 */
export function MemberPrivateFields({ ar, memberId }: { ar: boolean; memberId: string }) {
  // memberId is "" for a new member, who has no saved details to load.
  const query = useQuery({
    queryKey: memberPrivateKey(memberId),
    queryFn: () => loadMemberPrivate(memberId),
    enabled: !!memberId,
  });
  const details = memberId ? query.data : empty;

  return (
    <fieldset className="space-y-5 rounded-2xl border border-border p-5">
      <legend className="px-2 font-bold">
        {ar ? "بيانات خاصة (للمشرف العام فقط)" : "Private details (super admins only)"}
      </legend>
      {query.error ? (
        <p role="alert" className="text-sm text-destructive">
          {ar
            ? "تعذّر تحميل البيانات الخاصة؛ لن تُحفظ تغييراتها."
            : "Could not load the private details; they will not be saved."}
        </p>
      ) : !details ? (
        <p className="text-sm text-muted-foreground">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-bold">
            <span className="mb-2 block">{ar ? "رقم واتساب" : "WhatsApp number"}</span>
            <Input
              name="whatsapp"
              type="tel"
              dir="ltr"
              pattern="[+]?[0-9 ]{7,20}"
              defaultValue={details.whatsapp ?? ""}
              placeholder="+970 59 000 0000"
            />
          </label>
          <label className="block text-sm font-bold">
            <span className="mb-2 block">{ar ? "مقاس القميص" : "Shirt size"}</span>
            <Select
              dir={ar ? "rtl" : "ltr"}
              name="shirt_size"
              defaultValue={details.shirt_size ?? "none"}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir={ar ? "rtl" : "ltr"}>
                <SelectGroup>
                  <SelectItem value="none">{ar ? "غير محدد" : "Not set"}</SelectItem>
                  {shirtSizes.map((size) => (
                    <SelectItem key={size} value={size}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </label>
          <label className="block text-sm font-bold sm:col-span-2">
            <span className="mb-2 block">{ar ? "المعدات التي يملكها" : "Equipment they own"}</span>
            <Textarea
              name="equipment"
              rows={2}
              maxLength={1000}
              defaultValue={details.equipment ?? ""}
            />
          </label>
          <label className="block text-sm font-bold sm:col-span-2">
            <span className="mb-2 block">{ar ? "ملاحظات داخلية" : "Internal notes"}</span>
            <Textarea name="notes" rows={3} maxLength={5000} defaultValue={details.notes ?? ""} />
          </label>
        </div>
      )}
    </fieldset>
  );
}
