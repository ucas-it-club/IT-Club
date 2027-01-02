import { useEffect, useState } from "react";
import { ArrowUpLeft, FileText, LayoutGrid, Plus, Keyboard } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
  CommandEmpty,
} from "@/components/ui/command";
import { commands, filterCommands, shortcut } from "@/lib/club/admin-commands";

type Mode = "search" | "help" | null;
type Props = {
  ar: boolean;
  tabs: Parameters<typeof commands>[0];
  entries: Parameters<typeof commands>[1];
  mode: Mode;
  setMode: (mode: Mode) => void;
  go: (hash: string) => void;
};
export function AdminPalette({ ar, tabs, entries, mode, setMode, go }: Props) {
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      const typing =
        e.target instanceof Element &&
        !!e.target.closest("input,textarea,select,[contenteditable]");
      const action = shortcut(e, typing);
      if (!action) return;
      if (action === "save") {
        const form = document.querySelector<HTMLFormElement>(
          ".dashboard-editor form[data-admin-save]",
        );
        if (!form) return;
        e.preventDefault();
        if (mode || e.repeat || document.querySelector('[role="dialog"][data-state="open"]'))
          return;
        const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
        if (submit && !submit.disabled) form.requestSubmit(submit);
        return;
      }
      e.preventDefault();
      if (!e.repeat) setMode(mode === action ? null : action);
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [mode, setMode]);
  const help = ar ? "اختصارات لوحة المفاتيح" : "Keyboard shortcuts";
  const title = ar ? "البحث في لوحة الإدارة" : "Search dashboard";
  return (
    <Dialog
      open={!!mode}
      onOpenChange={(open) => {
        if (!open) setMode(null);
      }}
    >
      <DialogContent
        dir={ar ? "rtl" : "ltr"}
        aria-describedby={undefined}
        className="w-[94vw] max-w-2xl overflow-hidden rounded-2xl border-border bg-popover p-0 text-popover-foreground shadow-2xl"
      >
        <DialogTitle className="sr-only">{mode === "help" ? help : title}</DialogTitle>
        {mode === "help" ? (
          <div className="p-6">
            <h2 className="mb-4 px-6 text-lg font-semibold">{help}</h2>
            {[
              [title, "Ctrl / ⌘ K"],
              [ar ? "حفظ المحتوى أو الإعدادات" : "Save content or settings", "Ctrl / ⌘ S"],
              [ar ? "التنقل بين النتائج" : "Navigate results", "↑ ↓"],
              [ar ? "فتح النتيجة" : "Open result", "Enter"],
              [ar ? "إغلاق" : "Close", "Esc"],
              [help, "?"],
            ].map(([label, key]) => (
              <div key={key} className="flex items-center justify-between border-t py-3 text-sm">
                {label}
                <kbd className="rounded border bg-muted px-2 py-1" dir="ltr">
                  {key}
                </kbd>
              </div>
            ))}
          </div>
        ) : mode === "search" ? (
          <Results
            rows={commands(tabs, entries, ar)}
            ar={ar}
            help={help}
            showHelp={() => setMode("help")}
            choose={(hash) => {
              setMode(null);
              go(hash);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
function Results({
  rows,
  ar,
  help,
  choose,
  showHelp,
}: {
  rows: ReturnType<typeof commands>;
  ar: boolean;
  help: string;
  choose: (hash: string) => void;
  showHelp: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const matches = filterCommands(rows, query);
  const active = matches.find((r) => r.hash === selected) ?? matches[0];
  const labels = {
    item: ar ? "آخر التحديثات" : "Recently updated",
    section: ar ? "الأقسام" : "Sections",
    action: ar ? "إجراءات سريعة" : "Quick actions",
  };
  const hint = ar ? "ابحث عن قسم، إجراء أو عنوان…" : "Search sections, actions or titles…";
  return (
    <Command
      loop
      shouldFilter={false}
      value={active?.hash ?? ""}
      onValueChange={setSelected}
      className="h-auto [&_[cmdk-input-wrapper]]:gap-2 [&_[cmdk-input-wrapper]]:pr-12"
    >
      <CommandInput
        autoFocus
        dir="auto"
        className="h-14 text-base"
        placeholder={hint}
        aria-label={hint}
        value={query}
        onValueChange={(value) => {
          setQuery(value);
          setSelected("");
        }}
      />
      <CommandList className="max-h-[min(52dvh,420px)] p-2">
        <CommandEmpty>
          {ar ? "ما لقينا نتائج. جرّبي كلمة ثانية." : "No results. Try another keyword."}
        </CommandEmpty>
        {matches.map((row, index) => {
          const Icon =
            row.group === "action" ? Plus : row.group === "section" ? LayoutGrid : FileText;
          return (
            <div key={row.hash}>
              {!query.trim() && matches[index - 1]?.group !== row.group && (
                <p className="px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                  {labels[row.group]}
                </p>
              )}
              <CommandItem
                value={row.hash}
                onSelect={() => choose(row.hash)}
                className="cursor-pointer gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-primary/10"
              >
                <Icon className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <bdi className="block truncate font-medium">{row.title}</bdi>
                  {query.trim() && row.alternate && row.alternate !== row.title && (
                    <bdi className="block truncate text-xs text-muted-foreground">
                      {row.alternate}
                    </bdi>
                  )}
                </span>
                <span className="max-w-[36%] truncate text-xs text-muted-foreground">
                  {row.context || labels[row.group]}
                </span>
                {active === row && <ArrowUpLeft className="ltr:rotate-90" />}
              </CommandItem>
            </div>
          );
        })}
      </CommandList>
      <div className="flex items-center justify-between gap-2 border-t bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <button
          type="button"
          onClick={showHelp}
          className="flex items-center gap-2 hover:text-foreground"
        >
          <Keyboard size={16} />
          {help}
        </button>
        <span>{ar ? "↑ ↓ للتنقل · Enter للفتح" : "↑ ↓ Navigate · Enter to open"}</span>
      </div>
    </Command>
  );
}
