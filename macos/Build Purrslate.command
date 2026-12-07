#!/bin/bash
cd "$(dirname "$0")"
echo "=============================="
echo "  بناء وتشغيل Purrslate 🐱"
echo "=============================="
pkill -x Purrslate 2>/dev/null && sleep 1
if ! xcode-select -p >/dev/null 2>&1; then
  echo "⚙️ تثبيت أدوات المطوّر (مرة وحدة)..."
  xcode-select --install
  read -p "بعد ما يخلّص التثبيت اضغط Enter للمتابعة..."
fi
if bash build.sh; then
  open "$HOME/Applications/Purrslate.app"
  echo ""
  echo "✅ تم التثبيت في: ~/Applications/Purrslate.app  (يظهر في Launchpad)\n   فعّل الإضافة من إعدادات سفاري."
else
  echo ""
  echo "❌ صار خطأ أثناء البناء (شوف الرسائل فوق)."
fi
echo ""
read -p "اضغط Enter للإغلاق..."
