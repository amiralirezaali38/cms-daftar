"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  Calculator,
  CalendarDays,
  FileText,
  FolderKanban,
  Handshake,
  HelpCircle,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PhoneCall,
  Puzzle,
  Search,
  Settings,
  Smartphone,
  Stamp,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { api, type UserProfile } from "@/lib/api";
import { DEFAULT_SYSTEM_SETTINGS, type SystemSettings } from "@/lib/settings";
import SectionGuideOverlay from "@/components/SectionGuideOverlay";
import LiveNotifications from "@/components/LiveNotifications";
import CommandPalette from "@/components/CommandPalette";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
  allowedRoles?: Array<UserProfile["role"]>;
  badge?: string;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("daftar-theme") : null;
    if (saved === "dark") {
      setDarkMode(true);
      document.documentElement.classList.add("dark");
    }
  }, []);

  const toggleDarkMode = () => {
    const next = !darkMode;
    const applyTheme = () => {
      setDarkMode(next);
      document.documentElement.classList.toggle("dark", next);
      localStorage.setItem("daftar-theme", next ? "dark" : "light");
    };

    if (typeof document !== "undefined" && "startViewTransition" in document) {
      const root = document.documentElement;
      root.classList.remove("theme-to-dark", "theme-to-light");
      root.classList.add(next ? "theme-to-dark" : "theme-to-light");
      const vt = (
        document as unknown as {
          startViewTransition: (cb: () => void) => { finished: Promise<void> };
        }
      ).startViewTransition(applyTheme);
      vt.finished.finally(() => {
        root.classList.remove("theme-to-dark", "theme-to-light");
      });
    } else {
      applyTheme();
    }
  };
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [meRes, settingsRes] = await Promise.all([api.me(), api.getSettings()]);
        if (!active) return;
        setUser(meRes.user);
        setSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...settingsRes.settings });
        setLoading(false);
      } catch {
        if (active) router.replace("/login");
      }
    }
    load();
    const onSettingsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<SystemSettings>).detail;
      if (detail) setSettings((prev) => ({ ...prev, ...detail }));
    };
    window.addEventListener("daftar-settings-updated", onSettingsUpdated);
    return () => {
      active = false;
      window.removeEventListener("daftar-settings-updated", onSettingsUpdated);
    };
  }, [router, pathname]);

  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api.logout();
    } catch {
      // ignore network error and force redirect
    }
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    } else {
      router.replace("/login");
    }
  };

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    router.push(q ? `/admin/projects?q=${encodeURIComponent(q)}` : "/admin/projects");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-slate-600 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span>در حال بارگذاری پنل مدیریت...</span>
        </div>
      </div>
    );
  }

  const role = user?.role || "INTERN";
  const isRoleAllowed = (allowed?: Array<UserProfile["role"]>) =>
    !allowed || allowed.includes(role);

  const allNavItems: NavItem[] = [
    { href: "/admin", label: "پیشخوان", icon: LayoutDashboard, visible: true },
    { href: "/admin/projects", label: "پروژه‌ها", icon: FolderKanban, visible: true },
    {
      href: "/admin/pricing",
      label: "ماشین‌حساب تعرفه",
      icon: Calculator,
      visible: settings["modules.pricing"] !== false,
    },
    {
      href: "/admin/calendar",
      label: "تقویم و یادآورها",
      icon: CalendarDays,
      visible: Boolean(settings["workflow.conflict_calendar"]),
    },
    {
      href: "/admin/modules",
      label: "افزونه‌ها و قابلیت‌ها",
      icon: Puzzle,
      visible: true,
      allowedRoles: ["OWNER"],
    },
    {
      href: "/admin/messengers",
      label: "اتصال پیام‌رسان‌ها",
      icon: MessageSquare,
      visible: Boolean(settings["modules.telegram"] || settings["modules.eitaa"] || settings["modules.whatsapp"]),
      allowedRoles: ["OWNER"],
    },
    {
      href: "/admin/templates",
      label: "قالب‌ساز مراحل",
      icon: Layers,
      visible: Boolean(settings["modules.templates"]),
      allowedRoles: ["OWNER", "TECH_PARTNER"],
    },
    {
      href: "/admin/finance",
      label: "امور مالی و اقساط",
      icon: Wallet,
      visible: Boolean(settings["modules.finance"]),
      allowedRoles: ["OWNER", "TECH_PARTNER"],
    },
    {
      href: "/admin/partners",
      label: "همکاران برون‌سپاری",
      icon: Handshake,
      visible: Boolean(settings["modules.partners"]),
      allowedRoles: ["OWNER", "TECH_PARTNER", "SECRETARY"],
    },
    {
      href: "/admin/team",
      label: "تیم و دسترسی‌ها",
      icon: Users,
      visible: Boolean(settings["modules.team"]),
      allowedRoles: ["OWNER"],
    },
    {
      href: "/admin/drafts",
      label: "کارتابل پیش‌نویس‌ها",
      icon: Inbox,
      visible: Boolean(settings["modules.drafts"]) || Boolean(settings["modules.team"]),
    },
    {
      href: "/admin/sms",
      label: "پیامک و یادآور هوشمند",
      icon: MessageSquare,
      visible: Boolean(settings["modules.sms_panel"]),
      allowedRoles: ["OWNER", "TECH_PARTNER"],
    },
    {
      href: "/admin/stamps",
      label: "مُهر دیجیتال",
      icon: Stamp,
      visible: Boolean(settings["modules.digital_stamp"]),
      allowedRoles: ["OWNER"],
    },
    {
      href: "/admin/reports",
      label: "شناسنامه PDF",
      icon: FileText,
      visible: Boolean(settings["modules.pdf_report"]),
      allowedRoles: ["OWNER", "TECH_PARTNER"],
    },
    {
      href: "/admin/portfolio",
      label: "ویترین رزومه",
      icon: Briefcase,
      visible: Boolean(settings["modules.portfolio"]),
      allowedRoles: ["OWNER", "TECH_PARTNER", "SECRETARY"],
    },
    {
      href: "/admin/leads",
      label: "درخواست‌های مشاوره",
      icon: PhoneCall,
      visible: Boolean(settings["modules.portfolio"]),
      allowedRoles: ["OWNER", "TECH_PARTNER", "SECRETARY"],
    },
    {
      href: "/admin/license",
      label: "مدیریت لایسنس",
      icon: KeyRound,
      visible: true,
      allowedRoles: ["OWNER"],
    },
    {
      href: "/admin/settings",
      label: "تنظیمات سامانه",
      icon: Settings,
      visible: true,
      allowedRoles: ["OWNER"],
    },
  ];
  const navItems = allNavItems.filter((item) => item.visible && isRoleAllowed(item.allowedRoles));

  const ROLE_ROUTE_GUARDS: Array<{ prefix: string; allowed: Array<UserProfile["role"]> }> = [
    { prefix: "/admin/modules", allowed: ["OWNER"] },
    { prefix: "/admin/messengers", allowed: ["OWNER"] },
    { prefix: "/admin/team", allowed: ["OWNER"] },
    { prefix: "/admin/settings", allowed: ["OWNER"] },
    { prefix: "/admin/license", allowed: ["OWNER"] },
    { prefix: "/admin/stamps", allowed: ["OWNER"] },
    { prefix: "/admin/finance", allowed: ["OWNER", "TECH_PARTNER"] },
    { prefix: "/admin/reports", allowed: ["OWNER", "TECH_PARTNER"] },
    { prefix: "/admin/templates", allowed: ["OWNER", "TECH_PARTNER"] },
    { prefix: "/admin/sms", allowed: ["OWNER", "TECH_PARTNER"] },
    { prefix: "/admin/partners", allowed: ["OWNER", "TECH_PARTNER", "SECRETARY"] },
    { prefix: "/admin/portfolio", allowed: ["OWNER", "TECH_PARTNER", "SECRETARY"] },
    { prefix: "/admin/leads", allowed: ["OWNER", "TECH_PARTNER", "SECRETARY"] },
    { prefix: "/admin/projects/new", allowed: ["OWNER", "TECH_PARTNER", "SECRETARY", "INTERN"] },
  ];
  const matchedGuard = ROLE_ROUTE_GUARDS.find((g) => pathname.startsWith(g.prefix));
  const isAccessDenied = Boolean(matchedGuard && !matchedGuard.allowed.includes(role));

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100">
      <div className="p-5 border-b border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {settings["office.logo_url"] ? (
            <img
              src={api.resolveMediaUrl(settings["office.logo_url"])}
              alt="لوگو"
              className="w-10 h-10 rounded-xl object-contain bg-white p-1 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-white" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-bold text-sm truncate">
              {settings["office.name"] || "دفتر فنی"}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {user?.name} ({user?.role})
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white"
          aria-label="بستن منو"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="منوی اصلی" data-tour="sidebar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/admin"
              ? pathname === "/admin"
              : !item.href.includes("#") && pathname.startsWith(item.href);
          const tourKey =
            item.href === "/admin/projects"
              ? "nav-projects"
              : item.href === "/admin/partners"
              ? "nav-partners"
              : item.href === "/admin/team"
              ? "nav-team"
              : item.href === "/admin/settings"
              ? "nav-settings"
              : undefined;
          return (
            <Link
              key={item.href}
              href={item.href}
              data-tour={tourKey}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                isActive
                  ? "bg-emerald-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            window.dispatchEvent(new CustomEvent("daftar-replay-section-guide"));
          }}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-emerald-300 hover:bg-slate-800 transition cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
          <span>مشاهده مجدد راهنما</span>
        </button>
        <button
          type="button"
          disabled={loggingOut}
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-red-300 hover:bg-red-950/50 hover:text-red-200 disabled:opacity-60 transition cursor-pointer"
        >
          {loggingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
          <span>{loggingOut ? "در حال خروج..." : "خروج از حساب"}</span>
        </button>
      </div>
    </div>
  );

  const pageTitle = (() => {
    if (pathname === "/admin/modules") return "افزونه‌ها و قابلیت‌ها";
    if (pathname === "/admin/messengers") return "اتصال پیام‌رسان‌ها";
    if (pathname === "/admin/pricing") return "ماشین‌حساب آنلاین تعرفه";
    if (pathname === "/admin/settings") return "تنظیمات و Feature Flags";
    if (pathname.startsWith("/admin/projects/new")) return "ثبت پروژه جدید";
    if (pathname.startsWith("/admin/projects/")) return "مدیریت مراحل پروژه";
    if (pathname.startsWith("/admin/projects")) return "پروژه‌ها و صف هوشمند";
    if (pathname.startsWith("/admin/templates")) return "قالب‌ساز مراحل";
    if (pathname.startsWith("/admin/calendar")) return "تقویم تداخل‌ها";
    if (pathname.startsWith("/admin/team")) return "مدیریت تیم داخلی";
    if (pathname.startsWith("/admin/drafts")) return "کارتابل پیش‌نویس‌ها";
    if (pathname.startsWith("/admin/partners")) return "مهندسین همکار";
    if (pathname.startsWith("/admin/sms")) return "پیامک و یادآور هوشمند";
    if (pathname.startsWith("/admin/portfolio")) return "ویترین رزومه";
    if (pathname.startsWith("/admin/leads")) return "درخواست‌های مشاوره";
    if (pathname.startsWith("/admin/license")) return "مدیریت لایسنس";
    return "پیشخوان مدیریت";
  })();

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="hidden lg:block w-72 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="باز کردن منو"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-bold text-slate-900 truncate">{pageTitle}</h1>
          </div>

          <form onSubmit={handleQuickSearch} className="hidden sm:flex items-center max-w-sm w-full relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
            <input
              type="search"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder="جستجوی سریع: نام، کد ملی، موبایل، کد پروژه..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 py-2 text-xs focus:bg-white transition"
            />
          </form>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("daftar-open-command-palette"))}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 text-xs font-medium hover:bg-slate-100 cursor-pointer"
              title="جستجوی سریع (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5" />
              <kbd className="font-mono text-[10px] px-1 py-0.5 rounded bg-white border border-slate-200">Ctrl+K</kbd>
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              className="p-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label={darkMode ? "حالت روز" : "حالت شب"}
              title={darkMode ? "حالت روز" : "حالت شب"}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {isAccessDenied ? (
            <div className="max-w-lg mx-auto my-12 bg-white border border-red-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto font-bold text-xl">
                !
              </div>
              <h2 className="text-lg font-bold text-slate-900">عدم دسترسی به این بخش</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                نقش کاربری شما (<strong>{role}</strong>) اجازه مشاهده یا تغییر این صفحه را ندارد.
              </p>
              <Link
                href="/admin"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
              >
                بازگشت به پیشخوان
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      <CommandPalette />
      <LiveNotifications />
      {!isAccessDenied && <SectionGuideOverlay pathname={pathname} />}
    </div>
  );
}
