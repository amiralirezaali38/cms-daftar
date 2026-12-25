# سامانه هوشمند مدیریت دفتر فنی، پروژه‌ها و لابی کارفرما (فاز ۱ تا ۶)

پلتفرم جامع مدیریت دفتر فنی مهندسی بر اساس معماری **Go (Fiber + GORM) + PostgreSQL + S3 ابر آروان + Next.js (App Router, RTL Persian)**.

## فازهای پیاده‌سازی‌شده

- **فاز ۱:** اسکلت Go + Fiber، PostgreSQL، آداپتور S3 ابر آروان (با Fallback لوکال)، JWT (`httpOnly` cookie)، پشتیبانی `AR-Real-IP` / `X-Forwarded-For`، ویزارد ۶ مرحله‌ای `/setup`، `/login` و `/admin/settings`.
- **فاز ۲:** قالب‌ساز (`workflow_templates`) با Seed خودکار ۴ قالب پیش‌فرض، مدیریت پروژه‌ها، صف هوشمند (`FIFO` / سررسید / دستی)، برچسب «توپ در زمین کیست؟» و تقویم تداخل‌ها (`/admin/calendar`).
- **فاز ۳:** لابی اختصاصی کارفرما (`/lobby` و `/lobby/[token]`)، نسخه‌بندی نقشه‌ها، نمایشگر داخلی با پین‌گذاری و اسلایدر مقایسه قبل/بعد (`DrawingViewer.tsx`)، QR Code و لینک مهمان پیمانکار (`/guest/[token]`).
- **فاز ۴:** مُهر دیجیتال خودکار روی PDF (با پشتیبانی `pdfcpu` در سرور)، هدر واترمارک پیش‌نویس، گزارش بازدید کارگاه موبایل‌فرندلی با فشرده‌سازی عکس و صف آفلاین، و صدور شناسنامه PDF پروژه.
- **فاز ۵:** مدیریت تیم داخلی (`/admin/team`)، کارتابل تایید پیش‌نویس‌ها (`/admin/drafts`)، دفترچه و لابی مهندسین همکار برون‌سپاری (`/admin/partners` و `/partner/[token]`)، ضبط یادداشت صوتی (`MediaRecorder`) و پترن پیامک + یادآور هوشمند (`/admin/sms`).
- **فاز ۶:** ویترین عمومی رزومه و فرم مشاوره (`/portfolio`)، مدیریت درخواست‌ها (`/admin/leads`)، تور راهنمای تعاملی RTL با `driver.js`، پشتیبانی PWA (`manifest.json` و `sw.js`) و مدیریت لایسنس آنلاین/آفلاین با مهلت ۱۴ روزه (`/admin/license`).

## متغیرهای محیطی (`.env`)

```bash
cp .env.example .env
```

متغیرهای کلیدی ابر آروان، پیامک و لایسنس:
- `DATABASE_URL` — آدرس PostgreSQL (DBaaS آروان یا Docker لوکال)
- `STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`
- `SMS_PROVIDER=mock|kavenegar|melipayamak|custom`, `SMS_API_KEY`, `SMS_SENDER`
- `LICENSE_DEV_BYPASS=true|false`, `LICENSE_SERVER_URL`, `LICENSE_OFFLINE_SECRET`

## اجرا با Docker Compose

```bash
docker compose up --build -d
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8080`
- Health Check: `http://localhost:8080/healthz`

> نکته: برای اعمال گرافیکی مُهر روی PDF در کانتینر `backend`، می‌توانید ابزار `pdfcpu` را در `backend/Dockerfile` اضافه کنید. در غیر این صورت سرویس به‌صورت خودکار با Fallback امن کار می‌کند.
