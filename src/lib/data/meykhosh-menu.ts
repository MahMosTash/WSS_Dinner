import imageMap from "./meykhosh-images.json";

export type SeedMenuItem = {
  category: string;
  nameFa: string;
  description?: string;
  priceToman: number;
  available?: boolean;
  imagePath?: string | null;
};

const IMAGE_MAP: Record<string, string> = imageMap;

export function meykhoshImageFor(nameFa: string): string | null {
  const normalized = nameFa.replace(/\s+/g, " ").trim();
  return IMAGE_MAP[normalized] ?? IMAGE_MAP[nameFa] ?? null;
}

/**
 * Live menu extracted from Delino for Meykhosh — Ayatollah Kashani branch
 * (https://meykhosh.delino.com/order/meykhoshayatolahkashani) on 2026-12-02.
 * All prices are in Toman.
 */
export const MEYKHOSH_SOURCE = {
  restaurant: "میخوش",
  branch: "آیت‌الله کاشانی",
  address: "فلکه دوم صادقیه، بلوار آیت‌الله کاشانی، بین مهران و بهنام، پلاک ۹۳",
  source: "https://meykhosh.delino.com/order/meykhoshayatolahkashani",
  fetchedAt: "2026-12-02",
  pricesVerified: true,
  notes:
    "منوی رسمی و زنده شعبه آیت‌الله کاشانی (فلکه دوم صادقیه، بلوار آیت‌الله کاشانی، بین مهران و بهنام، پلاک ۹۳) استخراج‌شده از دلینو به تومان.",
};

export const MEYKHOSH_ITEMS: SeedMenuItem[] = [
  // پیتزا تک نفره (23)
  { category: "پیتزا تک نفره", nameFa: "پیتزا مخلوط", description: "ژامبون گوشت و مرغ / کوکتل / قارچ / فلفل دلمه / زیتون / پنیر", priceToman: 1159000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا مخصوص", description: "ژامبون گوشت و مرغ / گوشت چرخ کرده / کوکتل / قارچ / فلفل دلمه / زیتون / پنیر", priceToman: 1281000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا یونانی", description: "خمیر یونانی / ژامبون گوشت و مرغ / کوکتل / گوشت چرخ کرده / فلفل دلمه / قارچ / زیتون / پنیر", priceToman: 1281000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا گوشت و قارچ", description: "ران گوساله چرخ شده / قارچ / پنیر", priceToman: 1431000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا گوشت و پیاز", description: "ران گوساله چرخ شده / پیاز / پنیر", priceToman: 1448000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا رست بیف", description: "رست بیف / قارچ / پنیر", priceToman: 1690000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا میکس (مرغ دودی)", description: "رست بیف / سینه مرغ خرد شده دودی / قارچ / پنیر", priceToman: 1439000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا میکس", description: "رست بیف / سینه مرغ خرد شده / قارچ / پنیر", priceToman: 1426000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا مرغ دودی و قارچ", description: "سینه مرغ خرد شده دودی / قارچ / پنیر", priceToman: 1224000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا مرغ و قارچ", description: "سینه مرغ خرد شده گریل / قارچ / پنیر", priceToman: 1187000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا کالزونه", description: "ژامبون گوشت و مرغ / کوکتل / قارچ / فلفل دلمه / زیتون / پنیر", priceToman: 1159000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا سوسیس", description: "کوکتل / پنیر", priceToman: 997000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا سوسیس و قارچ", description: "کوکتل / قارچ / پنیر", priceToman: 1052000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا پپرونی", description: "کالباس پپرونی / فلفل دلمه / پنیر", priceToman: 1112000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا مکزیکی", description: "ژامبون گوشت و مرغ / پپرونی / قارچ / فلفل دلمه / زیتون / پنیر / فلفل قرمز", priceToman: 1183000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا قارچ", description: "قارچ تفت داده شده / پنیر", priceToman: 935000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا مارگاریتا", description: "گوجه گیلاسی / پنیر", priceToman: 808000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا سبزیجات", description: "قارچ تفت داده شده / ذرت / پیاز / گوجه گیلاسی / فلفل دلمه / زیتون / پنیر", priceToman: 1030000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا مدیترانه", description: "قارچ تفت داده شده / سبزیجات سرخ شده / سیر / ذرت / پیاز / گوجه گیلاسی / فلفل دلمه / زیتون / پنیر", priceToman: 1043000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا سیر و استیک", description: "استیک ورقه شده / سیر / پنیر / روغن زیتون", priceToman: 1683000 },
  { category: "پیتزا تک نفره", nameFa: "پیتزا سالامی", description: "ژامبون سالامی / قارچ / پنیر", priceToman: 1064000, available: false },
  { category: "پیتزا تک نفره", nameFa: "پیتزا بوقلمون و قارچ", description: "سینه بوقلمون خرد شده / قارچ / پنیر", priceToman: 1149000, available: false },
  { category: "پیتزا تک نفره", nameFa: "پیتزا سیر و بیکن", description: "بیکن ورقه شده / سیر / پنیر / روغن زیتون", priceToman: 1711000, available: false },

  // پیتزا خانواده (21)
  { category: "پیتزا خانواده", nameFa: "پیتزا مخلوط خانواده", description: "ژامبون گوشت و مرغ / کوکتل / قارچ / فلفل دلمه / زیتون / پنیر", priceToman: 1950000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا مخصوص خانواده", description: "ژامبون گوشت و مرغ / گوشت چرخ کرده / کوکتل / قارچ / فلفل دلمه / زیتون / پنیر", priceToman: 2197000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا یونانی خانواده", description: "خمیر یونانی / ژامبون گوشت و مرغ / کوکتل / گوشت چرخ کرده / فلفل دلمه / قارچ / زیتون / پنیر", priceToman: 2197000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا گوشت و قارچ خانواده", description: "ران گوساله چرخ شده / قارچ / پنیر", priceToman: 2823000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا گوشت و پیاز خانواده", description: "ران گوساله چرخ شده / پیاز / پنیر", priceToman: 2812000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا رست بیف خانواده", description: "رست بیف / قارچ / پنیر", priceToman: 2858000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا میکس خانواده (مرغ دودی)", description: "رست بیف / سینه مرغ خرد شده دودی / قارچ / پنیر", priceToman: 2610000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا میکس خانواده", description: "رست بیف / سینه مرغ خرد شده گریل / قارچ / پنیر", priceToman: 2584000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا مرغ دودی و قارچ خانواده", description: "سینه مرغ خرد شده دودی / قارچ / پنیر", priceToman: 2112000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا مرغ و قارچ خانواده", description: "سینه مرغ خرد شده گریل / قارچ / پنیر", priceToman: 2061000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا کالزونه خانواده", description: "ژامبون گوشت و مرغ / کوکتل / قارچ / فلفل دلمه / زیتون / پنیر", priceToman: 1950000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا سوسیس خانواده", description: "کوکتل / پنیر", priceToman: 1766000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا سوسیس و قارچ خانواده", description: "کوکتل / قارچ / پنیر", priceToman: 1875000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا پپرونی خانواده", description: "کالباس پپرونی / فلفل دلمه / پنیر", priceToman: 1751000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا مکزیکی خانواده", description: "ژامبون گوشت و مرغ / پپرونی / قارچ / فلفل دلمه / زیتون / پنیر / فلفل قرمز", priceToman: 1778000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا قارچ خانواده", description: "قارچ تفت داده شده / پنیر", priceToman: 1448000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا مارگاریتا خانواده", description: "گوجه گیلاسی / پنیر", priceToman: 1266000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا سبزیجات خانواده", description: "قارچ تفت داده شده / ذرت / پیاز / گوجه گیلاسی / فلفل دلمه / زیتون / پنیر", priceToman: 1672000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا مدیترانه خانواده", description: "قارچ تفت داده شده / سبزیجات سرخ شده / سیر / ذرت / پیاز / گوجه گیلاسی / فلفل دلمه / زیتون / پنیر", priceToman: 1688000 },
  { category: "پیتزا خانواده", nameFa: "پیتزا سالامی خانواده", description: "ژامبون سالامی / قارچ / پنیر", priceToman: 1734000, available: false },
  { category: "پیتزا خانواده", nameFa: "پیتزا بوقلمون و قارچ خانواده", description: "سینه بوقلمون خرد شده / قارچ / پنیر", priceToman: 1920000, available: false },

  // خوراک (13)
  { category: "خوراک", nameFa: "استیک مرغ پرسی", description: "۳۵۰ گرم سینه مرغ / پوره سیب زمینی / سس قارچ / سبزیجات فصل / سس تریاکی / سس آرومات / سس دیپ دودی", priceToman: 1286000 },
  { category: "خوراک", nameFa: "استیک گوشت پرسی", description: "۳۰۰ گرم فیله گوساله / پوره سیب زمینی / سس قارچ / سبزیجات فصل / سس تریاکی / سس آرومات / سس دیپ دودی", priceToman: 2412000 },
  { category: "خوراک", nameFa: "بیف استروگانف", description: "۲۰۰ گرم فیله گوساله / سیب زمینی کریسپی / پیاز / گوجه / قارچ / سس مخصوص", priceToman: 1951000 },
  { category: "خوراک", nameFa: "چیکن استروگانف", description: "۲۰۰ گرم فیله مرغ / سیب زمینی کریسپی / پیاز / گوجه / قارچ / سس مخصوص", priceToman: 1121000 },
  { category: "خوراک", nameFa: "شنیسل سوخاری پرسی", description: "۴۵۰ گرم شنیسل سوخاری / سیب زمینی / پنیر گودا", priceToman: 1465000 },
  { category: "خوراک", nameFa: "شنیسل مرغ پرسی", description: "۴۵۰ گرم شنیسل تنوری / پنیر پیتزا / پوره سیب زمینی / سبزیجات فصل / سس آرومات / سس تریاکی / سس قارچ", priceToman: 1513000 },
  { category: "خوراک", nameFa: "گریل چیز پرسی", description: "ژامبون تنوری / پنیر گودا / پنیر لبنه / پنیر گریل شده / سیب زمینی", priceToman: 1433000 },
  { category: "خوراک", nameFa: "چیز برگر پرسی", description: "۲۰۰ گرم گوشت / پنیر گودا / پنیر گریل شده / سیب زمینی", priceToman: 1320000 },
  { category: "خوراک", nameFa: "بشقاب فیله سوخاری", description: "۴ رول مرغ سوخاری / پوره سیب زمینی / سبزیجات فصل / سس آرومات / سس سزار", priceToman: 1999000 },
  { category: "خوراک", nameFa: "همبرگر آمریکایی", description: "۲۰۰ گرم گوشت / پنیر / کاهو / گوجه / سس خیارشور / پیاز کاراملی", priceToman: 1268000 },
  { category: "خوراک", nameFa: "بشقاب میکس", description: "ماهی سالمون / سینه مرغ / دنده گوسفندی / سیب زمینی / سبزیجات / سس تریاکی / سس آرومات / سس قارچ", priceToman: 992000, available: false },
  { category: "خوراک", nameFa: "فیش استیک", description: "ماهی سالمون / سبزیجات / سیب زمینی / سس تریاکی / سس آرومات / سس قارچ", priceToman: 823000, available: false },
  { category: "خوراک", nameFa: "لم چاپس*", description: "۴۰۰ گرم دنده گوسفندی / سیب زمینی / سبزیجات / سس تریاکی / سس آرومات / سس قارچ", priceToman: 1057000, available: false },

  // پاستا (8)
  { category: "پاستا", nameFa: "پنه با استیک گریل", description: "پنه / ۲۰۰ گرم فیله استیک گریل / قارچ / سس آلفردو / پنیر پارمسان", priceToman: 2088000 },
  { category: "پاستا", nameFa: "لازانیا", description: "ران گوساله چرخ شده / خمیر لازانیا / قارچ / فلفل دلمه / زیتون / پنیر / سس بشامل", priceToman: 1312000 },
  { category: "پاستا", nameFa: "پنه با مرغ گریل", description: "پنه / ۲۰۰ گرم مرغ گریل / قارچ / سس آلفردو / پنیر پارمسان", priceToman: 1314000 },
  { category: "پاستا", nameFa: "فتوچینی الفردو", description: "فتوچینی / ۲۰۰ گرم مرغ گریل / سس آلفردو / پنیر پارمسان", priceToman: 1317000 },
  { category: "پاستا", nameFa: "پنه با استیک (گراتینه)", description: "پنه / ۲۰۰ گرم فیله استیک گریل / قارچ / سس آلفردو / پنیر پارمسان / پنیر پیتزا", priceToman: 2117000 },
  { category: "پاستا", nameFa: "پنه با مرغ گریل (گراتینه)", description: "پنه / ۲۰۰ گرم مرغ گریل / قارچ / سس آلفردو / پنیر پارمسان / پنیر پیتزا", priceToman: 1343000 },
  { category: "پاستا", nameFa: "فتوچینی الفردو (گراتینه)", description: "فتوچینی / ۲۰۰ گرم مرغ گریل / سس آلفردو / پنیر پارمسان / پنیر پیتزا", priceToman: 1346000 },
  { category: "پاستا", nameFa: "پاستا شف", description: "پنه / ۲۰۰ گرم مرغ گریل / سس پستو / پنیر پارمسان", priceToman: 1328000 },

  // برگر (12)
  { category: "برگر", nameFa: "برگر دوبل", description: "۲ عدد گوشت ۲۰۰ گرمی / کاهو / گوجه / سس خیارشور", priceToman: 1485000 },
  { category: "برگر", nameFa: "برگر میخوش", description: "۲۰۰ گرم گوشت / کاهو / گوجه / سس خیارشور", priceToman: 963000 },
  { category: "برگر", nameFa: "برگر با قارچ", description: "۲۰۰ گرم گوشت / قارچ / کاهو / گوجه / سس خیارشور", priceToman: 1018000 },
  { category: "برگر", nameFa: "چیزبرگر میخوش", description: "۲۰۰ گرم گوشت / پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 1014000 },
  { category: "برگر", nameFa: "چیزبرگر دوبل", description: "۲ عدد گوشت ۲۰۰ گرمی / ۲ عدد پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 1599000 },
  { category: "برگر", nameFa: "چیزبرگر با قارچ", description: "۲۰۰ گرم گوشت / قارچ / پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 1073000 },
  { category: "برگر", nameFa: "سوپر چیز برگر", description: "۲۰۰ گرم گوشت / ۳ نوع پنیر / کاهو / گوجه / سس خیارشور", priceToman: 1069000 },
  { category: "برگر", nameFa: "سوپر چیز برگر با قارچ", description: "۲۰۰ گرم گوشت / قارچ / ۳ نوع پنیر / کاهو / گوجه / سس خیارشور", priceToman: 1127000 },
  { category: "برگر", nameFa: "رویال برگر", description: "۲۰۰ گرم گوشت / ژامبون تنوری شده / پنیر گودا / پنیر لبنه / کاهو / گوجه / سس خیارشور", priceToman: 1206000 },
  { category: "برگر", nameFa: "بیگ مک", description: "۲ عدد گوشت ۲۰۰ گرمی / ۱ عدد پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 1530000 },
  { category: "برگر", nameFa: "برگر مدیترانه ای", description: "۲۰۰ گرم گوشت / خیار / ریحون / سس مایونز / پنیر پستو", priceToman: 976000 },
  { category: "برگر", nameFa: "برگر پستو", description: "۲۰۰ گرم گوشت / سس پستو / کاهو / گوجه / سس مایونز / پنیر تبریز", priceToman: 1006000 },

  // سوخاری (4)
  { category: "سوخاری", nameFa: "مرغ سوخاری سه تکه", description: "۳ تکه مرغ سوخاری / سیب زمینی / سالاد کلم / سس کنجد / سس سیر / سس چیلی تای", priceToman: 1301000 },
  { category: "سوخاری", nameFa: "مرغ سوخاری دو تکه", description: "۲ تکه مرغ سوخاری / سیب زمینی / سالاد کلم / سس کنجد / سس سیر / سس چیلی تای", priceToman: 1012000 },
  { category: "سوخاری", nameFa: "فیله اسپایسی", description: "۴ عدد فیله سوخاری تند / سیب زمینی / سالاد کلم / سس کنجد / سس سیر / سس چیلی تای", priceToman: 1273000 },
  { category: "سوخاری", nameFa: "فیله استریپس", description: "۴ عدد فیله سوخاری / سیب زمینی / سالاد کلم / سس کنجد / سس سیر / سس چیلی تای", priceToman: 1273000 },

  // ساندویچ گرم و سرد (16)
  { category: "ساندویچ گرم و سرد", nameFa: "شاتو بریان", description: "فیله گوساله / قارچ / کاهو / گوجه / سس خیارشور", priceToman: 1766000 },
  { category: "ساندویچ گرم و سرد", nameFa: "فیله استیک با پنیر", description: "فیله گوساله / پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 1776000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ساندویچ رست بیف", description: "مغز ران گوساله / قارچ / پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 1486000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ساندویچ مرغ گریل", description: "سینه مرغ گریل / کاهو / گوجه / سس خیارشور", priceToman: 873000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ساندویچ مرغ دودی", description: "سینه مرغ دودی / کاهو / گوجه / سس خیارشور", priceToman: 794000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ساندویچ شنیسل مرغ", description: "شنیسل مرغ / پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 1141000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ساندویچ شنیسل سوخاری", description: "سینه مرغ سوخاری / پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 992000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ساندویچ گریل چیز (ژامبون گوشت)", description: "ژامبون تنوری شده گوشت / پنیر گودا / پنیر لبنه / کاهو / گوجه / سس خیارشور", priceToman: 1047000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ساندویچ گریل چیز (ژامبون مرغ)", description: "ژامبون تنوری شده مرغ / پنیر گودا / پنیر لبنه / کاهو / گوجه / سس خیارشور", priceToman: 744000 },
  { category: "ساندویچ گرم و سرد", nameFa: "هات داگ با قارچ و پنیر", description: "هات داگ / قارچ / پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 893000 },
  { category: "ساندویچ گرم و سرد", nameFa: "هات داگ با پنیر", description: "هات داگ / پنیر گودا / کاهو / گوجه / سس خیارشور", priceToman: 835000 },
  { category: "ساندویچ گرم و سرد", nameFa: "هات داگ", description: "هات داگ / کاهو / گوجه / سس خیارشور", priceToman: 754000 },
  { category: "ساندویچ گرم و سرد", nameFa: "کوکتل با پنیر", description: "کوکتل تنوری / پنیر / کاهو / گوجه / سس خیارشور", priceToman: 827000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ژامبون گوشت", description: "ژامبون گوشت / کاهو / گوجه / سس خیارشور", priceToman: 919000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ژامبون مرغ", description: "ژامبون مرغ / کاهو / گوجه / سس خیارشور", priceToman: 614000 },
  { category: "ساندویچ گرم و سرد", nameFa: "ژامبون گوشت و مرغ", description: "ژامبون گوشت / ژامبون مرغ / کاهو / گوجه / سس خیارشور", priceToman: 765000 },

  // سالاد (10)
  { category: "سالاد", nameFa: "سالاد سزار متوسط", description: "۴ رول مرغ سوخاری / کاهو / زیتون / گوجه / سس مخصوص سزار / پنیر پارمسان / پنیر قفقازی (سس سزار دارای بادام زمینی می‌باشد)", priceToman: 2150000 },
  { category: "سالاد", nameFa: "سالاد سزار بزرگ", description: "۵ رول مرغ سوخاری / کاهو / زیتون / گوجه / سس مخصوص سزار / پنیر پارمسان / پنیر قفقازی (سس سزار دارای بادام زمینی می‌باشد)", priceToman: 2548000 },
  { category: "سالاد", nameFa: "سالاد سزار مینی", description: "۲ رول مرغ سوخاری / کاهو / زیتون / گوجه / سس مخصوص سزار / پنیر پارمسان / پنیر قفقازی (سس سزار دارای بادام زمینی می‌باشد)", priceToman: 1217000 },
  { category: "سالاد", nameFa: "سالاد سزار مینی با مرغ گریل", description: "۲۰۰ گرم مرغ گریل / کاهو / زیتون / گوجه / سس مخصوص سزار / پنیر پارمسان / پنیر قفقازی (سس سزار دارای بادام زمینی می‌باشد)", priceToman: 1127000 },
  { category: "سالاد", nameFa: "سالاد سزار کوچک", description: "۳ رول مرغ سوخاری / کاهو / زیتون / گوجه / سس مخصوص سزار / پنیر پارمسان / پنیر قفقازی (سس سزار دارای بادام زمینی می‌باشد)", priceToman: 1686000 },
  { category: "سالاد", nameFa: "سالاد سزار بزرگ با مرغ گریل", description: "۳۵۰ گرم مرغ گریل / کاهو / زیتون / گوجه / سس مخصوص سزار / پنیر پارمسان / پنیر قفقازی (سس سزار دارای بادام زمینی می‌باشد)", priceToman: 1858000 },
  { category: "سالاد", nameFa: "سالاد سزار متوسط با مرغ گریل", description: "۳۰۰ گرم مرغ گریل / کاهو / زیتون / گوجه / سس مخصوص سزار / پنیر پارمسان / پنیر قفقازی (سس سزار دارای بادام زمینی می‌باشد)", priceToman: 1665000 },
  { category: "سالاد", nameFa: "سالاد سزار کوچک با مرغ گریل", description: "۲۵۰ گرم مرغ گریل / کاهو / زیتون / گوجه / سس مخصوص سزار / پنیر پارمسان / پنیر قفقازی (سس سزار دارای بادام زمینی می‌باشد)", priceToman: 1346000 },
  { category: "سالاد", nameFa: "سالاد میخوش", description: "کاهو / گوجه گیلاسی / خیار / کرن بری / پنیر تبریز / آناناس / میوه فصل / نان تخمه‌ای / سس ریحان", priceToman: 1166000 },
  { category: "سالاد", nameFa: "سالاد کلم", description: "کلم / ذرت / نخود فرنگی / هویج / فلفل دلمه / زیتون / سس مخصوص", priceToman: 491000 },

  // پیش غذا (10)
  { category: "پیش غذا", nameFa: "نان سیر", priceToman: 283000 },
  { category: "پیش غذا", nameFa: "چیکن وینگز", description: "۶ عدد بال سوخاری تند", priceToman: 393000 },
  { category: "پیش غذا", nameFa: "کراکت پنیری", priceToman: 477000 },
  { category: "پیش غذا", nameFa: "قارچ سوخاری", description: "اسپایسی", priceToman: 546000 },
  { category: "پیش غذا", nameFa: "سیب زمینی سرخ شده با پنیر", priceToman: 368000 },
  { category: "پیش غذا", nameFa: "سیب زمینی سرخ شده", priceToman: 322000 },
  { category: "پیش غذا", nameFa: "سیب زمینی با پنیر و سس قارچ", priceToman: 540000, available: false },
  { category: "پیش غذا", nameFa: "سیب زمینی با سس قارچ", priceToman: 475000, available: false },
  { category: "پیش غذا", nameFa: "سوپ روز", priceToman: 388000, available: false },
  { category: "پیش غذا", nameFa: "پیاز سوخاری", priceToman: 275000, available: false },

  // نوشیدنی (26)
  { category: "نوشیدنی", nameFa: "لیموناد", priceToman: 355000 },
  { category: "نوشیدنی", nameFa: "دوغ بطری", priceToman: 54545, available: false },
  { category: "نوشیدنی", nameFa: "کاپرینا", priceToman: 422000 },
  { category: "نوشیدنی", nameFa: "هالیدی", priceToman: 625000 },
  { category: "نوشیدنی", nameFa: "Rosy Melon", priceToman: 252000, available: false },
  { category: "نوشیدنی", nameFa: "موهیتو", priceToman: 419000 },
  { category: "نوشیدنی", nameFa: "رد موهیتو", priceToman: 422000 },
  { category: "نوشیدنی", nameFa: "کوکتل بلوبری", priceToman: 432000 },
  { category: "نوشیدنی", nameFa: "کوکتل توت فرنگی", priceToman: 435000, available: false },
  { category: "نوشیدنی", nameFa: "نوشابه قوطی پپسی", priceToman: 77290 },
  { category: "نوشیدنی", nameFa: "نوشابه قوطی میراندا", priceToman: 77290 },
  { category: "نوشیدنی", nameFa: "نوشابه قوطی سون آپ", priceToman: 77290 },
  { category: "نوشیدنی", nameFa: "نوشابه قوطی زیرو مکس", priceToman: 77290 },
  { category: "نوشیدنی", nameFa: "دلستر قوطی لیمویی", priceToman: 94830 },
  { category: "نوشیدنی", nameFa: "دلستر قوطی استوایی", priceToman: 94830 },
  { category: "نوشیدنی", nameFa: "دلستر قوطی سیب", priceToman: 84490 },
  { category: "نوشیدنی", nameFa: "دلستر قوطی هلو", priceToman: 94830 },
  { category: "نوشیدنی", nameFa: "دلستر قوطی کلاسیک", priceToman: 89100 },
  { category: "نوشیدنی", nameFa: "نوشابه خانواده پپسی", priceToman: 121050 },
  { category: "نوشیدنی", nameFa: "نوشابه خانواده میراندا", priceToman: 121050 },
  { category: "نوشیدنی", nameFa: "نوشابه خانواده سون آپ", priceToman: 105260 },
  { category: "نوشیدنی", nameFa: "نوشابه خانواده زیرو مکس", priceToman: 105260 },
  { category: "نوشیدنی", nameFa: "سودا قوطی", priceToman: 38285, available: false },
  { category: "نوشیدنی", nameFa: "سودا پت", priceToman: 27586, available: false },
  { category: "نوشیدنی", nameFa: "دوغ قوطی", priceToman: 89090 },
  { category: "نوشیدنی", nameFa: "آب معدنی", priceToman: 22730 },

  // اضافات (10)
  { category: "اضافات", nameFa: "پنیر گودا", priceToman: 79000 },
  { category: "اضافات", nameFa: "نان بروچن", priceToman: 21000 },
  { category: "اضافات", nameFa: "سس میخوش", priceToman: 64000 },
  { category: "اضافات", nameFa: "سس سیر*", priceToman: 68000 },
  { category: "اضافات", nameFa: "سس قارچ", priceToman: 90000 },
  { category: "اضافات", nameFa: "سس کنجد*", priceToman: 55000 },
  { category: "اضافات", nameFa: "سس ساندویچ", priceToman: 58000 },
  { category: "اضافات", nameFa: "سس سفید", priceToman: 8000 },
  { category: "اضافات", nameFa: "سس گوجه", priceToman: 7000 },
  { category: "اضافات", nameFa: "سس سزار*", description: "(سس سزار دارای بادام زمینی می‌باشد)", priceToman: 101000 },
];
