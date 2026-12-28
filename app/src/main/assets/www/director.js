(function (global) {
  const STYLES = [
    { id: "diary", label: "يوميات", hint: "لحظة من يومك" },
    { id: "teach", label: "تعليمي", hint: "خطوات تنحفظ" },
    { id: "product", label: "منتج", hint: "مشكلة وبعدين الحل" },
    { id: "turn", label: "قبل وبعد", hint: "التحوّلة واضحة" },
    { id: "trend", label: "ترند", hint: "هوك سريع ولفتة" },
    { id: "story", label: "حكاية", hint: "بداية وعقدة ونهاية" },
  ];

  const FILLER =
    /^(عايز|عاوز|عايزة|عايزين|بدي|بدنا|نبي|نريد|نعمل|اعمل|اعملي|اعملوا|ريل|ريلز|فيديو|مقطع|مقاطع|عن|فى|في|على|من|الى|إلى|ان|أن|إن|انستغرام|انستجرام|انستا|instagram|reel|reels|ستايل|اسلوب|أسلوب|لمدة|مدة|ثانية|ثواني|ثانيه|لو|سمحت|ممكن|ياريت|يا|كده|كذا|حول|بخصوص|ال|و|أو|او|مع|بعد|قبل|هذا|هذه|ده|دي|دا|علشان|عشان|بتاع)$/i;

  const ROLE_LABEL = { hook: "هوك", step: "خطوة", beat: "لقطة", cta: "دعوة" };

  const CTA = {
    diary: ["جرّبها بكرة", "احفظ اللحظة", "ابعتها لحد"],
    teach: ["احفظ الريل", "ارجع للخطوة الأولى", "طبّق واحدة بس"],
    product: ["التفاصيل تحت", "جرّبه الأسبوع ده", "احفظه قبل ما تنسى"],
    turn: ["الفرق في اللقطة", "احفظ وارجع لها", "ابدأ بالنسخة الجديدة"],
    trend: ["تابع للباقي", "اعملها بطريقتك", "متسحبش دلوقتي"],
    story: ["احكِلي موقفك", "النهاية كانت كده", "احفظ الحكاية"],
  };

  const MID = {
    diary: ["من غير ما أحد يشوف", "التفصيل الصغير", "نفس الروتين، أهدى", "قبل ما اليوم يزحم"],
    teach: ["ابدأ بأصغر جزء", "ثبّت عادة واحدة", "شيل اللي بيشتتك", "قيس بعد أسبوع"],
    product: ["المشكلة مش فيك", "الحل أبسط", "من أول استعمال", "من غير تعقيد"],
    turn: ["قبل التغيير", "غيّرت حاجة واحدة", "بعد أسبوع", "النتيجة بهدوء"],
    trend: ["الكل بيعمل كده", "بس فيه لفتة", "الفرق في التوقيت", "سيبها لآخر ثانية"],
    story: ["في الأول كنت متأكد", "لحد ما اتقلبت", "الدرس كان صغير", "محدش قالها صريحة"],
  };

  function hash(value) {
    let h = 0;
    for (const ch of value) h = (h * 33 + (ch.codePointAt(0) || 0)) >>> 0;
    return h;
  }

  function shortLine(value, max = 34) {
    const text = String(value || "").replace(/\s+/g, " ").trim();
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const space = cut.lastIndexOf(" ");
    return (space > 12 ? cut.slice(0, space) : cut).trim();
  }

  function extractTopic(brief) {
    const cleaned = String(brief || "")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    const words = cleaned.split(" ").filter((w) => w && !FILLER.test(w) && !/^\d+$/.test(w));
    let topic = words.join(" ").trim() || cleaned || "فكرتك";
    const parts = topic.split(" ");
    if (parts.length > 5) topic = parts.slice(0, 5).join(" ");
    if (topic.length > 42) topic = topic.slice(0, 40).trim() + "…";
    return topic;
  }

  function clauses(brief) {
    return String(brief || "")
      .split(/[،,\n]|(?:\sثم\s)|(?:\sوبعدين\s)|(?:\sبعدين\s)/)
      .map((p) => shortLine(p.replace(/^[و]\s+/, "")))
      .filter((p) => p.length >= 6);
  }

  function slotCount(seconds) {
    if (seconds <= 15) return 4;
    if (seconds <= 30) return 5;
    if (seconds <= 60) return 6;
    return 7;
  }

  function rolesFor(style, count) {
    const full = {
      diary: ["hook", "beat", "beat", "beat", "beat", "beat", "cta"],
      teach: ["hook", "step", "step", "step", "step", "step", "cta"],
      product: ["hook", "beat", "beat", "beat", "beat", "beat", "cta"],
      turn: ["hook", "beat", "beat", "beat", "beat", "beat", "cta"],
      trend: ["hook", "beat", "beat", "beat", "beat", "beat", "cta"],
      story: ["hook", "beat", "beat", "beat", "beat", "beat", "cta"],
    };
    const roles = full[style] || full.teach;
    if (count >= roles.length) return roles.slice(0, count);
    if (count <= 2) return ["hook", "cta"].slice(0, count);
    return [roles[0], ...roles.slice(1, count - 1), "cta"];
  }

  function timings(total, count) {
    const hook = Math.min(2.8, Math.max(1.8, total * 0.14));
    const cta = Math.min(3.6, Math.max(2.2, total * 0.16));
    const middleCount = Math.max(count - 2, 0);
    const remain = Math.max(total - (middleCount > 0 ? hook + cta : total), 0);
    const middle = middleCount > 0 ? remain / middleCount : 0;
    const raw =
      middleCount > 0 ? [hook, ...Array.from({ length: middleCount }, () => middle), cta] : [total];
    const rounded = raw.map((v) => Math.round(v * 10) / 10);
    const drift = Math.round((total - rounded.reduce((a, b) => a + b, 0)) * 10) / 10;
    const last = rounded.length - 1;
    rounded[last] = Math.round((rounded[last] + drift) * 10) / 10;
    return rounded;
  }

  function hashtags(topic, style) {
    const styleTag = {
      diary: "يوميات",
      teach: "تعلم_معايا",
      product: "منتج",
      turn: "قبل_وبعد",
      trend: "ترند",
      story: "حكاية",
    };
    const words = topic
      .split(" ")
      .map((w) => w.replace(/…/g, ""))
      .filter((w) => w.length > 2)
      .slice(0, 3)
      .map((w) => "#" + w.replace(/\s/g, "_"));
    return [...new Set([...words, "#" + (styleTag[style] || "ريلز"), "#ريلز"])].slice(0, 6);
  }

  function composeCaption(beats, tags) {
    const lines = beats.map((b) => b.overlay).filter(Boolean);
    const head = lines[0] || "";
    const rest = lines.slice(1).join("\n");
    return [head, rest, tags.join(" ")].filter(Boolean).join("\n\n");
  }

  function overlayFor(role, style, topic, brief, ordinal, bits, salt) {
    if (role === "hook") {
      const q = String(brief || "").trim();
      if (/[؟?]$/.test(q) && q.length <= 36) return q;
      return shortLine(topic, 32) || "خد بالك";
    }
    if (role === "cta") {
      const bank = CTA[style] || CTA.teach;
      return bank[salt % bank.length];
    }
    if (bits[ordinal]) return bits[ordinal];
    const bank = MID[style] || MID.teach;
    return bank[(ordinal + salt) % bank.length] || shortLine(topic);
  }

  function bpmFor(style) {
    return { trend: 124, teach: 108, product: 112, turn: 100, story: 90, diary: 96 }[style] || 100;
  }

  function direct({ brief, style, duration }) {
    const topic = extractTopic(brief);
    const salt = hash(topic + "|" + style + "|" + duration);
    const count = slotCount(duration);
    const roles = rolesFor(style, count);
    const spans = timings(duration, roles.length);
    const bits = clauses(brief).filter((b) => b !== topic);
    let stepOrdinal = 0;
    const beats = roles.map((role, index) => {
      const ordinal = role === "step" || role === "beat" ? stepOrdinal++ : 0;
      return {
        id: "beat-" + index,
        role,
        label: ROLE_LABEL[role],
        overlay: overlayFor(role, style, topic, brief, ordinal, bits, salt),
        seconds: spans[index] || 2,
      };
    });
    const tags = hashtags(topic, style);
    return {
      id: "plan-" + salt.toString(36),
      topic,
      style,
      duration,
      beats,
      caption: composeCaption(beats, tags),
      hashtags: tags,
      bpm: bpmFor(style),
      notes: [
        "الموضوع: " + topic + ".",
        "الهوك " + (beats[0]?.seconds || 2).toFixed(1) + " ث في الأول.",
        beats.length + " مشاهد على " + duration + " ث، قصّة ٩:١٦.",
        "النص في نص الشاشة، بعيد عن أزرار إنستغرام.",
      ],
    };
  }

  global.LaqtaDirector = {
    STYLES,
    direct,
    composeCaption,
    extractTopic,
  };
})(window);
