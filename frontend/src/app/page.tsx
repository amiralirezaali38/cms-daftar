"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Building2, Loader2 } from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const status = await api.getSetupStatus();
        if (!active) return;
        if (!status.is_initialized) {
          router.replace("/setup");
          return;
        }
        // Smart redirect: if public portfolio is enabled, showcase it on /
        try {
          const pf = await api.getPublicPortfolio();
          if (active && pf.enabled) {
            router.replace("/portfolio");
            return;
          }
        } catch {}

        try {
          await api.me();
          if (active) router.replace("/admin");
        } catch {
          if (active) router.replace("/login");
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "امکان برقراری ارتباط با سرور API وجود ندارد."
        );
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-gradient-to-br from-slate-50 via-emerald-50/30 to-slate-100">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-8 max-w-md w-full text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-md shadow-emerald-600/20">
          <Building2 className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          سامانه هوشمند مدیریت دفتر فنی
        </h1>
        {error ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm space-y-3">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 transition"
            >
              تلاش مجدد
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 text-slate-600 text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            <span>در حال بررسی وضعیت سامانه...</span>
          </div>
        )}
      </div>
    </main>
  );
}
