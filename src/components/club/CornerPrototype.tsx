import { useState } from "react";
import "./corner-prototype.css";
import { PrototypeBar } from "./PrototypeBar";

const options = [
  { id: "square", ar: "مربعة (الحالية)", en: "Square (now)" },
  { id: "b24", ar: "B بانحناء 24", en: "B, radius 24" },
  { id: "b18", ar: "B بانحناء 18", en: "B, radius 18" },
  { id: "b12", ar: "B بانحناء 12", en: "B, radius 12" },
  { id: "all", ar: "D. الأربع زوايا", en: "D, all four" },
] as const;

export function CornerPrototype({ ar }: { ar: boolean }) {
  const [corners, setCorners] = useState("square");

  return (
    <PrototypeBar
      param="corners"
      options={options}
      value={corners}
      onChange={setCorners}
      question={ar ? "هلا: أي زوايا للبطاقة؟" : "Hala: which card corners?"}
      ar={ar}
    />
  );
}
