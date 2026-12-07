// youtube.js — يلتقط ترجمات يوتيوب المدمجة (CC) ويعرضها بشكل مزدوج وملوّن.
// يتطلب أن يكون المستخدم قد فعّل الترجمة (CC) داخل مشغّل يوتيوب نفسه،
// لأن يوتيوب لا يمنح الإضافات وصولاً مباشراً لنص الترجمة قبل تفعيلها.

(function () {
  let lastText = "";
  let playerObserver = null;

  function findPlayer() {
    return document.querySelector("#movie_player") || document.querySelector(".html5-video-player");
  }

  function findCaptionContainer() {
    return document.querySelector(".ytp-caption-window-container");
  }

  function hideNativeCaptions(hide) {
    const el = findCaptionContainer();
    if (el) el.style.opacity = hide ? "0" : "1";
  }

  function getCaptionText() {
    const el = findCaptionContainer();
    if (!el) return "";
    // أثناء تبديل يوتيوب بين نص ترجمة قديم وجديد، قد يتواجد أكثر من
    // "نافذة ترجمة" (caption-window) لحظياً وإحداها في طور التلاشي.
    // نستبعد أي نافذة غير ظاهرة فعلياً لتفادي دمج نصين مختلفين.
    const windows = Array.from(el.querySelectorAll(".caption-window"));
    const activeWindows = windows.length
      ? windows.filter((w) => parseFloat(getComputedStyle(w).opacity || "1") > 0.5)
      : [el];

    return activeWindows
      .map((w) =>
        Array.from(w.querySelectorAll(".ytp-caption-segment"))
          .map((s) => s.textContent.trim())
          .join(" ")
      )
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function attachObserver() {
    const player = findPlayer();
    if (!player) return false;

    if (playerObserver) playerObserver.disconnect();

    let debounceTimer = null;
    playerObserver = new MutationObserver(() => {
      // يوتيوب يبدّل نوافذ الترجمة (تلاشي القديمة/ظهور الجديدة) عبر عدة
      // تعديلات DOM متتالية خلال أجزاء من الثانية. القراءة الفورية تلتقط
      // حالة وسطية فيها نص قديم وجديد مختلطين معاً، فننتظر استقرار DOM
      // قبل القراءة.
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        // نخفي ترجمة يوتيوب الأصلية فقط عندما يكون المفتاح الرئيسي مشغّلاً،
        // وإلا نُبقيها ظاهرة كالمعتاد (حتى لا تختفي الترجمة نهائياً).
        const master = window.Purrslate.isMasterOn && window.Purrslate.isMasterOn();
        hideNativeCaptions(!!master);
        if (!master) return;
        const text = getCaptionText();
        if (text !== lastText) {
          lastText = text;
          window.Purrslate.renderDualSubtitle(player, text);
        }
      }, 90);
    });
    playerObserver.observe(player, { childList: true, subtree: true, characterData: true });
    return true;
  }

  function init() {
    if (attachObserver()) return;
    // يوتيوب SPA — قد يتأخر ظهور المشغّل، أعد المحاولة
    const retry = setInterval(() => {
      if (attachObserver()) clearInterval(retry);
    }, 1000);
  }

  // يوتيوب لا يعيد تحميل الصفحة عند تغيير الفيديو، راقب تغيّر الرابط
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      lastText = "";
      setTimeout(init, 1000);
    }
  }).observe(document, { subtree: true, childList: true });

  init();
})();
