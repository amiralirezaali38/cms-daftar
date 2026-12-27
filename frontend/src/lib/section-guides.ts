export interface SectionGuideStep {
  title: string;
  description: string;
  tip?: string;
}

export interface SectionGuideDef {
  id: string;
  routePrefix: string;
  title: string;
  subtitle: string;
  gradient: string;
  emoji: string;
  steps: SectionGuideStep[];
}

export const SECTION_GUIDES: SectionGuideDef[] = [
  {
    id: "dashboard",
    routePrefix: "/admin",
    title: "به پیشخوان هوشمند دفتر فنی خوش آمدید!",
    subtitle: "نمای سریع امروز، صف پروژه‌ها و یادآورهای فوری در یک نگاه",
    gradient: "from-emerald-600 via-teal-600 to-cyan-600",
    emoji: "🏗️",
    steps: [
      {
        title: "صف هوشمند و «توپ در زمین کیست؟»",
        description: "پروژه‌های فعال همیشه بالاتر قرار می‌گیرند و پرونده‌هایی که منتظر کارفرما یا سازمان هستند خودکار کنار می‌روند.",
        tip: "با کلید Ctrl + K در هر صفحه‌ای می‌توانید سریع بین پروژه‌ها و بخش‌ها جستجو کنید.",
      },
      {
        title: "ثبت یادآور ۵ ثانیه‌ای و اعلانات زنده",
        description: "کارهای امروز و اعلان تایید نقشه‌ها یا ارسال فایل همکاران به‌صورت زنده و رنگی روی پیشخوان ظاهر می‌شوند.",
      },
    ],
  },
  {
    id: "projects",
    routePrefix: "/admin/projects",
    title: "مدیریت پروژه‌ها (نمای لیستی و کانبان)",
    subtitle: "پیگیری مرحله‌به‌مرحله پرونده‌ها، نقشه‌ها و لابی اختصاصی کارفرما",
    gradient: "from-emerald-600 via-green-600 to-teal-600",
    emoji: "📁",
    steps: [
      {
        title: "نمای لیستی یا تخته کانبان ۴ ستونه",
        description: "با یک کلیک بین نمای لیستی و نمای کانبان (نوبت دفتر، منتظر کارفرما، منتظر سازمان، تکمیل‌شده) جابه‌جا شوید.",
      },
      {
        title: "همگام‌سازی خودکار با لابی کارفرما",
        description: "به محض آپلود نقشه یا تایید آن توسط کارفرما، درصد پیشرفت و مرحله بعدی خودکار جلو می‌رود.",
        tip: "برای هر پروژه می‌توانید در صفحه جزئیات، فاکتور رسمی A4 و قرارداد آماده چاپ بگیرید.",
      },
    ],
  },
  {
    id: "pricing",
    routePrefix: "/admin/pricing",
    title: "ماشین‌حساب تعرفه رسمی نظام مهندسی",
    subtitle: "محاسبه دقیق حق‌الزحمه طراحی و نظارت ۱۴۰۵/۰۵/۲۴ به تفکیک ۴ رشته",
    gradient: "from-teal-600 via-emerald-600 to-lime-600",
    emoji: "🧮",
    steps: [
      {
        title: "تشخیص خودکار گروه ساختمانی (الف، ب، ج، د)",
        description: "کافی است متراژ و تعداد سقف را وارد کنید؛ سیستم خودکار گروه بالاتر را مطابق جدول رسمی نظام مهندسی تشخیص می‌دهد.",
      },
      {
        title: "ثبت مستقیم پروژه با همین تعرفه",
        description: "پس از محاسبه، با دکمه «ثبت مستقیم پروژه با این تعرفه» تمام اعداد خودکار به فرم پروژه جدید منتقل می‌شوند.",
        tip: "مدیر دفتر می‌تواند نرخ‌های جدول را هر زمان ویرایش و ذخیره کند.",
      },
    ],
  },
  {
    id: "calendar",
    routePrefix: "/admin/calendar",
    title: "تقویم شمسی و هشدار تداخل بازدیدها",
    subtitle: "زمان‌بندی بازدیدهای کارگاهی، جلسات و ددلاین‌ها بدون فراموشی",
    gradient: "from-sky-600 via-blue-600 to-indigo-600",
    emoji: "📅",
    steps: [
      {
        title: "ثبت سریع رویدادهای شمسی",
        description: "بازدیدها، تحویل نقشه‌ها و مراجعات شهرداری/نظام مهندسی را با تاریخ شمسی ثبت کنید.",
        tip: "اگر بیش از ۲ رویداد در یک روز ثبت شود، سیستم خودکار هشدار تداخل می‌دهد.",
      },
    ],
  },
  {
    id: "modules",
    routePrefix: "/admin/modules",
    title: "فروشگاه افزونه‌ها و قابلیت‌ها",
    subtitle: "پنل را دقیقاً به اندازه نیاز دفترتان ساده یا پیشرفته کنید",
    gradient: "from-violet-600 via-purple-600 to-fuchsia-600",
    emoji: "🧩",
    steps: [
      {
        title: "روشن و خاموش کردن آنی هر بخش",
        description: "هر افزونه‌ای (مالی، همکاران، تیم، پیام‌رسان‌ها، مُهر دیجیتال، رزومه) را که نیاز دارید با یک کلیک فعال کنید تا به منو اضافه شود.",
        tip: "هر وقت بخش جدیدی اضافه کنید، بار اول راهنمای کوتاه همان بخش برایتان نمایش داده می‌شود.",
      },
    ],
  },
  {
    id: "messengers",
    routePrefix: "/admin/messengers",
    title: "اتصال هوشمند تلگرام، ایتا و واتساپ",
    subtitle: "ارسال خودکار نقشه‌ها و دریافت و تایید خودکار پاسخ کارفرما و همکار",
    gradient: "from-sky-500 via-cyan-600 to-emerald-600",
    emoji: "💬",
    steps: [
      {
        title: "ارسال دوطرفه و تایید خودکار",
        description: "وقتی نقشه آپلود می‌کنید خودکار در پیام‌رسان ارسال می‌شود؛ و وقتی کارفرما کلمه «تایید» یا همکار فایل خروجی را بفرستد، خودکار در سامانه ثبت و تایید می‌شود!",
        tip: "راهنمای گام‌به‌گام دریافت توکن هر پیام‌رسان زیر کارت همان پیام‌رسان نوشته شده است.",
      },
    ],
  },
  {
    id: "finance",
    routePrefix: "/admin/finance",
    title: "امور مالی، اقساط و سود خالص",
    subtitle: "کنترل دقیق دریافتی‌های کارفرما، پرداختی به همکاران و سود واقعی دفتر",
    gradient: "from-emerald-600 via-green-600 to-amber-600",
    emoji: "💰",
    steps: [
      {
        title: "تفکیک دریافتی کارفرما و هزینه همکاران",
        description: "درآمد هر پروژه و سهم پرداخت‌شده به مهندسین سازه/تاسیسات را ثبت کنید تا سود خالص دفتر به‌صورت نموداری محاسبه شود.",
      },
    ],
  },
  {
    id: "partners",
    routePrefix: "/admin/partners",
    title: "دفترچه مهندسین همکار برون‌سپاری",
    subtitle: "ارجاع کار به مهندسین سازه، برق، مکانیک و دریافت خودکار خروجی",
    gradient: "from-purple-600 via-indigo-600 to-blue-600",
    emoji: "🤝",
    steps: [
      {
        title: "لابی اختصاصی برای هر مهندس همکار",
        description: "یک‌بار مشخصات همکاران را ثبت کنید؛ هنگام ارجاع پروژه، نقشه‌های پایه معماری خودکار برایشان ارسال می‌شود.",
      },
    ],
  },
  {
    id: "team",
    routePrefix: "/admin/team",
    title: "مدیریت تیم داخلی و سطوح دسترسی",
    subtitle: "تعریف همکار فنی، منشی و کارآموز با کنترل کامل دسترسی‌ها",
    gradient: "from-blue-600 via-indigo-600 to-violet-600",
    emoji: "👥",
    steps: [
      {
        title: "ورود با شماره موبایل و دسترسی هوشمند",
        description: "اعضای تیم می‌توانند با نام کاربری یا شماره موبایل وارد شوند. منشی و کارآموز به امور مالی و افزونه‌ها دسترسی ندارند و تعریف پروژه آن‌ها پس از تایید شما فعال می‌شود.",
      },
    ],
  },
  {
    id: "drafts",
    routePrefix: "/admin/drafts",
    title: "کارتابل تایید پیش‌نویس‌ها",
    subtitle: "کنترل نهایی پیش از ارسال پیامک یا انتشار در لابی کارفرما",
    gradient: "from-amber-500 via-orange-600 to-rose-600",
    emoji: "📥",
    steps: [
      {
        title: "تایید یا برگشت با یک کلیک",
        description: "پروژه‌های جدید ثبت‌شده توسط منشی/کارآموز و خروجی نقشه‌ها ابتدا اینجا می‌آیند تا با تایید مهندس یا همکار فنی نهایی شوند.",
      },
    ],
  },
  {
    id: "templates",
    routePrefix: "/admin/templates",
    title: "قالب‌ساز مراحل پروژه",
    subtitle: "طراحی مسیر استاندارد پروژه‌ها با وزن درصدی و زمان‌بندی خودکار",
    gradient: "from-indigo-600 via-violet-600 to-purple-600",
    emoji: "🧱",
    steps: [
      {
        title: "ساخت قالب اختصاصی دفتر شما",
        description: "مراحل هر نوع پروژه (مسکونی، ویلا، بازسازی، نظارت) را یک‌بار بچینید تا در هر پروژه جدید خودکار کپی شود.",
      },
    ],
  },
  {
    id: "sms",
    routePrefix: "/admin/sms",
    title: "الگوهای پیامک و یادآور هوشمند",
    subtitle: "اطلاع‌رسانی خودکار به کارفرما و همکاران بدون پیگیری دستی",
    gradient: "from-teal-600 via-cyan-600 to-sky-600",
    emoji: "📩",
    steps: [
      {
        title: "یادآور خودکار تاخیر (Auto-Nudge)",
        description: "الگوهای پیامک خدماتی را شخصی‌سازی کنید و گزارش ارسال هر پیامک را زنده ببینید.",
      },
    ],
  },
  {
    id: "stamps",
    routePrefix: "/admin/stamps",
    title: "مُهر دیجیتال رسمی روی PDF",
    subtitle: "اعمال خودکار مُهر شفاف و امضا روی نقشه‌های نهایی پس از صدور پروانه",
    gradient: "from-amber-600 via-yellow-600 to-orange-600",
    emoji: "🔏",
    steps: [
      {
        title: "مُهر غیرقابل‌جداشدن (Flatten PDF)",
        description: "تصویر PNG مُهر دفتر را یک‌بار آپلود کنید تا روی نقشه‌های نهایی با تاریخ و کد پرونده به‌صورت امن بنشیند.",
      },
    ],
  },
  {
    id: "reports",
    routePrefix: "/admin/reports",
    title: "صدور شناسنامه حقوقی PDF",
    subtitle: "مستندسازی کامل تاریخچه تاییدیه‌ها، نقشه‌ها و کد QR اصالت پرونده",
    gradient: "from-slate-700 via-slate-800 to-emerald-800",
    emoji: "📄",
    steps: [
      {
        title: "گزارش رسمی قابل ارائه به کارفرما",
        description: "با یک کلیک شناسنامه کامل هر پرونده شامل مراحل، تاریخ تاییدیه‌ها و کد رهگیری را به‌صورت PDF دانلود کنید.",
      },
    ],
  },
  {
    id: "portfolio",
    routePrefix: "/admin/portfolio",
    title: "ویترین عمومی رزومه و نمونه‌کارها",
    subtitle: "نمایش حرفه‌ای پروژه‌های تکمیل‌شده و جذب کارفرمایان جدید",
    gradient: "from-rose-600 via-pink-600 to-purple-600",
    emoji: "🏛️",
    steps: [
      {
        title: "انتشار خودکار پروژه‌های تکمیل‌شده",
        description: "عکس، PDF و توضیحات هر پروژه را مدیریت کنید تا در صفحه عمومی رزومه دفتر شما نمایش داده شود.",
      },
    ],
  },
  {
    id: "leads",
    routePrefix: "/admin/leads",
    title: "درخواست‌های مشاوره مشتریان",
    subtitle: "پیگیری سرنخ‌های ورودی از صفحه عمومی رزومه و تبدیل به پروژه",
    gradient: "from-emerald-600 via-teal-600 to-sky-600",
    emoji: "📞",
    steps: [
      {
        title: "مدیریت سریع مشتریان جدید",
        description: "هر کارفرمایی که از صفحه رزومه درخواست مشاوره ثبت کند، اینجا با شماره تماس و متراژ ملک نمایش داده می‌شود.",
      },
    ],
  },
  {
    id: "settings",
    routePrefix: "/admin/settings",
    title: "تنظیمات سامانه، لایسنس و بکاپ کامل",
    subtitle: "پیکربندی مشخصات دفتر، امنیت و دانلود بکاپ کامل ZIP با یک کلیک",
    gradient: "from-slate-700 via-emerald-700 to-teal-700",
    emoji: "⚙️",
    steps: [
      {
        title: "بکاپ کامل کل پروژه (دیتابیس + همه نقشه‌ها)",
        description: "در پایین همین صفحه می‌توانید هر زمان یک فایل ZIP شامل کل دیتابیس و تمام نقشه‌ها و مدارک سامانه دانلود کنید.",
      },
    ],
  },
];

const STORAGE_KEY = "daftar_seen_guides_v1";

export function getGuideForPath(pathname: string): SectionGuideDef | null {
  // Match most specific prefix first
  const sorted = [...SECTION_GUIDES].sort((a, b) => b.routePrefix.length - a.routePrefix.length);
  for (const g of sorted) {
    if (g.routePrefix === "/admin") {
      if (pathname === "/admin") return g;
    } else if (pathname === g.routePrefix || pathname.startsWith(g.routePrefix + "/")) {
      return g;
    }
  }
  return null;
}

export function hasSeenGuide(id: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw);
    return Array.isArray(list) && list.includes(id);
  } catch {
    return false;
  }
}

export function markGuideSeen(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(id)) {
      list.push(id);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore storage quota errors
  }
}
