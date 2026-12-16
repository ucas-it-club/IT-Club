import { CornerPrototype } from "./CornerPrototype";
import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import logo from "@/assets/ucas-logo.webp";
import bracketLeft from "@/assets/logo/bracket-left.webp";
import bracketRight from "@/assets/logo/bracket-right.webp";
import {
  applicationsOpen,
  inLang,
  local,
  safeUrl,
  type Content,
  type Lang,
} from "@/lib/club/model";
import { contentImageUrls } from "@/lib/club/google-drive";
import { hrefOf } from "@/lib/club/paths";
import { memberCount, teamGroups, type TeamGroup } from "@/lib/club/team";
import { FollowLink } from "./FollowLink";
import { brandButtonClass } from "./brand-button-styles";
import { useClub } from "./club-context";
import { Empty } from "./ClubContent";
import { Reveal } from "./Reveal";

function MemberCard({ member, group, lang }: { member: Content; group: TeamGroup; lang: Lang }) {
  const ar = lang === "ar";
  const name = local(member, "title", lang);
  const typed = group.id === "board" ? local(member, "role", lang) : "";
  const role = typed || inLang(lang)(group.role);
  const photo = contentImageUrls(member)[0];
  const profile = member.profileEnabled !== false;
  const content = (
    <>
      <img src={logo} alt="" width={28} height={36} className="team-mark" />
      {photo ? (
        <img src={photo} alt="" loading="lazy" width={480} height={600} className="team-cutout" />
      ) : (
        <svg viewBox="0 0 80 100" className="team-silhouette" aria-hidden="true">
          <circle cx="40" cy="29" r="13" />
          <path d="M17 100V68c0-15 10-24 23-24s23 9 23 24v32z" />
        </svg>
      )}
      <div className="team-card-text">
        <h3>
          <span>{name}</span>
        </h3>
        <p className="team-role">
          <span>{role}</span>
        </p>
        {!profile && (
          <p className="team-role">
            <span>{ar ? "الصفحة غير متاحة" : "Profile unavailable"}</span>
          </p>
        )}
        {profile && <span className="sr-only">{ar ? "، فتح الصفحة" : ", open profile"}</span>}
      </div>
    </>
  );

  return profile ? (
    <Link to={hrefOf(lang, `members/${member.slug || member.id}`)} className="team-card">
      {content}
    </Link>
  ) : (
    <div className="team-card">{content}</div>
  );
}

const joinText = {
  open: {
    title: ["باب الانضمام مفتوح", "Applications are open"],
    body: ["اختر لجنتك وانضم إلينا.", "Pick your committee and join us."],
  },
  follow: {
    title: ["باب الانضمام مغلق حاليًا", "Applications are closed right now"],
    body: ["تابعنا لتعرف متى يُفتح من جديد.", "Follow us to hear when they open again."],
  },
  contact: {
    title: ["باب الانضمام مغلق حاليًا", "Applications are closed right now"],
    body: ["تواصل معنا لتعرف متى يُفتح من جديد.", "Contact us to ask when they open again."],
  },
} as const;

function JoinBlock() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  const instagram = safeUrl(settings.instagram);
  const open = applicationsOpen(settings);
  const copy = joinText[open ? "open" : instagram ? "follow" : "contact"];
  const text = inLang(lang);

  return (
    <section className="team-join" aria-labelledby="team-join">
      <h2 id="team-join">{text(copy.title)}</h2>
      <p>{text(copy.body)}</p>
      {open ? (
        <Link to={hrefOf(lang, "join")} className={brandButtonClass("primary", "lg")}>
          {ar ? "انضم إلى النادي" : "Join the club"}
        </Link>
      ) : (
        <FollowLink instagram={instagram} lang={lang} />
      )}
    </section>
  );
}

export function TeamPage() {
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const text = inLang(lang);
  const groups = teamGroups(data.members);
  const total = groups.reduce((sum, group) => sum + group.members.length, 0);
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className="team">
      <header className="team-hero">
        <div className="team-title" dir="ltr">
          <img src={bracketLeft} alt="" width={151} height={265} />
          <h1 dir={ar ? "rtl" : "ltr"}>{ar ? "الفريق" : "Team"}</h1>
          <img src={bracketRight} alt="" width={148} height={254} />
        </div>
        {total > 0 && (
          <p>
            {ar
              ? `${memberCount(total, lang)} في فريق النادي.`
              : `${memberCount(total, lang)} on the club team.`}
          </p>
        )}
      </header>

      {total === 0 ? (
        <Empty />
      ) : (
        <>
          <nav className="team-strip" aria-label={ar ? "مجموعات الفريق" : "Team groups"}>
            <ul>
              {groups.map(({ id, name, members }) => (
                <li key={id}>
                  <a href={`#${id}`} className="club-nav-link">
                    {text(name)} <span>{members.length}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {groups.map((group) => (
            <section
              key={group.id}
              id={group.id}
              className="team-group"
              aria-labelledby={`team-${group.id}`}
            >
              <div className="team-side">
                <h2 id={`team-${group.id}`}>{text(group.name)}</h2>
                {text(group.purpose) && <p>{text(group.purpose)}</p>}
                <p className="team-count">{memberCount(group.members.length, lang)}</p>
              </div>
              <ul className="team-grid">
                {group.members.map((member, index) => (
                  <Reveal key={member.id} as="li" index={index % 4}>
                    <MemberCard member={member} group={group} lang={lang} />
                  </Reveal>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <JoinBlock />
      {import.meta.env.DEV && <CornerPrototype ar={ar} />}
    </div>
  );
}
