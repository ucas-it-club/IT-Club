export type CountForms = { one: string; two: string; few: string; many: string; other: string };

const rules = new Intl.PluralRules("ar");

export function countOf(count: number, forms: CountForms) {
  const form = rules.select(count);
  if (form === "one" || form === "two") return forms[form];
  const noun = form === "few" || form === "many" ? forms[form] : forms.other;
  return `${count} ${noun}`;
}
