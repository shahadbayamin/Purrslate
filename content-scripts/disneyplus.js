// disneyplus.js — يلتقط الترجمة المدمجة في ديزني+ (يتطلب تفعيل الترجمة الإنجليزية من داخل التطبيق).
// محددات ديزني+ قد تتغيّر مع التحديثات؛ القائمة أدناه تغطي الأنماط الشائعة حالياً.

(function () {
  let lastText = "";

  const SUBTITLE_SELECTORS = [
    ".dss-subtitle-renderer-container",
    ".btm-media-client-element + div",
    '[data-testid="subtitle-container"]',
  ];

  function findSubtitleContainer() {
    for (const sel of SUBTITLE_SELECTORS) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function findPlayerRoot() {
    return (
      document.querySelector(".btm-media-client-element")?.closest("div") ||
      document.body
    );
  }

  function getSubtitleText() {
    const el = findSubtitleContainer();
    if (!el) return "";
    return el.textContent.replace(/\s+/g, " ").trim();
  }

  function loop() {
    const subEl = findSubtitleContainer();
    // نخفي ترجمة ديزني الأصلية فقط عند تشغيل المفتاح الرئيسي
    const master = window.Purrslate.isMasterOn && window.Purrslate.isMasterOn();
    if (subEl) subEl.style.opacity = master ? "0" : "1";
    if (master) {
      const text = getSubtitleText();
      if (text !== lastText) {
        lastText = text;
        window.Purrslate.renderDualSubtitle(findPlayerRoot(), text);
      }
    }
    requestAnimationFrame(loop);
  }

  loop();
})();
