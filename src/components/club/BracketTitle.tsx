import bracketLeft from "@/assets/logo/bracket-left.webp";
import bracketRight from "@/assets/logo/bracket-right.webp";

export function BracketTitle({ id, ar, children }: { id?: string; ar: boolean; children: string }) {
  return (
    <div className="team-title" dir="ltr">
      <img src={bracketLeft} alt="" width={151} height={265} />
      <h1 id={id} dir={ar ? "rtl" : "ltr"}>
        {children}
      </h1>
      <img src={bracketRight} alt="" width={148} height={254} />
    </div>
  );
}
