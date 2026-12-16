import { CornerPrototype } from "./CornerPrototype";
import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import logo from "@/assets/ucas-logo.webp";
import bracketLeft from "@/assets/logo/bracket-left.webp";
import bracketRight from "@/assets/logo/bracket-right.webp";
import { applicationsOpen, local, safeUrl, type Content, type Lang } from "@/lib/club/model";
import { hrefOf } from "@/lib/club/paths";
import { memberCount, teamGroups, teamGroupText, type TeamGroupId } from "@/lib/club/team";
import { FollowLink } from "./BracketHero";
import { brandButtonClass } from "./brand-button-styles";
import { useClub } from "./club-context";
import { Empty } from "./ClubContent";
import { Reveal } from "./Reveal";

function MemberCard({ member, group, lang }: { member: Content; group: TeamGroupId; lang: Lang }) {
  const ar = lang === "ar";
  const name = local(member, "title", lang);
  const typed = group === "board" ? local(member, "role", lang) : "";
  const role = typed || teamGroupText[group].role[ar ? 0 : 1];
  const photo = member.images?.map(safeUrl).find(Boolean);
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

function JoinBlock() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  const instagram = safeUrl(settings.instagram);
  const open = applicationsOpen(settings);

  return (
    <section className="team-join" aria-labelledby="team-join">
      <h2 id="team-join">
        {open
          ? ar
            ? "باب الانضمام مفتوح"
            : "Applications are open"
          : ar
            ? "باب الانضمام مغلق حاليًا"
            : "Applications are closed right now"}
      </h2>
      <p>
        {open
          ? ar
            ? "اختر لجنتك وانضم إلينا."
            : "Pick your committee and join us."
          : instagram
            ? ar
              ? "تابعنا لتعرف متى يُفتح من جديد."
              : "Follow us to hear when they open again."
            : ar
              ? "تواصل معنا لتعرف متى يُفتح من جديد."
              : "Contact us to ask when they open again."}
      </p>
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
  const text = ar ? 0 : 1;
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
              {groups.map(({ id, members }) => (
                <li key={id}>
                  <a href={`#${id}`} className="club-nav-link">
                    {teamGroupText[id].name[text]} <span>{members.length}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {groups.map(({ id, members }) => (
            <section key={id} id={id} className="team-group" aria-labelledby={`team-${id}`}>
              <div className="team-side">
                <h2 id={`team-${id}`}>{teamGroupText[id].name[text]}</h2>
                {teamGroupText[id].purpose[text] && <p>{teamGroupText[id].purpose[text]}</p>}
                <p className="team-count">{memberCount(members.length, lang)}</p>
              </div>
              <ul className="team-grid">
                {members.map((member, index) => (
                  <Reveal key={member.id} as="li" index={index % 4}>
                    <MemberCard member={member} group={id} lang={lang} />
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
