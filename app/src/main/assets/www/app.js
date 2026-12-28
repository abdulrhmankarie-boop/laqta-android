(function () {
  var KEY = "laqta-ai-v2";
  var isAndroid = typeof window.LaqtaAndroid !== "undefined";

  var state = {
    screen: "home",
    brief: "",
    style: "teach",
    targetSec: 30,
    providerId: "google_flow",
    modelId: "",
    apiKey: "",
    withVoice: true,
    busy: false,
    progress: 0,
    statusMsg: "",
    error: "",
    scenes: [],
    narration: "",
    caption: "",
    guideText: "",
    videoUrl: "",
    copied: false
  };

  var STYLES = [
    { id: "teach", label: "تعليمي" },
    { id: "diary", label: "يوميات" },
    { id: "product", label: "منتج" },
    { id: "turn", label: "تحول" },
    { id: "trend", label: "ترند" },
    { id: "story", label: "قصة" }
  ];

  var app = document.getElementById("app");

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d.apiKey) state.apiKey = d.apiKey;
      if (d.style) state.style = d.style;
      if (d.providerId) state.providerId = d.providerId;
      if (d.modelId) state.modelId = d.modelId;
      if (d.brief) state.brief = d.brief;
      if (typeof d.withVoice === "boolean") state.withVoice = d.withVoice;
      if (d.targetSec) state.targetSec = d.targetSec;
    } catch (e) {}
    var p = LaqtaProviders.PROVIDERS[state.providerId];
    if (p && p.models && p.models.length && !state.modelId) {
      state.modelId = p.models[0].id;
    }
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        apiKey: state.apiKey,
        style: state.style,
        providerId: state.providerId,
        modelId: state.modelId,
        brief: state.brief,
        withVoice: state.withVoice,
        targetSec: state.targetSec
      }));
    } catch (e) {}
  }

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function provider() {
    return LaqtaProviders.PROVIDERS[state.providerId] || LaqtaProviders.PROVIDERS.google_flow;
  }

  function sceneCount() {
    var p = provider();
    if (state.targetSec >= 28) return p.scenesFor30 || 4;
    if (state.targetSec >= 15) return 2;
    return 1;
  }

  function preparePackage() {
    state.error = "";
    var brief = (state.brief || "").trim();
    if (!brief) {
      state.error = "اكتب الفكرة أولاً";
      render();
      return false;
    }
    var n = sceneCount();
    state.scenes = LaqtaPrompt.buildScenes(brief, state.style, n);
    state.narration = LaqtaPrompt.buildNarration(brief, state.style, state.targetSec);
    state.caption = LaqtaPrompt.buildCaption(brief);
    state.guideText = LaqtaPrompt.copyGuideForProvider(state.providerId, state.scenes);
    persist();
    return true;
  }

  function copyText(text) {
    if (isAndroid && window.LaqtaAndroid.copyText) {
      window.LaqtaAndroid.copyText(text);
      state.copied = true;
      render();
      setTimeout(function () { state.copied = false; render(); }, 1500);
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        state.copied = true;
        render();
        setTimeout(function () { state.copied = false; render(); }, 1500);
      });
    }
  }

  function openExternal(url) {
    if (isAndroid && window.LaqtaAndroid.openUrl) {
      window.LaqtaAndroid.openUrl(url);
      return;
    }
    window.open(url, "_blank");
  }

  function speakPreview() {
    if (!state.narration) return;
    if (isAndroid && window.LaqtaAndroid.speakArabic) {
      window.LaqtaAndroid.speakArabic(state.narration);
    } else if (window.speechSynthesis) {
      var u = new SpeechSynthesisUtterance(state.narration);
      u.lang = "ar";
      speechSynthesis.speak(u);
    }
  }

  async function runApiGenerate() {
    if (!preparePackage()) return;
    var p = provider();
    if (p.mode !== "api") {
      state.screen = "guide";
      render();
      return;
    }
    state.busy = true;
    state.progress = 0;
    state.statusMsg = "بدء التوليد…";
    state.error = "";
    state.screen = "working";
    render();
    try {
      // generate first scene only for free-tier safety; user can loop
      var scene = state.scenes[0];
      var result = await LaqtaProviders.generateFal(
        state.apiKey,
        state.modelId || (p.models && p.models[0].id),
        scene.prompt,
        function (pct, msg) {
          state.progress = pct;
          state.statusMsg = msg;
          render();
        }
      );
      state.videoUrl = result.videoUrl;
      state.statusMsg = "تم توليد المشهد 1 — للمزيد كرّر أو استخدم الوضع الموجّه لـ 30ث";
      state.busy = false;
      state.screen = "result";
      render();
      if (state.withVoice && isAndroid && window.LaqtaAndroid.speakArabic) {
        // voice file path handled natively when saving
      }
    } catch (err) {
      state.busy = false;
      state.error = (err && err.message) ? err.message : String(err);
      state.screen = "home";
      render();
    }
  }

  function goGuide() {
    if (!preparePackage()) return;
    state.screen = "guide";
    render();
  }

  function saveVoiceOnly() {
    if (!state.narration) return;
    if (isAndroid && window.LaqtaAndroid.saveArabicVoice) {
      window.LaqtaAndroid.saveArabicVoice(state.narration);
    } else {
      speakPreview();
    }
  }

  function renderHome() {
    var plist = LaqtaProviders.list();
    var p = provider();
    var stylesHtml = STYLES.map(function (s) {
      return '<button type="button" class="chip' + (state.style === s.id ? " on" : "") +
        '" data-style="' + s.id + '">' + esc(s.label) + "</button>";
    }).join("");

    var provHtml = plist.map(function (x) {
      return '<button type="button" class="chip' + (state.providerId === x.id ? " on" : "") +
        '" data-prov="' + x.id + '">' + esc(x.name) +
        (x.freeDaily ? " · مجاني يومي" : "") + "</button>";
    }).join("");

    var modelHtml = "";
    if (p.mode === "api" && p.models) {
      modelHtml = '<label class="lbl">موديل fal</label><select id="modelSel">' +
        p.models.map(function (m) {
          return '<option value="' + esc(m.id) + '"' +
            (state.modelId === m.id ? " selected" : "") + ">" +
            esc(m.label) + " (~" + m.seconds + "ث)</option>";
        }).join("") + "</select>";
    }

    return (
      '<header class="top"><h1>لقطة AI</h1><p class="sub">فكرة → ريلز ~30ث + صوت عربي</p></header>' +
      '<section class="card">' +
      '<label class="lbl">فكرتك</label>' +
      '<textarea id="brief" rows="4" placeholder="مثال: 3 أخطاء تخسر فيها مشاهدين الريلز">' +
      esc(state.brief) + "</textarea>" +
      '<label class="lbl">الأسلوب</label><div class="chips">' + stylesHtml + "</div>" +
      '<label class="lbl">المدة المستهدفة</label>' +
      '<div class="chips">' +
      '<button type="button" class="chip' + (state.targetSec === 8 ? " on" : "") + '" data-sec="8">~8 ث</button>' +
      '<button type="button" class="chip' + (state.targetSec === 15 ? " on" : "") + '" data-sec="15">~15 ث</button>' +
      '<button type="button" class="chip' + (state.targetSec === 30 ? " on" : "") + '" data-sec="30">~30 ث</button>' +
      "</div>" +
      '<label class="lbl">خدمة التوليد</label><div class="chips">' + provHtml + "</div>" +
      '<p class="hint">' + esc(p.help) + "</p>" +
      modelHtml +
      (p.mode === "api" ?
        '<label class="lbl">مفتاح fal.ai</label><input id="apiKey" type="password" placeholder="fal_…" value="' +
        esc(state.apiKey) + '" />' : "") +
      '<label class="check"><input type="checkbox" id="voice"' + (state.withVoice ? " checked" : "") +
      "/> صوت عربي منطوق (TTS النظام)</label>" +
      (state.error ? '<p class="err">' + esc(state.error) + "</p>" : "") +
      '<div class="actions">' +
      (p.mode === "api"
        ? '<button type="button" class="btn primary" id="btnApi">توليد عبر API</button>'
        : "") +
      '<button type="button" class="btn primary" id="btnGuide">جهّز برومبتات 30ث وافتح الخدمة</button>' +
      '<button type="button" class="btn ghost" id="btnSettings">كيف يعمل؟</button>' +
      "</div></section>"
    );
  }

  function renderGuide() {
    var p = provider();
    var scenesHtml = state.scenes.map(function (s) {
      return (
        '<div class="scene">' +
        "<h3>مشهد " + s.index + " · ~" + s.secondsHint + " ث</h3>" +
        '<pre class="promptbox">' + esc(s.prompt) + "</pre>" +
        '<button type="button" class="btn small" data-copy-scene="' + s.index + '">نسخ برومبت المشهد</button>' +
        "</div>"
      );
    }).join("");

    return (
      '<header class="top"><button type="button" class="back" id="back">→ رجوع</button>' +
      "<h1>خطة ~" + state.targetSec + " ثانية</h1></header>" +
      '<section class="card">' +
      "<p>قسّمنا فكرتك إلى <b>" + state.scenes.length + "</b> مشاهد عمودية 9:16. " +
      "ولّد كل مشهد من <b>" + esc(p.name) + "</b> ثم الصقها أو استخدم كاب كت.</p>" +
      scenesHtml +
      '<label class="lbl">السرد العربي (صوت)</label>' +
      '<pre class="promptbox">' + esc(state.narration) + "</pre>" +
      '<div class="actions row">' +
      '<button type="button" class="btn small" id="copyNarr">نسخ السرد</button>' +
      '<button type="button" class="btn small" id="previewVoice">معاينة صوت</button>' +
      '<button type="button" class="btn small" id="saveVoice">حفظ ملف صوت</button>' +
      "</div>" +
      '<label class="lbl">كابشن جاهز</label>' +
      '<pre class="promptbox">' + esc(state.caption) + "</pre>" +
      '<button type="button" class="btn small" id="copyCap">نسخ الكابشن</button>' +
      '<div class="actions">' +
      '<button type="button" class="btn primary" id="openProv">افتح ' + esc(p.name) + "</button>" +
      '<button type="button" class="btn ghost" id="copyAll">نسخ كل البرومبتات</button>' +
      "</div>" +
      '<p class="hint">بعد تنزيل المقاطع: ادمجها في CapCut أو محرر هاتفك، ثم أضف ملف الصوت العربي من هنا.</p>' +
      "</section>"
    );
  }

  function renderWorking() {
    return (
      '<header class="top"><h1>جاري التوليد</h1></header>' +
      '<section class="card center">' +
      '<div class="bar"><div class="fill" style="width:' + state.progress + '%"></div></div>' +
      "<p>" + esc(state.statusMsg) + "</p></section>"
    );
  }

  function renderResult() {
    return (
      '<header class="top"><button type="button" class="back" id="back">→ رجوع</button><h1>النتيجة</h1></header>' +
      '<section class="card">' +
      (state.videoUrl
        ? '<video controls playsinline src="' + esc(state.videoUrl) + '" style="width:100%;border-radius:12px"></video>'
        : "") +
      "<p>" + esc(state.statusMsg) + "</p>" +
      '<pre class="promptbox">' + esc(state.narration) + "</pre>" +
      '<div class="actions">' +
      '<button type="button" class="btn primary" id="previewVoice">تشغيل الصوت العربي</button>' +
      '<button type="button" class="btn ghost" id="copyCap">نسخ الكابشن</button>' +
      '<button type="button" class="btn ghost" id="backHome">فكرة جديدة</button>' +
      "</div></section>"
    );
  }

  function renderHelp() {
    return (
      '<header class="top"><button type="button" class="back" id="back">→ رجوع</button><h1>كيف يعمل</h1></header>' +
      '<section class="card">' +
      "<ol class=\"steps\">" +
      "<li><b>Google Flow</b>: أفضل مجاني يومي (~40ث موزعة على مقاطع 8ث).</li>" +
      "<li><b>Dreamina / Seedance</b>: كريدت يومي؛ Seedance قد يطول أكثر حسب الرصيد.</li>" +
      "<li><b>fal.ai</b>: API داخل التطبيق بمفتاحك (رصيد تجريبي محدود).</li>" +
      "<li>لـ <b>30 ثانية</b>: نولّد عدة مشاهد قصيرة ونلصقها خارجيًا أو تكرر التوليد.</li>" +
      "<li><b>الصوت العربي</b>: من Text-to-Speech في أندرويد — ثبّت حزمة عربية من الإعدادات.</li>" +
      "</ol>" +
      '<p class="hint">لا توجد خدمة مجانية تعطي 30ث غير محدودة يوميًا. هذا التطبيق يستخرج أقصى استفادة من الرصيد اليومي + الصوت المحلي.</p>' +
      "</section>"
    );
  }

  function render() {
    var html = "";
    if (state.screen === "home") html = renderHome();
    else if (state.screen === "guide") html = renderGuide();
    else if (state.screen === "working") html = renderWorking();
    else if (state.screen === "result") html = renderResult();
    else if (state.screen === "help") html = renderHelp();
    else html = renderHome();
    if (state.copied) {
      html += '<div class="toast">تم النسخ</div>';
    }
    app.innerHTML = html;
    bind();
  }

  function bind() {
    var brief = document.getElementById("brief");
    if (brief) brief.addEventListener("input", function () { state.brief = brief.value; });

    document.querySelectorAll("[data-style]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.style = el.getAttribute("data-style");
        persist();
        render();
      });
    });
    document.querySelectorAll("[data-sec]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.targetSec = parseInt(el.getAttribute("data-sec"), 10) || 30;
        persist();
        render();
      });
    });
    document.querySelectorAll("[data-prov]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.providerId = el.getAttribute("data-prov");
        var p = provider();
        if (p.models && p.models[0]) state.modelId = p.models[0].id;
        persist();
        render();
      });
    });

    var modelSel = document.getElementById("modelSel");
    if (modelSel) modelSel.addEventListener("change", function () {
      state.modelId = modelSel.value;
      persist();
    });
    var apiKey = document.getElementById("apiKey");
    if (apiKey) apiKey.addEventListener("change", function () {
      state.apiKey = apiKey.value.trim();
      persist();
    });
    var voice = document.getElementById("voice");
    if (voice) voice.addEventListener("change", function () {
      state.withVoice = voice.checked;
      persist();
    });

    var btnApi = document.getElementById("btnApi");
    if (btnApi) btnApi.addEventListener("click", runApiGenerate);
    var btnGuide = document.getElementById("btnGuide");
    if (btnGuide) btnGuide.addEventListener("click", goGuide);
    var btnSettings = document.getElementById("btnSettings");
    if (btnSettings) btnSettings.addEventListener("click", function () {
      state.screen = "help";
      render();
    });
    var back = document.getElementById("back");
    if (back) back.addEventListener("click", function () {
      state.screen = "home";
      render();
    });
    var backHome = document.getElementById("backHome");
    if (backHome) backHome.addEventListener("click", function () {
      state.screen = "home";
      state.videoUrl = "";
      render();
    });
    var openProv = document.getElementById("openProv");
    if (openProv) openProv.addEventListener("click", function () {
      openExternal(provider().openUrl);
    });
    var copyAll = document.getElementById("copyAll");
    if (copyAll) copyAll.addEventListener("click", function () {
      copyText(state.guideText);
    });
    var copyNarr = document.getElementById("copyNarr");
    if (copyNarr) copyNarr.addEventListener("click", function () {
      copyText(state.narration);
    });
    var copyCap = document.getElementById("copyCap");
    if (copyCap) copyCap.addEventListener("click", function () {
      copyText(state.caption);
    });
    var previewVoice = document.getElementById("previewVoice");
    if (previewVoice) previewVoice.addEventListener("click", speakPreview);
    var saveVoice = document.getElementById("saveVoice");
    if (saveVoice) saveVoice.addEventListener("click", saveVoiceOnly);

    document.querySelectorAll("[data-copy-scene]").forEach(function (el) {
      el.addEventListener("click", function () {
        var idx = parseInt(el.getAttribute("data-copy-scene"), 10);
        var sc = state.scenes.filter(function (s) { return s.index === idx; })[0];
        if (sc) copyText(sc.prompt);
      });
    });
  }

  load();
  render();
})();
