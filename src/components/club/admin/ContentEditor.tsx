import { MemberEditor } from "./MemberEditor";
import { PartnerEditor } from "./PartnerEditor";
import { EventEditor } from "./EventEditor";
import type { EditorProps } from "./EditorForm";
import type { ContentCollection } from "@/lib/club/model";

const editors = { members: MemberEditor, partners: PartnerEditor, events: EventEditor };

export function ContentEditor({
  kind,
  ...props
}: EditorProps & {
  kind: Exclude<ContentCollection, "news">;
  memberRole: string;
  manageEventSheets: boolean;
}) {
  const Editor = editors[kind];
  return <Editor {...props} />;
}
