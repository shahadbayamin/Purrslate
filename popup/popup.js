// popup.js — منطق نافذة الإضافة المنبثقة

const CAT_COLOR = "#E8CBA0"; // لون القط الافتراضي للترجمة

const els = {
  tabs: document.querySelectorAll(".lw-tab"),
  panels: {
    settings: document.getElementById("tab-settings"),
    flashcards: document.getElementById("tab-flashcards"),
  },
  theme: document.getElementById("theme"),
  sourceLang: document.getElementById("sourceLang"),
  targetLang: document.getElementById("targetLang"),
  subtitleFontSize: document.getElementById("subtitleFontSize"),
  fontSizeVal: document.getElementById("fontSizeVal"),
  colorSwatch: document.getElementById("colorSwatch"),
  colorMenu: document.getElementById("colorMenu"),
  translationEmail: document.getElementById("translationEmail"),
  flashcardsList: document.getElementById("flashcards-list"),
  flashcardsEmpty: document.getElementById("flashcards-empty"),
  flashcardsStats: document.getElementById("flashcards-stats"),
};

// نحتفظ بالإعدادات الحالية كاملة حتى لا نمسح الخيارات المخفية
// (الترجمة المزدوجة، إخفاء الأصل، تلوين الكلمات، الترجمة عند التحديد)
// التي أبقيناها مفعّلة في الكود رغم إزالتها من الواجهة.
let currentSettings = {};
let selectedColor = CAT_COLOR;

// ---- توليد لوحة ألوان غنية (طيف كامل) ----
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const c = l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

function buildPalette() {
  // صف تدرّج رمادي + لون القط
  const base = ["#FFFFFF", "#E0E0E0", "#BDBDBD", "#9E9E9E", "#616161", "#000000", "#E8CBA0", "#C9A876"];
  const hues = [0, 20, 40, 55, 80, 130, 165, 190, 210, 240, 275, 310];
  const lights = [78, 66, 54, 42, 30];
  const arr = [...base];
  lights.forEach((l) => hues.forEach((h) => arr.push(hslToHex(h, 75, l))));
  return arr;
}
const COLOR_PRESETS = buildPalette();

els.tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    els.tabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    Object.values(els.panels).forEach((p) => p.classList.remove("active"));
    els.panels[tab.dataset.tab].classList.add("active");
    if (tab.dataset.tab === "flashcards") renderFlashcards();
  });
});

async function loadSettings() {
  const { settings } = await chrome.runtime.sendMessage({ type: "GET_SETTINGS" });
  currentSettings = settings || {};
  const theme = settings.theme || "dark";
  if (els.theme) els.theme.value = theme;
  document.body.dataset.theme = theme;
  els.sourceLang.value = settings.sourceLang;
  els.targetLang.value = settings.targetLang;
  els.subtitleFontSize.value = settings.subtitleFontSize;
  els.fontSizeVal.textContent = settings.subtitleFontSize;
  selectedColor = settings.translationColor || CAT_COLOR;
  els.colorSwatch.style.background = selectedColor;
  if (els.translationEmail) els.translationEmail.value = settings.translationEmail || "";
}

async function saveSettings() {
  // ندمج التغييرات فوق الإعدادات الحالية للحفاظ على الخيارات المخفية المفعّلة
  currentSettings = {
    ...currentSettings,
    sourceLang: els.sourceLang.value,
    targetLang: els.targetLang.value,
    subtitleFontSize: Number(els.subtitleFontSize.value),
    translationColor: selectedColor,
    translationEmail: els.translationEmail ? els.translationEmail.value.trim() : "",
    theme: els.theme ? els.theme.value : "dark",
  };
  await chrome.storage.local.set({ settings: currentSettings });
  // أبلغ صفحة التبويب الحالي فوراً حتى يطبّق التغيير مباشرة (مهم لسفاري)
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id != null) {
      chrome.tabs.sendMessage(tab.id, { type: "SETTINGS_UPDATED" }).catch(() => {});
    }
  } catch (e) {}
}

["sourceLang", "targetLang"].forEach((id) =>
  els[id].addEventListener("change", saveSettings)
);

if (els.theme) {
  els.theme.addEventListener("change", () => {
    document.body.dataset.theme = els.theme.value;
    saveSettings();
  });
}

if (els.translationEmail) els.translationEmail.addEventListener("change", saveSettings);

els.subtitleFontSize.addEventListener("input", () => {
  els.fontSizeVal.textContent = els.subtitleFontSize.value;
  saveSettings();
});

// ---- منتقي ألوان خاص بالإضافة (يفتح تحت المربع مباشرة) ----
function buildColorMenu() {
  els.colorMenu.innerHTML = "";
  COLOR_PRESETS.forEach((color) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "lw-color-dot";
    dot.style.background = color;
    dot.title = color;
    if (color.toUpperCase() === selectedColor.toUpperCase()) {
      dot.classList.add("selected");
    }
    dot.addEventListener("click", () => {
      selectedColor = color;
      els.colorSwatch.style.background = color;
      closeColorMenu();
      saveSettings();
    });
    els.colorMenu.appendChild(dot);
  });
}

function openColorMenu() {
  buildColorMenu();
  els.colorMenu.hidden = false;
}
function closeColorMenu() {
  els.colorMenu.hidden = true;
}

els.colorSwatch.addEventListener("click", (e) => {
  e.stopPropagation();
  if (els.colorMenu.hidden) openColorMenu();
  else closeColorMenu();
});

// أقفل القائمة عند أي تفاعل خارجها (مثل تحريك شريط الخط)
document.addEventListener("pointerdown", (e) => {
  if (els.colorMenu.hidden) return;
  if (e.target === els.colorSwatch || els.colorMenu.contains(e.target)) return;
  closeColorMenu();
});

// يلقى مفتاح الكلمة في التخزين حتى لو اختلفت الحروف الكبيرة/الصغيرة أو المسافات
function findKey(flashcards, word) {
  if (!flashcards || !word) return null;
  if (flashcards[word]) return word;
  const norm = String(word).toLowerCase().trim();
  if (flashcards[norm]) return norm;
  return Object.keys(flashcards).find(
    (k) => k.toLowerCase().trim() === norm
  ) || null;
}

async function renderFlashcards() {
  const { flashcards } = await chrome.storage.local.get("flashcards");
  const entries = Object.entries(flashcards || {})
    .map(([key, v]) => ({ ...v, _key: key }))
    .sort((a, b) => b.dateAdded - a.dateAdded);

  const known = entries.filter((e) => e.status === "known").length;
  const learning = entries.length - known;
  els.flashcardsStats.innerHTML = `
    <div><b>${entries.length}</b>الإجمالي</div>
    <div><b>${learning}</b>قيد التعلّم</div>
    <div><b>${known}</b>متقنة</div>
  `;

  els.flashcardsList.innerHTML = "";
  els.flashcardsEmpty.style.display = entries.length ? "none" : "block";

  entries.forEach((entry) => {
    const card = document.createElement("div");
    card.className = "lw-card";
    card.innerHTML = `
      <div>
        <div class="lw-card-word">${entry.word}</div>
        <div class="lw-card-translation">${entry.translation}</div>
      </div>
      <div class="lw-card-actions">
        <button class="lw-card-status status-${entry.status}">
          ${entry.status === "known" ? "متقنة ✓" : "قيد التعلّم"}
        </button>
        <button class="lw-card-delete" title="حذف الكلمة">🗑️</button>
      </div>
    `;
    card.querySelector(".lw-card-status").addEventListener("click", async () => {
      const { flashcards } = await chrome.storage.local.get("flashcards");
      const key = flashcards[entry._key] ? entry._key : findKey(flashcards, entry.word);
      if (key) {
        flashcards[key].status =
          flashcards[key].status === "known" ? "learning" : "known";
        await chrome.storage.local.set({ flashcards });
      }
      renderFlashcards();
    });
    card.querySelector(".lw-card-delete").addEventListener("click", async () => {
      const { flashcards } = await chrome.storage.local.get("flashcards");
      const cards = flashcards || {};
      const key = cards[entry._key] ? entry._key : findKey(cards, entry.word);
      if (key) delete cards[key];
      // سفاري أحياناً ما يحفظ كائناً فاضياً؛ فإذا ما بقيت كلمات نمسح المفتاح نهائياً
      if (Object.keys(cards).length === 0) {
        await chrome.storage.local.remove("flashcards");
      } else {
        await chrome.storage.local.set({ flashcards: cards });
      }
      renderFlashcards();
    });
    els.flashcardsList.appendChild(card);
  });
}

loadSettings();
