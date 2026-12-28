// Drawn in-house so no product is ever shown as a brand or model it is not.
import type { ReactNode } from "react";

const INK = "#14152b", BLUE = "#2336d9", SUN = "#ffe55c", WHITE = "#fff", SHADE = "#e4e6f5", ROSE = "#f48fb4";
const Shadow = ({ x = 100, w = 60 }: { x?: number; w?: number }) => <ellipse cx={x} cy="138" rx={w} ry="5" fill={INK} opacity="0.16" />;

const ART: [RegExp, ReactNode][] = [
  [/refrigerator/, <>
    <Shadow w={44} />
    <rect x="66" y="12" width="68" height="124" rx="8" fill={WHITE} /><path d="M120 12h6a8 8 0 0 1 8 8v108a8 8 0 0 1-8 8h-6z" fill={SHADE} />
    <path d="M66 54h68" stroke={INK} strokeWidth="2.5" /><rect x="73" y="32" width="4.5" height="15" rx="2" fill={INK} /><rect x="73" y="62" width="4.5" height="28" rx="2" fill={INK} />
    <rect x="92" y="24" width="15" height="15" rx="2" fill={SUN} transform="rotate(-6 99 31)" /><circle cx="99" cy="80" r="5" fill={ROSE} /><rect x="92" y="83" width="16" height="20" rx="1.5" fill={BLUE} />
    <path d="M96 89h8M96 94h8" stroke={WHITE} strokeWidth="1.8" />
  </>],
  [/air-cond/, <>
    <rect x="30" y="30" width="140" height="48" rx="10" fill={WHITE} /><path d="M30 62h140v6a10 10 0 0 1-10 10H40a10 10 0 0 1-10-10z" fill={SHADE} /><path d="M44 68h112" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    <rect x="136" y="40" width="22" height="11" rx="3" fill={BLUE} /><circle cx="44" cy="45" r="3" fill={SUN} />
    {[62, 86, 110, 134].map((x, i) => <path key={x} d={`M${x} 90q-9 11 0 22t0 22`} fill="none" stroke={i % 2 ? WHITE : BLUE} strokeWidth="5" strokeLinecap="round" />)}
  </>],
  [/laptop/, <>
    <Shadow w={82} /><rect x="42" y="26" width="116" height="80" rx="8" fill={INK} /><rect x="49" y="33" width="102" height="66" rx="3" fill={BLUE} />
    <rect x="58" y="43" width="42" height="7" rx="3.5" fill={WHITE} /><rect x="58" y="56" width="28" height="7" rx="3.5" fill={ROSE} /><path d="M112 88V68M122 88V56M132 88V74" stroke={SUN} strokeWidth="7" />
    <path d="M24 106h152l-7 16a8 8 0 0 1-8 5H39a8 8 0 0 1-8-5z" fill={WHITE} /><path d="M84 106h32l-3 7H87z" fill={SHADE} />
  </>],
  [/smartphone|mobile/, <>
    <Shadow w={34} /><g transform="rotate(8 100 75)"><rect x="70" y="10" width="62" height="124" rx="13" fill={INK} /><rect x="75" y="15" width="52" height="114" rx="9" fill={BLUE} /><circle cx="101" cy="23" r="3" fill={INK} />
      <rect x="83" y="40" width="36" height="30" rx="6" fill={SUN} /><rect x="83" y="77" width="36" height="8" rx="4" fill={WHITE} /><rect x="83" y="91" width="22" height="8" rx="4" fill={ROSE} /></g>
  </>],
  [/tablet/, <><Shadow w={70} /><rect x="34" y="22" width="132" height="98" rx="10" fill={INK} /><rect x="42" y="30" width="116" height="82" rx="4" fill={BLUE} /><circle cx="78" cy="62" r="17" fill={SUN} /><path d="M42 112l36-30 24 18 30-34 26 22v24z" fill={ROSE} /></>],
  [/television/, <><Shadow w={56} /><rect x="22" y="22" width="156" height="92" rx="7" fill={INK} /><rect x="28" y="28" width="144" height="80" rx="3" fill={BLUE} /><circle cx="132" cy="54" r="13" fill={SUN} /><path d="M28 108l44-42 30 26 22-18 48 34z" fill={ROSE} /><path d="M70 114l-8 22M130 114l8 22" stroke={INK} strokeWidth="6" strokeLinecap="round" /></>],
  [/washing/, <><Shadow w={52} /><rect x="54" y="16" width="92" height="120" rx="9" fill={WHITE} /><path d="M54 40V25a9 9 0 0 1 9-9h74a9 9 0 0 1 9 9v15z" fill={SHADE} /><circle cx="70" cy="28" r="5" fill={BLUE} /><rect x="108" y="24" width="28" height="8" rx="4" fill={INK} /><circle cx="100" cy="86" r="34" fill={INK} /><circle cx="100" cy="86" r="26" fill={BLUE} /><path d="M74.500 90q13-12 25.500 0t25.500 0a26 26 0 0 1-51 0z" fill={WHITE} opacity=".85" /><circle cx="92" cy="74" r="5" fill={SUN} /></>],
  [/kitchen/, <><Shadow w={72} /><rect x="28" y="38" width="144" height="92" rx="9" fill={WHITE} /><rect x="38" y="49" width="94" height="70" rx="6" fill={INK} /><rect x="46" y="57" width="78" height="54" rx="3" fill={SUN} /><path d="M62 98h46l-5 9H67z" fill={BLUE} /><path d="M76 90q-5-6 0-12M94 90q-5-6 0-12" stroke={WHITE} strokeWidth="4" fill="none" strokeLinecap="round" /><rect x="142" y="52" width="20" height="13" rx="3" fill={BLUE} />{[78, 92, 106].map((y) => <circle key={y} cx="152" cy={y} r="4.500" fill={y === 78 ? ROSE : SHADE} />)}</>],
  [/camera/, <><Shadow w={62} /><path d="M78 36l7-13h32l7 13z" fill={INK} /><rect x="34" y="36" width="132" height="92" rx="12" fill={INK} /><path d="M34 58h132v40H34z" fill={ROSE} /><circle cx="100" cy="80" r="35" fill={WHITE} /><circle cx="100" cy="80" r="26" fill={BLUE} /><circle cx="91" cy="71" r="8" fill={WHITE} opacity=".7" /><rect x="144" y="43" width="14" height="9" rx="3" fill={SUN} /></>],
  [/headphone/, <><path d="M50 92V74a50 50 0 0 1 100 0v18" fill="none" stroke={INK} strokeWidth="11" strokeLinecap="round" /><rect x="36" y="80" width="30" height="50" rx="13" fill={BLUE} /><rect x="134" y="80" width="30" height="50" rx="13" fill={BLUE} /><rect x="58" y="84" width="14" height="42" rx="7" fill={SUN} /><rect x="128" y="84" width="14" height="42" rx="7" fill={SUN} /></>],
  [/furniture|bedding/, <><Shadow w={82} /><path d="M44 126v10M156 126v10" stroke={INK} strokeWidth="7" strokeLinecap="round" /><rect x="40" y="42" width="120" height="60" rx="16" fill={BLUE} /><rect x="24" y="68" width="32" height="60" rx="14" fill={BLUE} /><rect x="144" y="68" width="32" height="60" rx="14" fill={BLUE} /><rect x="52" y="86" width="96" height="40" rx="8" fill={WHITE} /><path d="M100 86v40" stroke={SHADE} strokeWidth="3" /><rect x="60" y="58" width="32" height="32" rx="6" fill={SUN} transform="rotate(-10 76 74)" /></>],
  [/vehicle/, <><Shadow w={76} /><circle cx="54" cy="110" r="25" fill="none" stroke={INK} strokeWidth="8" /><circle cx="148" cy="110" r="25" fill="none" stroke={INK} strokeWidth="8" /><path d="M54 110l24-42h48l22 42M126 68l-8-24h-16" fill="none" stroke={BLUE} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" /><path d="M78 68h48l-18 34H84z" fill={SUN} /><rect x="54" y="56" width="36" height="12" rx="6" fill={INK} /></>],
  [/fashion/, <><Shadow w={46} /><path d="M76 22l-40 22 13 28 15-7v68h72V65l15 7 13-28-40-22q-24 18-48 0z" fill={WHITE} /><path d="M64 88h72v16H64z" fill={BLUE} /><path d="M76 22q24 18 48 0l-6-3q-18 12-36 0z" fill={ROSE} /></>],
];
const BOX = <><Shadow w={62} /><path d="M100 22l58 28v58l-58 28-58-28V50z" fill={SUN} /><path d="M100 78l58-28v58l-58 28z" fill={BLUE} /><path d="M100 78L42 50l58-28 58 28z" fill={WHITE} /><path d="M71 36l58 28v18l-14 6V71L57 43z" fill={ROSE} /></>;

export function ProductArt({ categoryId, className }: { categoryId: string; className?: string }) {
  return <svg viewBox="0 0 200 150" className={className} aria-hidden>{ART.find(([re]) => re.test(categoryId))?.[1] ?? BOX}</svg>;
}
