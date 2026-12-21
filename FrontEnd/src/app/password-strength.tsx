// Shared by the signup form and the dashboard's Change Password card, so both
// judge a password the same way and show the same three-segment bar.

import { STR, type Lang } from "@/app/app-types";

export function calcStrength(p: string): 0 | 1 | 2 | 3 {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12 || (/[A-Z]/.test(p) && /[0-9]/.test(p))) s++;
  if (/[^A-Za-z0-9]/.test(p) && p.length >= 8) s++;
  return Math.min(s, 3) as 0 | 1 | 2 | 3;
}

const STR_COLOR = ["", "#ef4444", "#f59e0b", "#1FA65C"] as const;
const LABEL_KEY = ["", "strengthWeak", "strengthFair", "strengthStrong"] as const;

/* `lang` is optional and defaults to English because the sign-up form, which
   is not translated yet, shares this bar with the dashboard, which is. */
export const StrengthBar = ({ value, lang = "en" }: { value: string; lang?: Lang }) => {
  const s = calcStrength(value);
  if (!value) return null;
  return (
    <div className="mt-2.5 space-y-1">
      <div className="flex gap-1">
        {[1, 2, 3].map(i => (
          <div key={i} className="h-1 flex-1 rounded-full transition-all duration-300"
            style={{ background: i <= s ? STR_COLOR[s] : "#e5e7eb" }}/>
        ))}
      </div>
      <p className="text-[11px] font-bold transition-colors duration-200"
        style={{ color: STR_COLOR[s] }}>{s > 0 ? STR[lang][LABEL_KEY[s] as Exclude<typeof LABEL_KEY[number], "">] : ""}</p>
    </div>
  );
};
