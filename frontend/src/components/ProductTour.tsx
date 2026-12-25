"use client";

import { useEffect } from "react";
import { driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";
import { api } from "@/lib/api";
import type { SystemSettings } from "@/lib/settings";

export function startProductTour(settings: SystemSettings) {
  const steps: DriveStep[] = [
    {
      element: '[data-tour="sidebar"]',
      popover: {
        title: "منوی داینامیک سامانه",
        description: "این منو بر اساس ماژول‌های فعال‌شده در ویزارد نصب اولیه به‌صورت هوشمند نمایش داده می‌شود.",
        side: "left",
      },
    },
    {
      element: '[data-tour="nav-projects"]',
      popover: {
        title: "پروژه‌ها و صف هوشمند",
        description: "مدیریت تمام پرونده‌ها، اولویت‌بندی FIFO/سررسید/دستی و پیگیری «توپ در زمین کیست؟».",
        side: "left",
      },
    },
  ];

  if (settings["modules.partners"]) {
    steps.push({
      element: '[data-tour="nav-partners"]',
      popover: {
        title: "مهندسین همکار برون‌سپاری",
        description: "ارجاع پروژه‌ها به همکاران سازه، برق و مکانیک و دریافت فایل از لابی اختصاصی آن‌ها.",
        side: "left",
      },
    });
  }

  if (settings["modules.team"] && settings["team.mode"] === "TEAM") {
    steps.push({
      element: '[data-tour="nav-team"]',
      popover: {
        title: "مدیریت تیم داخلی",
        description: "تعریف منشی، کارآموز و شریک فنی و بررسی کارهای آن‌ها در کارتابل پیش‌نویس‌ها.",
        side: "left",
      },
    });
  }

  steps.push({
    element: '[data-tour="nav-settings"]',
    popover: {
      title: "تنظیمات، مُهر و لایسنس",
      description: "هر زمان بخواهید می‌توانید پاسخ‌های ویزارد، مُهر دیجیتال و وضعیت ماژول‌ها را از این بخش تغییر دهید.",
      side: "left",
    },
  });

  const d = driver({
    showProgress: true,
    allowClose: true,
    nextBtnText: "بعدی",
    prevBtnText: "قبلی",
    doneBtnText: "پایان راهنما",
    popoverClass: "font-sans text-right",
    steps,
    onDestroyed: () => {
      api.saveTourStatus(true, "1.0").catch(() => {});
    },
  });

  d.drive();
}

export default function ProductTourAutoStart({ settings }: { settings: SystemSettings }) {
  useEffect(() => {
    if (!settings["onboarding.tour_completed"]) {
      const t = setTimeout(() => startProductTour(settings), 800);
      return () => clearTimeout(t);
    }
  }, [settings]);

  return null;
}
