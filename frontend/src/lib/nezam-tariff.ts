// سازمان نظام مهندسی ساختمان استان اصفهان
// تعرفه رسمی حق‌الزحمه طراحی و نظارت رشته‌های معماری، عمران، تاسیسات الکتریکی و مکانیکی
// ملاک عمل از ۱۴۰۵/۰۵/۲۴ (مبالغ جدول رسمی به ریال در متر مربع؛ خروجی محاسبه‌گر به تومان و ریال)

export type NezamTierKey =
  | "A_1_2"
  | "B_3_5"
  | "C_6_7"
  | "C_8_10"
  | "D_11_12"
  | "D_13_15"
  | "D_16_PLUS";

export type NezamDisciplineKey = "arch" | "civil" | "elec" | "mech";

export type NezamServiceType = "DESIGN" | "SUPERVISION" | "BOTH";

export interface NezamTierRates {
  arch: number;  // معماری (ریال/متر)
  civil: number; // عمران / سازه (ریال/متر)
  elec: number;  // تاسیسات الکتریکی (ریال/متر)
  mech: number;  // تاسیسات مکانیکی (ریال/متر)
  coord: number; // هماهنگ‌کننده (ریال/متر)
}

export interface NezamTariffTable {
  effective_date: string;
  design: Record<NezamTierKey, NezamTierRates>;
  supervision: Record<NezamTierKey, NezamTierRates>;
}

export interface NezamTierMeta {
  key: NezamTierKey;
  group: "الف" | "ب" | "ج" | "د";
  label: string;
  floorsLabel: string;
  areaHint: string;
}

export const NEZAM_TIERS_META: NezamTierMeta[] = [
  { key: "A_1_2", group: "الف", label: "گروه «الف» — ۱ تا ۲ سقف", floorsLabel: "۱ تا ۲ سقف", areaHint: "زیربنا ۱ تا ۶۰۰ متر" },
  { key: "B_3_5", group: "ب", label: "گروه «ب» — ۳ تا ۵ سقف", floorsLabel: "۳ تا ۵ سقف", areaHint: "زیربنا ۶۰۱ تا ۲۰۰۰ متر" },
  { key: "C_6_7", group: "ج", label: "گروه «ج» — ۶ تا ۷ سقف", floorsLabel: "۶ تا ۷ سقف", areaHint: "زیربنا ۲۰۰۱ تا ۵۰۰۰ متر" },
  { key: "C_8_10", group: "ج", label: "گروه «ج» — ۸ تا ۱۰ سقف", floorsLabel: "۸ تا ۱۰ سقف", areaHint: "زیربنا ۲۰۰۱ تا ۵۰۰۰ متر" },
  { key: "D_11_12", group: "د", label: "گروه «د» — ۱۱ تا ۱۲ سقف", floorsLabel: "۱۱ تا ۱۲ سقف", areaHint: "زیربنا بالای ۵۰۰۰ متر" },
  { key: "D_13_15", group: "د", label: "گروه «د» — ۱۳ تا ۱۵ سقف", floorsLabel: "۱۳ تا ۱۵ سقف", areaHint: "زیربنا بالای ۵۰۰۰ متر" },
  { key: "D_16_PLUS", group: "د", label: "گروه «د» — ۱۶ سقف به بالا", floorsLabel: "۱۶ سقف به بالا", areaHint: "زیربنا بالای ۵۰۰۰ متر" },
];

export const NEZAM_DISCIPLINES_META: { key: NezamDisciplineKey; label: string }[] = [
  { key: "arch", label: "معماری" },
  { key: "civil", label: "عمران (سازه)" },
  { key: "elec", label: "تاسیسات الکتریکی" },
  { key: "mech", label: "تاسیسات مکانیکی" },
];

export const DEFAULT_NEZAM_TARIFF: NezamTariffTable = {
  effective_date: "۱۴۰۵/۰۵/۲۴",
  design: {
    A_1_2: { arch: 896141, civil: 1032378, elec: 379952, mech: 407199, coord: 108626 },
    B_3_5: { arch: 1105653, civil: 1279831, elec: 517991, mech: 552826, coord: 172815 },
    C_6_7: { arch: 1209879, civil: 1403702, elec: 623867, mech: 663238, coord: 234041 },
    C_8_10: { arch: 1377340, civil: 1599834, elec: 711373, mech: 755267, coord: 266630 },
    D_11_12: { arch: 1629250, civil: 1900288, elec: 923646, mech: 978156, coord: 380193 },
    D_13_15: { arch: 1925657, civil: 2246600, elec: 1091508, mech: 1155091, coord: 449320 },
    D_16_PLUS: { arch: 1925657, civil: 2246600, elec: 1091508, mech: 1155091, coord: 449320 },
  },
  supervision: {
    A_1_2: { arch: 1094772, civil: 1261335, elec: 464862, mech: 498174, coord: 132765 },
    B_3_5: { arch: 1352582, civil: 1563119, elec: 633124, mech: 675534, coord: 211219 },
    C_6_7: { arch: 1478110, civil: 1715880, elec: 763287, mech: 810234, coord: 286050 },
    C_8_10: { arch: 1683761, civil: 1954798, elec: 869135, mech: 923646, coord: 325880 },
    D_11_12: { arch: 1991630, civil: 2323317, elec: 1128338, mech: 1194978, coord: 464681 },
    D_13_15: { arch: 2353126, civil: 2745314, elec: 1334044, mech: 1412785, coord: 549169 },
    D_16_PLUS: { arch: 2353126, civil: 2745314, elec: 1334044, mech: 1412785, coord: 549169 },
  },
};

const TIER_ORDER: NezamTierKey[] = [
  "A_1_2",
  "B_3_5",
  "C_6_7",
  "C_8_10",
  "D_11_12",
  "D_13_15",
  "D_16_PLUS",
];

/**
 * تعیین گروه ساختمانی مطابق دستورالعمل رسمی نظام مهندسی:
 * - از نظر زیربنا: 1..600 الف | 601..2000 ب | 2001..5000 ج | >5000 د
 * - از نظر طبقات: 1..2 الف | 3..5 ب | 6..7 ج | 8..10 ج | 11..12 د | 13..15 د | >=16 د
 * در صورت تفاوت، گروه بالاتر ملاک عمل است.
 */
export function determineBuildingTier(areaSqm: number, floors: number): NezamTierMeta {
  const area = Math.max(0, Number(areaSqm) || 0);
  const fl = Math.max(1, Number(floors) || 1);

  let floorTier: NezamTierKey = "A_1_2";
  if (fl >= 16) floorTier = "D_16_PLUS";
  else if (fl >= 13) floorTier = "D_13_15";
  else if (fl >= 11) floorTier = "D_11_12";
  else if (fl >= 8) floorTier = "C_8_10";
  else if (fl >= 6) floorTier = "C_6_7";
  else if (fl >= 3) floorTier = "B_3_5";

  let areaTier: NezamTierKey = "A_1_2";
  if (area > 5000) areaTier = "D_11_12";
  else if (area > 2000) areaTier = "C_6_7";
  else if (area > 600) areaTier = "B_3_5";

  const finalKey =
    TIER_ORDER.indexOf(areaTier) > TIER_ORDER.indexOf(floorTier) ? areaTier : floorTier;

  return NEZAM_TIERS_META.find((t) => t.key === finalKey) || NEZAM_TIERS_META[0];
}

export function mergeNezamTariff(saved?: Partial<NezamTariffTable> | null): NezamTariffTable {
  if (!saved) return DEFAULT_NEZAM_TARIFF;
  const design = { ...DEFAULT_NEZAM_TARIFF.design };
  const supervision = { ...DEFAULT_NEZAM_TARIFF.supervision };
  for (const k of TIER_ORDER) {
    if (saved.design?.[k]) design[k] = { ...design[k], ...saved.design[k] };
    if (saved.supervision?.[k]) supervision[k] = { ...supervision[k], ...saved.supervision[k] };
  }
  return {
    effective_date: saved.effective_date || DEFAULT_NEZAM_TARIFF.effective_date,
    design,
    supervision,
  };
}

export function getTierSumRial(rates: NezamTierRates): number {
  return rates.arch + rates.civil + rates.elec + rates.mech;
}

export interface NezamDisciplineBreakdown {
  key: NezamDisciplineKey;
  label: string;
  rateRial: number;
  amountRial: number;
  amountToman: number;
}

export interface NezamFeeResult {
  tier: NezamTierMeta;
  areaSqm: number;
  floors: number;
  serviceType: NezamServiceType;
  disciplines: NezamDisciplineBreakdown[];
  coordinatorRial: number;
  coordinatorToman: number;
  subtotalRial: number;
  subtotalToman: number;
  vatRial: number;
  vatToman: number;
  totalRial: number;
  totalToman: number;
  effectiveRateRialPerSqm: number;
}

export function calculateNezamFee(params: {
  serviceType: NezamServiceType;
  areaSqm: number;
  floors: number;
  disciplines?: NezamDisciplineKey[];
  includeCoordinator?: boolean;
  includeVAT?: boolean;
  tariff?: NezamTariffTable;
}): NezamFeeResult {
  const tariff = params.tariff || DEFAULT_NEZAM_TARIFF;
  const area = Math.max(0, Number(params.areaSqm) || 0);
  const fl = Math.max(1, Number(params.floors) || 1);
  const tier = determineBuildingTier(area, fl);
  const activeDisciplines: NezamDisciplineKey[] =
    params.disciplines && params.disciplines.length > 0
      ? params.disciplines
      : ["arch", "civil", "elec", "mech"];

  const dRates = tariff.design[tier.key];
  const sRates = tariff.supervision[tier.key];

  const getRate = (k: keyof NezamTierRates) => {
    if (params.serviceType === "DESIGN") return dRates[k];
    if (params.serviceType === "SUPERVISION") return sRates[k];
    return dRates[k] + sRates[k];
  };

  const disciplines: NezamDisciplineBreakdown[] = NEZAM_DISCIPLINES_META.filter((d) =>
    activeDisciplines.includes(d.key)
  ).map((d) => {
    const rateRial = getRate(d.key);
    const amountRial = Math.round(rateRial * area);
    return {
      key: d.key,
      label: d.label,
      rateRial,
      amountRial,
      amountToman: Math.round(amountRial / 10),
    };
  });

  const disciplinesTotalRial = disciplines.reduce((sum, d) => sum + d.amountRial, 0);
  const coordinatorRial = params.includeCoordinator ? Math.round(getRate("coord") * area) : 0;
  const subtotalRial = disciplinesTotalRial + coordinatorRial;
  const vatRial = params.includeVAT ? Math.round(subtotalRial * 0.1) : 0;
  const totalRial = subtotalRial + vatRial;
  const effectiveRateRialPerSqm =
    disciplines.reduce((sum, d) => sum + d.rateRial, 0) +
    (params.includeCoordinator ? getRate("coord") : 0);

  return {
    tier,
    areaSqm: area,
    floors: fl,
    serviceType: params.serviceType,
    disciplines,
    coordinatorRial,
    coordinatorToman: Math.round(coordinatorRial / 10),
    subtotalRial,
    subtotalToman: Math.round(subtotalRial / 10),
    vatRial,
    vatToman: Math.round(vatRial / 10),
    totalRial,
    totalToman: Math.round(totalRial / 10),
    effectiveRateRialPerSqm,
  };
}
