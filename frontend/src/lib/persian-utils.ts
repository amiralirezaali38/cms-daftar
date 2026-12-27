const ONES = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"];
const TEENS = ["ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"];
const TENS = ["", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"];
const HUNDREDS = ["", "صد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"];
const SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیون"];

function threeDigitsToPersian(num: number): string {
  const parts: string[] = [];
  const h = Math.floor(num / 100);
  const rem = num % 100;
  if (h > 0) parts.push(HUNDREDS[h]);
  if (rem >= 10 && rem < 20) {
    parts.push(TEENS[rem - 10]);
  } else {
    const t = Math.floor(rem / 10);
    const o = rem % 10;
    if (t > 0) parts.push(TENS[t]);
    if (o > 0) parts.push(ONES[o]);
  }
  return parts.join(" و ");
}

export function numberToPersianWords(input: number): string {
  const n = Math.floor(Math.abs(Number(input) || 0));
  if (n === 0) return "صفر";
  const groups: string[] = [];
  let temp = n;
  let scaleIdx = 0;
  while (temp > 0 && scaleIdx < SCALES.length) {
    const chunk = temp % 1000;
    if (chunk > 0) {
      const words = threeDigitsToPersian(chunk);
      const scale = SCALES[scaleIdx];
      groups.unshift(scale ? `${words} ${scale}` : words);
    }
    temp = Math.floor(temp / 1000);
    scaleIdx++;
  }
  return groups.join(" و ");
}

export function buildWhatsAppUrl(phone: string | undefined, text: string): string {
  const digits = (phone || "").replace(/[^\d]/g, "");
  let normalized = digits;
  if (normalized.startsWith("0")) {
    normalized = "98" + normalized.slice(1);
  } else if (normalized.length === 10 && normalized.startsWith("9")) {
    normalized = "98" + normalized;
  }
  const encoded = encodeURIComponent(text);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
