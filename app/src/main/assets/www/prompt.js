(function (global) {
  function cleanTopic(brief) {
    var t = String(brief || "").trim().replace(/\s+/g, " ");
    if (t.length > 180) t = t.slice(0, 177) + "…";
    return t || "موضوع عام للريلز";
  }

  var STYLE_HINT = {
    diary: "personal diary vlog tone, intimate close-up, natural light",
    teach: "educational explainer, clear on-screen focus, clean background",
    product: "product showcase, soft studio light, premium feel",
    turn: "before-after transformation energy, dynamic motion",
    trend: "trendy vertical social clip, bold motion, modern aesthetic",
    story: "cinematic storytelling, emotional lighting, narrative framing"
  };

  function buildScenes(brief, style, sceneCount) {
    var topic = cleanTopic(brief);
    var styleEn = STYLE_HINT[style] || STYLE_HINT.teach;
    var n = Math.max(1, Math.min(6, sceneCount || 4));
    var beats = [
      "opening hook that grabs attention in the first second",
      "main point or demonstration of the idea",
      "supporting detail or second angle of the same idea",
      "emotional or practical payoff",
      "strong closing frame ready for a call to action",
      "final memorable visual related to the topic"
    ];
    var scenes = [];
    for (var i = 0; i < n; i++) {
      var beat = beats[i] || beats[beats.length - 1];
      var prompt =
        "Vertical 9:16 Instagram Reels shot. Topic: " + topic +
        ". Scene " + (i + 1) + " of " + n + ": " + beat +
        ". Style: " + styleEn +
        ". Cinematic, high quality, coherent subject across scenes, no text overlays, no watermark, no logos.";
      scenes.push({
        index: i + 1,
        beat: beat,
        prompt: prompt,
        secondsHint: Math.round(30 / n)
      });
    }
    return scenes;
  }

  function buildSinglePrompt(brief, style, seconds) {
    var topic = cleanTopic(brief);
    var styleEn = STYLE_HINT[style] || STYLE_HINT.teach;
    var sec = seconds || 8;
    return (
      "Vertical 9:16 Instagram Reels, about " + sec + " seconds. Topic: " + topic +
      ". Style: " + styleEn +
      ". Strong opening hook, clear subject, smooth motion, high quality, no text overlays, no watermark."
    );
  }

  function buildNarration(brief, style, targetSeconds) {
    var topic = cleanTopic(brief);
    var open = {
      diary: "خليني أحكيلك بسرعة. ",
      teach: "ركز معي بهالخطوة. ",
      product: "هيدا الشي بيختصر عليك الوقت. ",
      turn: "شوف الفرق بنفسك. ",
      trend: "خد بالك من اللقطة. ",
      story: "كانت الحكاية هيك. "
    };
    var close = {
      diary: " جرّبها أنت كمان.",
      teach: " طبّقها اليوم.",
      product: " التفاصيل بالكابشن.",
      turn: " ابدأ التغيير من هلق.",
      trend: " كمّل للآخر.",
      story: " احفظ اللحظة."
    };
    var body = topic;
    if ((targetSeconds || 8) >= 20) {
      body = topic + ". الفكرة بسيطة: ركّز على الجوهر، خلّي اللقطة واضحة، وختم بجملة تقنع المشاهد.";
    }
    return (open[style] || "") + body + (close[style] || "");
  }

  function buildCaption(brief) {
    var topic = cleanTopic(brief);
    return topic + "\n\n#ريلز #انستغرام #محتوى_عربي #AI #لقطة #Reels #viral";
  }

  function copyGuideForProvider(providerId, scenes) {
    var lines = [];
    lines.push("=== لقطة AI — برومبتات جاهزة ===");
    lines.push("النسبة: 9:16 | الهدف: ريلز ~30 ثانية");
    lines.push("");
    scenes.forEach(function (s) {
      lines.push("--- مشهد " + s.index + " (~" + s.secondsHint + " ث) ---");
      lines.push(s.prompt);
      lines.push("");
    });
    if (providerId === "google_flow") {
      lines.push("Google Flow: كل مشهد توليد منفصل (حوالي 8 ث) ثم نزّل.");
    }
    if (providerId === "dreamina") {
      lines.push("Dreamina: اختر Seedance إن توفر، 9:16، والصق المشهد.");
    }
    lines.push("بعد التنزيل: ارجع للتطبيق → أضف الصوت العربي.");
    return lines.join("\n");
  }

  global.LaqtaPrompt = {
    cleanTopic: cleanTopic,
    buildScenes: buildScenes,
    buildSinglePrompt: buildSinglePrompt,
    buildNarration: buildNarration,
    buildCaption: buildCaption,
    copyGuideForProvider: copyGuideForProvider
  };
})(window);
