import { addLinks, type SaveInput } from "./editor-save";

export async function savePartner(input: SaveInput) {
  const { value, values, persist } = input;
  const problem = addLinks(input, ["websiteUrl"]);
  if (problem) return problem;
  value.partnershipType = values["partnershipType"] || "";
  value.partnershipType_en = values["partnershipType_en"] || "";
  await persist(value);
  return undefined;
}
