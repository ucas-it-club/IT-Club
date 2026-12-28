import {
  CalendarDays,
  HeartHandshake,
  Images,
  Newspaper,
  Trophy,
  Users,
  Handshake,
} from "lucide-react";
import { useClub } from "../club-context";
import { pick, type Content, type ContentCollection } from "@/lib/club/model";
import { contentImageUrls } from "@/lib/club/content-images";
import "./layer-card.css";

const types = {
  members: [Users, "عضو", "Member"],
  news: [Newspaper, "خبر", "News"],
  events: [CalendarDays, "فعالية", "Event"],
  partners: [Handshake, "شراكة", "Partner"],
  achievements: [Trophy, "إنجاز", "Achievement"],
  contributions: [HeartHandshake, "مساهمة", "Contribution"],
  media: [Images, "صورة", "Image"],
} as const;

export function LayerCard({
  kind,
  ar,
  title,
  caption,
  image,
  meta,
  open,
}: {
  kind: keyof typeof types;
  ar: boolean;
  title: string;
  caption?: string | undefined;
  image?: string | undefined;
  meta?: string | undefined;
  open: () => void;
}) {
  const [Icon, arabic, english] = types[kind];
  const initials = title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join(" ");
  return (
    <button type="button" className="layer-card" data-kind={kind} onClick={open}>
      <span className="layer-art" aria-hidden="true">
        {kind === "members" ? <b>{initials}</b> : <Icon size={54} strokeWidth={1.4} />}
        {image && (
          <img
            key={image}
            src={image}
            loading="lazy"
            alt=""
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
          />
        )}
      </span>
      <span className="layer-info">
        <span>
          <Icon size={16} aria-hidden="true" />
          {ar ? arabic : english}
        </span>
        {meta && <span>{meta}</span>}
      </span>
      <strong>{title}</strong>
      {caption && <span className="layer-caption">{caption}</span>}
    </button>
  );
}

export function CollectionCard({
  ar,
  kind,
  item,
  open,
}: {
  ar: boolean;
  kind: ContentCollection;
  item: Content;
  open: () => void;
}) {
  const member = kind === "members";
  const { committees } = useClub();
  const committee =
    item.isFounder || item.committee === "administrative"
      ? ar
        ? "الهيئة الإدارية"
        : "Administrative board"
      : committees.find(([id]) => id === item.committee)?.[ar ? 1 : 2];
  const caption = member
    ? pick(ar ? "ar" : "en", item.role, item.role_en)
    : kind === "news"
      ? item.publicationStatus === "published"
        ? ar
          ? "منشور"
          : "Published"
        : ar
          ? "مسودة"
          : "Draft"
      : item.updatedBy
        ? (ar ? "آخر تعديل بواسطة " : "Last edited by ") + item.updatedBy
        : undefined;
  return (
    <LayerCard
      kind={kind}
      ar={ar}
      title={pick(ar ? "ar" : "en", item.title, item.title_en)}
      meta={member ? committee : item.date}
      image={contentImageUrls(item)[0]}
      caption={caption}
      open={open}
    />
  );
}
