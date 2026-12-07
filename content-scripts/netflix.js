// netflix.js — يلتقط الترجمة المدمجة في نتفلكس (يتطلب تفعيل الترجمة الإنجليزية من داخل نتفلكس).
// ملاحظة: نتفلكس تُغيّر أسماء الأصناف (class names) بشكل متكرر، لذلك نعتمد
// محددات متعددة كخطة بديلة لتقليل احتمال تعطّل الميزة.

(function () {
  let lastText = "";

  const SUBTITLE_SELECTORS = [
    ".player-timedtext",
    '[data-uia="player-timedtext-text-container"]',
  ];
  const VIDEO_CONTAINER_SELECTORS = [
    ".watch-video",
    ".NFPlayer",
    ".VideoContainer",
  ];

  function findSubtitleContainer() {
    for (const sel of SUBTITLE_SELECTORS) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function findVideoContainer() {
    for (const sel of VIDEO_CONTAINER_SELECTORS) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return document.body;
  }

  function getSubtitleText() {
    const el = findSubtitleContainer();
    if (!el) return "";
    return el.textContent.replace(/\s+/g, " ").trim();
  }

  function hideAllNative() {
    // نتفلكس أحياناً يُبقي أكثر من عنصر ترجمة في الصفحة بنفس الوقت
    // (نسخة مرئية + نسخة لقارئ الشاشة مثلاً)، فنخفي كل عنصر مطابق
    // مو بس أول واحد نلقاه، ونستخدم !important عشان ما يتم تجاوزه.
    SUBTITLE_SELECTORS.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        el.style.setProperty("opacity", "0", "important");
        el.style.setProperty("visibility", "hidden", "important");
      });
    });
  }

  function showAllNative() {
    SUBTITLE_SELECTORS.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        el.style.removeProperty("opacity");
        el.style.removeProperty("visibility");
      });
    });
  }

  function loop() {
    // نخفي ترجمة نتفلكس الأصلية فقط عند تشغيل المفتاح الرئيسي
    const master = window.Purrslate.isMasterOn && window.Purrslate.isMasterOn();
    if (master) {
      hideAllNative();
      const text = getSubtitleText();
      if (text !== lastText) {
        lastText = text;
        window.Purrslate.renderDualSubtitle(findVideoContainer(), text);
      }
    } else {
      showAllNative();
    }
    requestAnimationFrame(loop);
  }

  loop();
})();
