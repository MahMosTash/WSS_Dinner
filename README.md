# WSS Dinner — سامانه هماهنگی شام عوامل WSS

سامانه کامل مدیریت شام عوامل سلسله سمینارهای زمستانه دانشگاه صنعتی شریف (WSS)؛ شامل احراز هویت شرکت‌کنندگان بدون ثبت‌نام عمومی، گروه‌بندی (عمومی و خصوصی)، تجمیع بودجه، مدیریت مهمان همراه (پلاس‌وان)، منوی رستوران، بارگذاری و بررسی رسید پرداخت اضافه، قفل شدن تغییرات پس از مهلت (Asia/Tehran)، پنل مدیریت و خروجی اکسل/CSV.

## پشته فنی

- **Next.js 16** (App Router، Server Actions، Route Handlers، Proxy) + **React 19** + **TypeScript**
- **Tailwind CSS v4** با سیستم طراحی اختصاصی برگرفته از هویت بصری WSS و فونت فارسی **Vazirmatn** (OFL، میزبانی محلی)
- **Prisma 7** + **SQLite** (`@prisma/adapter-better-sqlite3`) با تراکنش‌های اتمی و کنترل هم‌زمانی خوش‌بینانه (`DinnerOrder.version`)
- **Argon2id** (`@node-rs/argon2`) برای هش رمز عبور + نشست‌های کوکی HttpOnly
- **ExcelJS** برای تولید خروجی‌های اکسل راست‌به‌چپ و CSV دارای UTF-8 BOM و محافظت در برابر تزریق فرمول
- **Vitest** برای تست‌های واحد و یکپارچه
- **Telethon** (در محیط ایزوله `tools/.venv`) برای ورود فقط‌خواندنی اعضای گروه تلگرام

## راه‌اندازی محلی (توسعه و اجرا)

### ۱. پیش‌نیازها

- Node.js 22 یا 24+
- Python 3.11+ و `uv` (فقط در صورت استفاده از اسکریپت ورود از تلگرام)

### ۲. پیکربندی محیط

یک فایل `.env` بر اساس `.env.example` بسازید:

```bash
cp .env.example .env
```

مقادیر ضروری را تنظیم کنید:

- `DATABASE_URL`: مسیر فایل SQLite (پیش‌فرض: `file:./private/wss-dinner.db`)
- `SETUP_SECRET`: یک کلید تصادفی قوی (مثلاً خروجی `openssl rand -hex 24`) برای ایجاد نخستین حساب مدیر
- `RECEIPT_DIR`: مسیر خصوصی ذخیره رسیدهای پرداخت (خارج از `public/`)
- `CREDENTIAL_EXPORT_DIR`: مسیر خصوصی ذخیره فایل خروجی رمزهای موقت (خارج از `public/`)
- `COOKIE_SECURE`: در محیط لوکال روی HTTP مقدار `false` و در محیط تولید روی HTTPS مقدار `true`

### ۳. نصب وابستگی‌ها و پایگاه داده

```bash
npm install
npm run db:generate
npm run db:deploy
```

برای بارگذاری منوی رسمی **میخوش — شعبه آیت‌الله کاشانی** (۱۵۳ آیتم همراه با ۱۳۱ تصویر غذا و تنظیمات پیش‌فرض رویداد):

```bash
npm run db:seed
```

### ۴. اجرا

حالت توسعه:

```bash
npm run dev
```

حالت تولید:

```bash
npm run build
npm run start
```

نشانی محلی: `http://localhost:3000`

## راه‌اندازی امن نخستین حساب مدیر

هیچ حساب مدیر پیش‌فرضی در کد قرار ندارد.

1. مقدار `SETUP_SECRET` را در `.env` قرار دهید و برنامه را اجرا کنید.
2. به نشانی `http://localhost:3000/setup` بروید.
3. کلید `SETUP_SECRET`، نام نمایشی، نام کاربری و رمز عبور قوی (حداقل ۱۲ کاراکتر) را وارد کنید.
4. به‌محض ساخته شدن نخستین حساب مدیر، صفحه `/setup` به‌طور کامل قفل می‌شود.
5. پس از ورود به `/admin/settings`، رستوران، بودجه پیش‌فرض، مهلت سفارش (به وقت تهران)، شماره کارت بانکی و گزینه «باز بودن ثبت سفارش» را تنظیم کنید، و در `/admin/menu` قیمت‌ها را بررسی و منو را منتشر کنید.

## ورود شرکت‌کنندگان (تلگرام و CSV)

### الف) ورود فقط‌خواندنی از گروه تلگرام (`WSS 10 All staff`)

اسکریپت `tools/telegram_import.py` کاملاً مستقل از وب‌اپلیکیشن است، هرگز پیامی ارسال نمی‌کند، عضو اضافه نمی‌کند و شماره تلفن یا پیام‌ها را نمی‌خواند.

```bash
# اجرا با uv بدون نیاز به نصب venv داخل پوشه وب‌اپلیکیشن:
TELEGRAM_API_ID="..." \
TELEGRAM_API_HASH="..." \
TELEGRAM_SESSION_PATH="/path/to/your/personal.session" \
uv run --with telethon --with python-dotenv tools/telegram_import.py --group-title "WSS 10 All staff" \
  | npm run import:participants
```

- اجرای مجدد کاملاً **idempotent** است: کاربران تکراری ساخته نمی‌شوند و رمز عبور یا سفارش‌های موجود هرگز بازنویسی نمی‌شوند.
- رمزهای موقت تصادفی (CSPRNG) فقط در فایل خصوصی CSV زیر `private/credentials/` با دسترسی `0600` ذخیره می‌شوند و هرگز در ترمینال چاپ یا به Git اضافه نمی‌شوند.
- هر شرکت‌کننده در اولین ورود ملزم به تغییر رمز موقت است.

### ب) ورود جایگزین از طریق CSV (وب یا خط فرمان)

در پنل مدیریت بخش **شرکت‌کنندگان** (`/admin/participants`) می‌توانید فایل CSV با ستون‌های `first_name,last_name,telegram_user_id,telegram_username` بارگذاری کنید یا از خط فرمان اجرا کنید:

```bash
npm run import:participants -- --csv /path/to/staff.csv
```

## سیاست تغییر قیمت منو

- **سفارش‌های نهایی‌شده**: قیمت ثبت‌شده در زمان سفارش (`unitPriceToman`) هرگز به صورت خودکار تغییر نمی‌کند.
- **سفارش‌های پیش‌نویس (نهایی‌نشده)**: در صورت تغییر قیمت یک غذا توسط مدیر، قیمت آن در سفارش‌های پیش‌نویس به‌روزرسانی می‌شود، تعهد بازپرداخت احتمالی بازمحاسبه می‌گردد و اعضای سفارش اعلان دریافت می‌کنند.

## تست‌ها

```bash
npm test
npm run lint
```

## استقرار، پشتیبان‌گیری و بازیابی

### استقرار روی سرور (Ubuntu / macOS + Reverse Proxy)

1. کد را روی سرور قرار دهید و `.env` را با `COOKIE_SECURE="true"` و `SETUP_SECRET` جدید تنظیم کنید.
2. پشت یک Reverse Proxy با HTTPS (مانند Nginx یا Caddy) اجرا کنید و هدرهای `Host` و `X-Forwarded-For` را پاس دهید.
3. اطمینان حاصل کنید پوشه‌های `private/receipts` و `private/credentials` خارج از `public/` بوده و دسترسی `0700` دارند.
4. `npm ci && npm run db:generate && npm run db:deploy && npm run build && npm run start` را تحت systemd یا pm2 اجرا کنید.

### پشتیبان‌گیری (Backup)

برای پشتیبان‌گیری ایمن و سازگار از SQLite در حین اجرا و فایل‌های رسید:

```bash
mkdir -p backups
STAMP=$(date +%Y%m%d-%H%M%S)
sqlite3 private/wss-dinner.db ".backup 'backups/wss-dinner-${STAMP}.db'"
tar -czf "backups/receipts-${STAMP}.tar.gz" private/receipts
```

### بازیابی (Restore)

```bash
# ابتدا سرویس برنامه را متوقف کنید
cp backups/wss-dinner-YYYYMMDD-HHMMSS.db private/wss-dinner.db
tar -xzf backups/receipts-YYYYMMDD-HHMMSS.tar.gz -C .
chmod 600 private/wss-dinner.db
# سپس سرویس برنامه را دوباره راه‌اندازی کنید
```
