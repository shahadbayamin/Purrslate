// subtitle-common.js
// وظائف مشتركة تُستخدم من قبل youtube.js و netflix.js و disneyplus.js
// تُبنى هنا: صندوق الترجمة المزدوجة الملوّنة + التعامل مع البطاقات التعليمية.

window.Purrslate = window.Purrslate || {};

(function () {
  let settingsCache = null;
  let flashcardsCache = {};

  async function loadSettings() {
    const res = await chrome.runtime.sendMessage({ type: "GET_SETTINGS" });
    settingsCache = res.settings;
    return settingsCache;
  }

  async function loadFlashcards() {
    const r = await chrome.storage.local.get("flashcards");
    flashcardsCache = r.flashcards || {};
    return flashcardsCache;
  }

  let lastBox = null; // آخر صندوق ترجمة معروض (لتطبيق تغييرات اللون/الحجم فوراً)

  // يطبّق الحجم واللون فوراً على الترجمة الظاهرة
  function applyStyleNow() {
    if (!lastBox || !settingsCache) return;
    lastBox.style.fontSize = `${settingsCache.subtitleFontSize || 22}px`;
    const tl = lastBox.querySelector(".lw-line-translated");
    if (tl && settingsCache.translationColor) tl.style.color = settingsCache.translationColor;
  }

  // حدّث الإعدادات فوراً عند تغييرها (مثل المظهر/اللون/الحجم) بدون إعادة تحميل
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings && changes.settings.newValue) {
      settingsCache = changes.settings.newValue;
      applyStyleNow();
    }
  });

  // رسالة مباشرة من البوب-أب (احتياط لسفاري لو ما اشتغل storage.onChanged)
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "SETTINGS_UPDATED") {
      loadSettings().then(applyStyleNow);
    }
  });

  // فحص دوري للإعدادات (الأضمن لسفاري): لو تغيّر اللون/الحجم نطبّقه فوراً
  // حتى لو ما وصلت رسالة ولا اشتغل storage.onChanged.
  setInterval(async () => {
    try {
      const r = await chrome.storage.local.get("settings");
      if (r && r.settings) {
        const prevColor = settingsCache && settingsCache.translationColor;
        const prevSize = settingsCache && settingsCache.subtitleFontSize;
        settingsCache = { ...(settingsCache || {}), ...r.settings };
        if (r.settings.translationColor !== prevColor || r.settings.subtitleFontSize !== prevSize) {
          applyStyleNow();
        }
        // لو المفتاح الرئيسي مطفأ، أخفِ صندوق الترجمة (احتياط)
        if (!settingsCache.masterOn && lastBox) lastBox.style.display = "none";
      }
    } catch (e) {}
  }, 1500);

  function wordStatus(word) {
    const entry = flashcardsCache[word.toLowerCase()];
    if (!entry) return "new";
    return entry.status; // "learning" | "known"
  }

  // يبني صف كلمات قابلة للنقر، كل كلمة ملوّنة حسب حالتها
  function buildColorCodedLine(text) {
    const frag = document.createDocumentFragment();
    const tokens = text.split(/(\s+)/);
    tokens.forEach((tok) => {
      if (/^\s+$/.test(tok) || tok === "") {
        frag.appendChild(document.createTextNode(tok));
        return;
      }
      const clean = tok.replace(/[.,!?;:"'()]/g, "");
      const span = document.createElement("span");
      span.textContent = tok;
      span.className = "lw-word";
      if (clean) {
        const status = wordStatus(clean);
        span.classList.add(`lw-word-${status}`);
        span.dataset.word = clean;
      }
      frag.appendChild(span);
    });
    return frag;
  }

  function ensureOverlay(hostContainer) {
    let box = hostContainer.querySelector(".lw-subtitle-box");
    if (box) return box;
    box = document.createElement("div");
    box.className = "lw-subtitle-box";
    box.innerHTML = `
      <div class="lw-line lw-line-original"></div>
      <div class="lw-line lw-line-translated"></div>
    `;
    hostContainer.appendChild(box);

    box.addEventListener("click", async (e) => {
      const target = e.target.closest(".lw-word");
      if (!target || !target.dataset.word) return;
      showWordPopup(target, target.dataset.word, box);
    });

    return box;
  }

  async function showWordPopup(anchorEl, word, container) {
    document.querySelectorAll(".lw-popup").forEach((p) => p.remove());
    const popup = document.createElement("div");
    popup.className = "lw-popup";
    popup.textContent = "...جارِ الترجمة";
    document.body.appendChild(popup);

    const rect = anchorEl.getBoundingClientRect();
    popup.style.left = `${rect.left}px`;
    popup.style.top = `${rect.top - 56}px`;

    const settings = await loadSettings(); // نجلب الإعداد الطازج (مظهر حديث)
    const lightTheme = (settings.theme || "dark") === "light";
    popup.classList.add("lw-theme-" + (settings.theme || "dark"));
    // ستايل داخلي مضمون (يتغلّب على أي شيء)
    popup.style.background = lightTheme ? "#ffffff" : "#2b2b30";
    popup.style.color = lightTheme ? "#222222" : "#ffffff";
    const { translated } = await chrome.runtime.sendMessage({
      type: "TRANSLATE",
      text: word,
      sourceLang: settings.sourceLang,
      targetLang: settings.targetLang,
    });

    popup.innerHTML = `
      <div class="lw-popup-word">${word} <button class="lw-popup-speak" title="استمع للكلمة">🔊</button></div>
      <div class="lw-popup-translation">${translated}</div>
      <button class="lw-popup-add">+ أضف إلى البطاقات</button>
    `;
    // ترجمة البطاقة تتبع المظهر (أبيض بالداكن، أسود بالفاتح) — مو لون الفيديو
    const trEl = popup.querySelector(".lw-popup-translation");
    if (trEl) trEl.style.color = lightTheme ? "#222222" : "#ffffff";
    // زر الاستماع — ينطق الكلمة بالإنجليزية
    const speak = () => {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(word);
        u.lang = "en-US";
        window.speechSynthesis.speak(u);
      } catch (e) {}
    };
    popup.querySelector(".lw-popup-speak")?.addEventListener("click", (e) => {
      e.stopPropagation();
      speak();
    });
    popup.querySelector(".lw-popup-add").addEventListener("click", async () => {
      await chrome.runtime.sendMessage({
        type: "SAVE_FLASHCARD",
        word,
        translation: translated,
        context: anchorEl.closest(".lw-line")?.textContent?.trim() || "",
        source: location.hostname,
      });
      await loadFlashcards();
      popup.querySelector(".lw-popup-add").textContent = "✓ أُضيفت";
    });

    setTimeout(() => {
      document.addEventListener(
        "click",
        function closeOnce(ev) {
          if (!popup.contains(ev.target)) {
            popup.remove();
            document.removeEventListener("click", closeOnce);
          }
        },
        { once: true }
      );
    }, 0);
  }

  let renderSeq = 0;
  let hideTimer = null; // مهلة قبل إخفاء الصندوق (لتفادي الوميض عند انقطاع الترجمة لحظياً)

  // ترجمة حيّة تجري خلف الكلام: كل ما يكبر السطر (تظهر كلمة جديدة في CC)
  // نترجم النص الحالي كاملاً بطلب واحد ونحدّث العرض فوراً — لا ننتظر اكتمال
  // الجملة. طلب واحد لكل تحديث بدل عشرات الطلبات المتوازية = أسرع وبدون
  // رفض مؤقت من جوجل (429) الذي كان يسبّب التعليق على "…".
  // ترجمة كلمة-كلمة حيّة: كل كلمة جديدة تظهر في السطر تُترجم وتُضاف فوراً.
  // الكلمات الشائعة تُترجم لحظياً من القاموس المدمج (بلا إنترنت)، وغيرها
  // يظهر بالإنجليزي مؤقتاً ثم يتحوّل للعربي أول ما تصل ترجمته — فلا "تعليق".
  function renderWordByWord(line, text, settings) {
    const st = line._lwWB || (line._lwWB = { prev: "", gen: 0, items: [] });

    let newWords;
    if (st.prev && text.startsWith(st.prev)) {
      // السطر يكبر: نضيف الكلمات الجديدة فقط
      const diff = text.slice(st.prev.length).trim();
      newWords = diff ? diff.split(/\s+/) : [];
    } else {
      // جملة جديدة كلياً: نبدأ من الصفر
      st.items = [];
      st.gen++;
      newWords = text.trim() ? text.trim().split(/\s+/) : [];
    }
    st.prev = text;
    const gen = st.gen;

    // نعرض الكلمات المترجمة بالترتيب فقط. الكلمة اللي لسا ما وصلت ترجمتها
    // توقف العرض عندها (نحافظ على الترتيب) — فلا يظهر أي نص إنجليزي إطلاقاً.
    const paint = () => {
      const out = [];
      for (const it of st.items) {
        if (it.ar === null) break; // لسا ما تُرجمت — نقف (بلا إنجليزي)
        if (it.ar !== "") out.push(it.ar);
      }
      line.textContent = out.length ? out.join(" ") : "…";
    };

    newWords.forEach((w) => {
      const item = { ar: null };
      st.items.push(item);
      chrome.runtime
        .sendMessage({
          type: "TRANSLATE",
          text: w,
          sourceLang: settings.sourceLang,
          targetLang: settings.targetLang,
        })
        .then(({ translated }) => {
          if (st.gen !== gen) return; // بدأت جملة جديدة، تجاهل القديم
          item.ar = translated || ""; // لو فشلت الترجمة نتخطّاها (ما نعرض إنجليزي)
          paint();
        })
        .catch(() => {
          if (st.gen === gen) { item.ar = ""; paint(); }
        });
    });
    paint();
  }

  async function renderDualSubtitle(hostContainer, originalText, options = {}) {
    const mySeq = ++renderSeq;

    // المفتاح الرئيسي مطفأ؟ لا نعرض أي ترجمة (لا CC ولا صوتية) — نخفي الصندوق.
    const s0 = settingsCache || (await loadSettings());
    if (!s0.masterOn) {
      const box = hostContainer.querySelector(".lw-subtitle-box");
      if (box) box.style.display = "none";
      return;
    }

    if (!originalText) {
      // لا نخفي فوراً — ننتظر مهلة صغيرة، فلو رجعت الترجمة ما يصير وميض
      const box = hostContainer.querySelector(".lw-subtitle-box");
      if (box) {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          box.style.display = "none";
        }, 700);
      }
      return;
    }
    clearTimeout(hideTimer); // وصل نص، ألغِ الإخفاء المجدوَل
    const settings = settingsCache || (await loadSettings());
    loadFlashcards();
    if (mySeq !== renderSeq) return; // وصل نص أحدث أثناء الانتظار

    const box = ensureOverlay(hostContainer);
    lastBox = box; // نتذكّره لتطبيق تغييرات اللون/الحجم فوراً
    box.style.display = "flex";
    box.style.fontSize = `${settings.subtitleFontSize || 22}px`;

    const originalLine = box.querySelector(".lw-line-original");
    if (settings.hideOriginalText) {
      originalLine.style.display = "none";
    } else {
      originalLine.style.display = "block";
      originalLine.innerHTML = "";
      if (settings.colorCoding) {
        originalLine.appendChild(buildColorCodedLine(originalText));
      } else {
        originalLine.textContent = originalText;
      }
    }

    const translatedLine = box.querySelector(".lw-line-translated");
    const shouldShowTranslation = settings.hideOriginalText || settings.showDualSubtitles;
    translatedLine.classList.toggle("lw-line-translated-solo", !!settings.hideOriginalText);
    if (!shouldShowTranslation) {
      translatedLine.style.display = "none";
      return;
    }
    translatedLine.style.display = "block";
    if (settings.translationColor) translatedLine.style.color = settings.translationColor;

    // --- ترجمة السطر كاملاً مرة واحدة (معنى صحيح ومفهوم) ---
    // ترجمة الكلمة الواحدة خارج سياقها تطلع غلط، فنترجم الجملة كلها.
    // ويبقى بإمكان المستخدم الضغط على أي كلمة لمعرفة معناها منفردة.
    if (!translatedLine.textContent) translatedLine.textContent = "…";

    // الترجمة الصوتية (wholeLine) تترجم الجملة كاملة = عربي أنظف وأصح.
    // ترجمة CC تبقى كلمة-كلمة حيّة تجري خلف الكلام.
    if (options.wholeLine) {
      renderWholeSentence(translatedLine, originalText, settings);
    } else {
      renderWordByWord(translatedLine, originalText, settings);
    }
  }

  // ترجمة الجملة كاملة بطلب واحد (للصوت) — نعرض دائماً أحدث نتيجة وصلت.
  function renderWholeSentence(line, text, settings) {
    const st = line._lwWS || (line._lwWS = { seq: 0, applied: 0, shown: "", lastText: "" });
    if (text === st.lastText) return;
    st.lastText = text;
    const mySeq = ++st.seq;
    if (!line.textContent || line.textContent === "…") line.textContent = st.shown || "…";
    chrome.runtime
      .sendMessage({ type: "TRANSLATE", text, sourceLang: settings.sourceLang, targetLang: settings.targetLang })
      .then(({ translated }) => {
        if (mySeq <= st.applied) return;
        if (translated) { st.applied = mySeq; st.shown = translated; line.textContent = translated; }
      })
      .catch(() => {});
  }

  window.Purrslate.loadSettings = loadSettings;
  window.Purrslate.loadFlashcards = loadFlashcards;
  window.Purrslate.renderDualSubtitle = renderDualSubtitle;
  window.Purrslate.ensureOverlay = ensureOverlay;
  // هل المفتاح الرئيسي مشغّل؟ (يعتمد على الكاش المحدّث حيّاً)
  window.Purrslate.isMasterOn = () => !!(settingsCache && settingsCache.masterOn);

  // سخّن الكاش عند التحميل حتى تعرف بقية السكربتات حالة المفتاح فوراً
  loadSettings();
})();
