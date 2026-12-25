"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BellRing, X } from "lucide-react";
import { api } from "@/lib/api";

interface LiveNotif {
  id: string;
  type: "PARTNER_SUBMITTED" | "CLIENT_APPROVED" | "CLIENT_REVISION" | "CLIENT_DOC_UPLOADED" | "DRAFT_PENDING";
  title: string;
  message: string;
  project_id: string;
  project_code?: string;
  project_title?: string;
  href: string;
  created_at: string;
}

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore audio autoplay blocks safely
  }
}

export default function LiveNotifications() {
  const [toasts, setToasts] = useState<LiveNotif[]>([]);
  const seenIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    let active = true;

    const poll = async () => {
      try {
        const res = await api.getNotifications();
        if (!active) return;
        const list = (res.notifications || []) as LiveNotif[];

        if (seenIdsRef.current === null) {
          // First load: remember existing notifications so we don't spam on page open
          seenIdsRef.current = new Set(list.map((n) => n.id));
          return;
        }

        const fresh = list.filter((n) => !seenIdsRef.current!.has(n.id));
        if (fresh.length > 0) {
          fresh.forEach((n) => seenIdsRef.current!.add(n.id));
          setToasts((prev) => [...fresh, ...prev].slice(0, 4));
          playNotificationChime();

          if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            fresh.forEach((n) => {
              new Notification(n.title, {
                body: `${n.project_code ? n.project_code + " — " : ""}${n.message}`,
              });
            });
          }
        }
      } catch {
        // Silent retry on transient polling failure
      }
    };

    poll();
    const timer = setInterval(poll, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 sm:bottom-4 left-4 z-40 flex flex-col gap-3 w-[340px] max-w-[92vw]"
      role="status"
      aria-live="assertive"
    >
      {toasts.map((n) => {
        const borderClass =
          n.type === "CLIENT_REVISION"
            ? "border-red-400 bg-red-50 text-red-950"
            : n.type === "CLIENT_DOC_UPLOADED"
            ? "border-blue-400 bg-blue-50 text-blue-950"
            : "border-amber-400 bg-amber-50 text-amber-950";
        return (
          <div
            key={n.id}
            className={`rounded-2xl border-2 shadow-2xl p-4 space-y-2.5 animate-in slide-in-from-bottom-4 ${borderClass}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-xs">
                <BellRing className="w-4 h-4 shrink-0 animate-bounce" />
                <span>{n.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== n.id))}
                className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
                aria-label="بستن اعلان"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {(n.project_code || n.project_title) && (
              <div className="text-[11px] font-bold opacity-80">
                پروژه: {n.project_code} {n.project_title ? `— ${n.project_title}` : ""}
              </div>
            )}
            <p className="text-xs leading-relaxed opacity-90">{n.message}</p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <Link
                href={n.href || "/admin/projects"}
                onClick={() => {
                  api.markNotificationRead(n.id).catch(() => {});
                  setToasts((prev) => prev.filter((x) => x.id !== n.id));
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800"
              >
                باز کردن و اقدام
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
