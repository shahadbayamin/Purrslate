// background.js — Service worker (MV3)
// المسؤول عن: طلبات الترجمة (بعيداً عن قيود CSP لصفحات مثل نتفلكس)
// وتهيئة الإعدادات الافتراضية عند أول تثبيت.

const DEFAULT_SETTINGS = {
  targetLang: "ar",   // اللغة الأم (يترجم إليها)
  sourceLang: "en",   // اللغة التي يتعلمها المستخدم
  showDualSubtitles: true,
  hideOriginalText: true,
  colorCoding: true,
  subtitleFontSize: 22,
  hoverTranslateOnArticles: true,
  translationColor: "#E8CBA0", // لون الترجمة — افتراضياً لون القط (بيج/تان)
  theme: "dark",               // مظهر الإضافة: "dark" أو "light"
  translationEmail: "", // اختياري: يرفع الحد اليومي المجاني من 5,000 إلى 50,000 كلمة (خدمة MyMemory)
  masterOn: false, // المفتاح الرئيسي: لا تظهر أي ترجمة حتى يضغط المستخدم زر التشغيل
};

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === "install") {
    await chrome.storage.local.set({
      settings: DEFAULT_SETTINGS,
      flashcards: {},
    });
  }
  if (details.reason === "update") {
    // ترحيل: خلي الترجمة العربية فقط هي الافتراضية للمستخدمين الحاليين
    // اللي ثبّتوا الإضافة قبل ما نضيف هالخيار.
    const { settings } = await chrome.storage.local.get("settings");
    if (settings && settings.hideOriginalText === undefined) {
      await chrome.storage.local.set({
        settings: { ...settings, hideOriginalText: true },
      });
    }
  }
});

// ---- ترجمة نصية: نجرب جوجل أول (حد أعلى بكثير، بدون تسجيل)، ولو فشلت
// ننتقل لـ MyMemory كخطة احتياطية ----
const translationCache = new Map();
let quotaWarningShownAt = 0;

// fetch بمهلة قصوى — لو علّقت الخدمة ما ننتظرها للأبد (كان سبب تأخّر ٣٠ ثانية)
async function fetchWithTimeout(url, ms = 4000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function translateViaGoogle(text, sourceLang, targetLang) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(
    text
  )}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Google translate HTTP ${res.status}`);
  const data = await res.json();
  const translated = (data?.[0] || []).map((seg) => seg[0]).join("");
  if (!translated) throw new Error("Google translate: empty result");
  return translated;
}

// خدمة جوجل ثانية (نقطة وصول مختلفة يستخدمها متصفح كروم) — سعة مجانية إضافية
async function translateViaGoogle2(text, sourceLang, targetLang) {
  const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(
    text
  )}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Google2 HTTP ${res.status}`);
  const data = await res.json();
  // الصيغة قد تكون [["نص"]] أو ["نص"] — نتعامل مع الحالتين
  let translated = "";
  if (Array.isArray(data)) {
    if (Array.isArray(data[0])) translated = data[0].map((s) => (Array.isArray(s) ? s[0] : s)).join("");
    else translated = data.join(" ");
  }
  if (!translated) throw new Error("Google2 empty");
  return translated;
}

async function translateViaMyMemory(text, sourceLang, targetLang) {
  const { settings } = await chrome.storage.local.get("settings");
  const email = settings?.translationEmail?.trim();

  let url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    text
  )}&langpair=${sourceLang}|${targetLang}`;
  if (email) url += `&de=${encodeURIComponent(email)}`;

  const res = await fetchWithTimeout(url);
  const data = await res.json();
  let translated = data?.responseData?.translatedText || "";

  // لو خلص الحد اليومي، نرجّع فاضي بهدوء (بدون أي رسالة مزعجة)
  if (/MYMEMORY WARNING/i.test(translated) || data?.responseStatus === 403) {
    return "";
  }
  return translated;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// قاموس مدمج للكلمات الإنجليزية الشائعة → عربي (يظهر فوراً بدون إنترنت،
// فتقل التأخير كثيراً لأن أغلب كلام الفيديوهات من هالكلمات).
const COMMON_AR = {
  i:"أنا", you:"أنت", he:"هو", she:"هي", it:"هو", we:"نحن", they:"هم", me:"أنا",
  him:"له", her:"لها", us:"نا", them:"هم", my:"ـي", your:"ـك", his:"ـه", our:"ـنا", their:"ـهم",
  is:"يكون", am:"أكون", are:"تكون", was:"كان", were:"كانوا", be:"يكون", been:"كان", being:"يكون",
  do:"يفعل", does:"يفعل", did:"فعل", done:"تم", doing:"يفعل",
  have:"يملك", has:"لديه", had:"كان لديه", having:"يملك",
  will:"سوف", would:"سوف", can:"يستطيع", could:"يستطيع", should:"يجب", must:"يجب", may:"قد", might:"قد",
  not:"ليس", no:"لا", yes:"نعم", yeah:"نعم", ok:"حسناً", okay:"حسناً",
  and:"و", or:"أو", but:"لكن", so:"إذاً", because:"لأن", if:"إذا", then:"ثم", when:"عندما", while:"بينما", as:"كـ",
  the:"الـ", a:"", an:"", this:"هذا", that:"ذلك", these:"هؤلاء", those:"أولئك", here:"هنا", there:"هناك",
  in:"في", on:"على", at:"عند", to:"إلى", for:"لـ", of:"من", with:"مع", from:"من", by:"بواسطة",
  about:"عن", into:"داخل", out:"خارج", up:"فوق", down:"تحت", over:"فوق", under:"تحت", off:"بعيد", again:"مرة أخرى",
  what:"ماذا", who:"مَن", where:"أين", why:"لماذا", how:"كيف", which:"أي",
  very:"جداً", really:"حقاً", just:"فقط", now:"الآن", always:"دائماً", never:"أبداً", too:"أيضاً", also:"أيضاً",
  all:"كل", some:"بعض", any:"أي", more:"أكثر", most:"معظم", much:"كثير", many:"كثير", little:"قليل", only:"فقط",
  good:"جيد", bad:"سيء", big:"كبير", small:"صغير", new:"جديد", old:"قديم", right:"صح", wrong:"خطأ",
  go:"يذهب", going:"ذاهب", went:"ذهب", come:"يأتي", came:"أتى", get:"يحصل", got:"حصل",
  make:"يصنع", made:"صنع", know:"يعرف", knew:"عرف", think:"يظن", thought:"ظنّ",
  want:"يريد", wanted:"أراد", need:"يحتاج", like:"يحب", love:"يحب", see:"يرى", saw:"رأى", look:"ينظر", looking:"ينظر",
  say:"يقول", said:"قال", says:"يقول", tell:"يخبر", told:"أخبر", take:"يأخذ", took:"أخذ", give:"يعطي", gave:"أعطى",
  feel:"يشعر", felt:"شعر", work:"يعمل", try:"يحاول", trying:"يحاول", call:"يتصل", find:"يجد", found:"وجد",
  ask:"يسأل", put:"يضع", mean:"يعني", talk:"يتحدث", help:"يساعد", let:"يدع", keep:"يبقي", show:"يعرض",
  time:"وقت", day:"يوم", man:"رجل", woman:"امرأة", people:"ناس", thing:"شيء", things:"أشياء", way:"طريقة",
  life:"حياة", home:"بيت", mom:"أمي", dad:"أبي", friend:"صديق", money:"مال", girl:"فتاة", boy:"ولد",
  god:"الله", hi:"مرحباً", hello:"مرحباً", thanks:"شكراً", please:"من فضلك", sorry:"آسف",
  one:"واحد", two:"اثنان", three:"ثلاثة", first:"أول", last:"آخر", next:"التالي",
  // تقلّصات شائعة
  "don't":"لا", "can't":"لا يستطيع", "won't":"لن", "i'm":"أنا", "you're":"أنت", "it's":"إنه",
  "that's":"ذلك", "he's":"هو", "she's":"هي", "we're":"نحن", "they're":"هم", "didn't":"لم",
  "doesn't":"لا", "isn't":"ليس", "wasn't":"لم يكن", "aren't":"ليسوا", "i've":"لقد", "we've":"لقد",
  "i'll":"سوف", "you'll":"سوف", "let's":"دعنا", "there's":"هناك", "what's":"ما", "who's":"من",
  // كلمات شائعة إضافية
  stop:"توقف", wait:"انتظر", listen:"استمع", watch:"شاهد", remember:"تذكّر",
  forget:"ينسى", believe:"يصدّق", understand:"يفهم", happen:"يحدث", happened:"حدث",
  start:"يبدأ", started:"بدأ", end:"ينتهي", play:"يلعب", run:"يجري", eat:"يأكل", drink:"يشرب",
  sleep:"ينام", buy:"يشتري", pay:"يدفع", live:"يعيش", die:"يموت", cry:"يبكي", laugh:"يضحك",
  win:"يفوز", lose:"يخسر", meet:"يقابل", leave:"يغادر", stay:"يبقى", move:"يتحرك", turn:"يدور",
  open:"يفتح", close:"يغلق", bring:"يحضر", send:"يرسل", read:"يقرأ", write:"يكتب", hear:"يسمع",
  heard:"سمع", walk:"يمشي", sit:"يجلس", stand:"يقف", hold:"يمسك", break:"يكسر", hate:"يكره",
  care:"يهتم", hope:"يأمل", guess:"يخمّن", actually:"في الواقع", maybe:"ربما", probably:"غالباً",
  exactly:"بالضبط", sure:"متأكد", fine:"بخير", great:"عظيم", nice:"لطيف", crazy:"مجنون",
  beautiful:"جميل", pretty:"جميل", school:"مدرسة", house:"بيت", car:"سيارة", phone:"هاتف",
  food:"طعام", water:"ماء", night:"ليلة", morning:"صباح", week:"أسبوع", year:"سنة", name:"اسم",
  room:"غرفة", door:"باب", kid:"طفل", kids:"أطفال", baby:"طفل", family:"عائلة", husband:"زوج",
  wife:"زوجة", sister:"أخت", brother:"أخ", son:"ابن", daughter:"ابنة", happy:"سعيد", sad:"حزين",
  angry:"غاضب", scared:"خائف", hard:"صعب", easy:"سهل", hot:"حار", cold:"بارد", fast:"سريع", slow:"بطيء",
};

function lookupCommon(text, sourceLang, targetLang) {
  if (/\s/.test(text)) return null; // كلمة واحدة فقط
  if (!(sourceLang || "").startsWith("en") || !(targetLang || "").startsWith("ar")) return null;
  const w = text.toLowerCase().replace(/[^a-z']/g, "");
  return Object.prototype.hasOwnProperty.call(COMMON_AR, w) ? COMMON_AR[w] : null;
}

async function translateText(text, sourceLang, targetLang) {
  const key = `${sourceLang}|${targetLang}|${text}`;
  if (translationCache.has(key)) return translationCache.get(key);

  // كلمة شائعة؟ رجّعها فوراً بدون إنترنت
  const common = lookupCommon(text, sourceLang, targetLang);
  if (common !== null) { translationCache.set(key, common); return common; }

  // نبدأ بأكثر نقطة موثوقية وسرعة (gtx) ثم البدائل — كلها مجانية
  let translated = "";
  try {
    translated = await translateViaGoogle(text, sourceLang, targetLang);
  } catch (err) {}
  if (!translated) {
    try { translated = await translateViaGoogle2(text, sourceLang, targetLang); } catch (e) {}
  }
  if (!translated) {
    try { translated = await translateViaMyMemory(text, sourceLang, targetLang); } catch (e) {}
  }

  // نظّف ملاحظات القاموس (مثل "[ترجمة المصطلح: ...]")
  if (translated) {
    translated = translated.replace(/\[[^\]]*\]/g, "").replace(/\s{2,}/g, " ").trim();
  }

  // لو فشل كل شي، نرجّع فاضي (نحتفظ بالسابق ونعيد المحاولة بهدوء)
  if (!translated) return "";

  translationCache.set(key, translated);
  if (translationCache.size > 2000) {
    const firstKey = translationCache.keys().next().value;
    translationCache.delete(firstKey);
  }
  return translated;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "TRANSLATE") {
    translateText(msg.text, msg.sourceLang || "en", msg.targetLang || "ar").then(
      (translated) => sendResponse({ translated })
    );
    return true; // async response
  }

  if (msg?.type === "GET_SETTINGS") {
    chrome.storage.local.get("settings").then((r) =>
      // ندمج مع الافتراضيات حتى تظهر الخيارات الجديدة (مثل لون الترجمة)
      // للمستخدمين اللي ثبّتوا الإضافة قبل إضافتها.
      sendResponse({ settings: { ...DEFAULT_SETTINGS, ...(r.settings || {}) } })
    );
    return true;
  }

  if (msg?.type === "SAVE_FLASHCARD") {
    chrome.storage.local.get("flashcards").then((r) => {
      const flashcards = r.flashcards || {};
      const word = msg.word.toLowerCase().trim();
      flashcards[word] = {
        word,
        translation: msg.translation,
        context: msg.context || "",
        source: msg.source || "",
        status: flashcards[word]?.status || "learning",
        dateAdded: flashcards[word]?.dateAdded || Date.now(),
        reviewCount: flashcards[word]?.reviewCount || 0,
      };
      chrome.storage.local.set({ flashcards }).then(() =>
        sendResponse({ ok: true, flashcards })
      );
    });
    return true;
  }
});
