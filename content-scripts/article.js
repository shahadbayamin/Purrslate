// article.js — يعمل على أي صفحة ويب عادية (مقالات، مانجا نصية، إلخ).
// عند تحديد كلمة أو عبارة بأي لغة، يظهر زر ترجمة صغير بجانبها.

(function () {
  let settings = null;
  let popupEl = null;

  chrome.runtime.sendMessage({ type: "GET_SETTINGS" }).then((r) => {
    settings = r.settings;
  });

  // حدّث الإعدادات فوراً عند تغييرها (مثل المظهر)
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings && changes.settings.newValue) {
      settings = changes.settings.newValue;
    }
  });

  function removePopup() {
    if (popupEl) {
      popupEl.remove();
      popupEl = null;
    }
  }

  document.addEventListener("mouseup", (e) => {
    if (settings && settings.hoverTranslateOnArticles === false) return;
    if (popupEl && popupEl.contains(e.target)) return;

    const selection = window.getSelection();
    const text = selection.toString().trim();
    removePopup();

    if (!text || text.length > 60 || !/\p{L}/u.test(text)) return;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    popupEl = document.createElement("div");
    popupEl.className = "lw-mini-btn lw-theme-" + ((settings && settings.theme) || "dark");
    const miniLight = ((settings && settings.theme) || "dark") === "light";
    popupEl.style.background = miniLight ? "#ffffff" : "#2b2b30";
    popupEl.style.color = miniLight ? "#222222" : "#ffffff";
    popupEl.textContent = "🌐 ترجم";
    popupEl.style.left = `${rect.left + window.scrollX}px`;
    popupEl.style.top = `${rect.top + window.scrollY - 34}px`;
    document.body.appendChild(popupEl);

    popupEl.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      popupEl.textContent = "...جارِ الترجمة";
      const s = (await chrome.runtime.sendMessage({ type: "GET_SETTINGS" })).settings; // إعداد طازج (مظهر حديث)
      settings = s;
      const { translated } = await chrome.runtime.sendMessage({
        type: "TRANSLATE",
        text,
        sourceLang: s.sourceLang,
        targetLang: s.targetLang,
      });

      const card = document.createElement("div");
      const lightTheme = ((s && s.theme) || "dark") === "light";
      card.className = "lw-popup lw-theme-" + ((s && s.theme) || "dark");
      card.style.left = popupEl.style.left;
      card.style.top = popupEl.style.top;
      card.style.background = lightTheme ? "#ffffff" : "#2b2b30";
      card.style.color = lightTheme ? "#222222" : "#ffffff";
      card.innerHTML = `
        <div class="lw-popup-word">${text} <button class="lw-popup-speak" title="استمع">🔊</button></div>
        <div class="lw-popup-translation">${translated}</div>
        <button class="lw-popup-add">+ أضف إلى البطاقات</button>
      `;
      // ترجمة البطاقة تتبع المظهر (أبيض بالداكن، أسود بالفاتح)
      const trEl = card.querySelector(".lw-popup-translation");
      if (trEl) trEl.style.color = lightTheme ? "#222222" : "#ffffff";
      // زر الاستماع — ينطق النص المحدَّد
      card.querySelector(".lw-popup-speak")?.addEventListener("click", (evt) => {
        evt.stopPropagation();
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = "en-US";
          window.speechSynthesis.speak(u);
        } catch (er) {}
      });
      removePopup();
      document.body.appendChild(card);
      popupEl = card;

      card.querySelector(".lw-popup-add").addEventListener("click", async () => {
        await chrome.runtime.sendMessage({
          type: "SAVE_FLASHCARD",
          word: text,
          translation: translated,
          context: (range.startContainer.parentElement?.textContent || "").slice(0, 200),
          source: location.hostname,
        });
        card.querySelector(".lw-popup-add").textContent = "✓ أُضيفت";
      });
    });
  });

  document.addEventListener("mousedown", (e) => {
    if (popupEl && !popupEl.contains(e.target)) removePopup();
  });
})();
