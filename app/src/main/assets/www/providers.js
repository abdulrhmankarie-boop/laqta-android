(function (global) {
  const PROVIDERS = {
    google_flow: {
      id: "google_flow",
      name: "Google Flow (Veo)",
      mode: "guided",
      freeDaily: true,
      help: "افضل رصيد يومي مجاني (~50 كريدت). افتح Flow والصق البرومبت لكل مشهد.",
      openUrl: "https://labs.google/fx/tools/flow",
      signupUrl: "https://labs.google/fx/tools/flow",
      maxClipSec: 8,
      scenesFor30: 4
    },
    dreamina: {
      id: "dreamina",
      name: "Dreamina / Seedance",
      mode: "guided",
      freeDaily: true,
      help: "كريدت يومي على Dreamina. Seedance قد يدعم حتى 30ث؛ المجاني غالبا قصير.",
      openUrl: "https://dreamina.capcut.com/ai-tool/generate",
      signupUrl: "https://dreamina.capcut.com",
      maxClipSec: 10,
      scenesFor30: 3
    },
    fal: {
      id: "fal",
      name: "fal.ai (API)",
      mode: "api",
      freeDaily: false,
      help: "مفتاحك من fal.ai — توليد داخل التطبيق ان وجد رصيد.",
      signupUrl: "https://fal.ai/dashboard/keys",
      openUrl: "https://fal.ai",
      maxClipSec: 6,
      scenesFor30: 5,
      models: [
        { id: "fal-ai/minimax/video-01-live", label: "MiniMax Live", seconds: 5 },
        { id: "fal-ai/minimax/video-01", label: "MiniMax", seconds: 6 },
        { id: "fal-ai/kling-video/v1.6/standard/text-to-video", label: "Kling 1.6", seconds: 5 }
      ]
    }
  };

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  async function falSubmit(apiKey, modelId, prompt, aspectRatio) {
    var url = "https://queue.fal.run/" + modelId;
    var body = { prompt: prompt, aspect_ratio: aspectRatio || "9:16" };
    if (modelId.indexOf("kling") !== -1) {
      body.duration = "5";
      body.aspect_ratio = "9:16";
    }
    var res = await fetch(url, {
      method: "POST",
      headers: { Authorization: "Key " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      var msg = (data && (data.detail || data.message || data.error)) || ("HTTP " + res.status);
      throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
    }
    return data;
  }

  async function falStatus(apiKey, statusUrl) {
    var res = await fetch(statusUrl, { headers: { Authorization: "Key " + apiKey } });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error((data && data.detail) || "فشل متابعة الحالة");
    return data;
  }

  async function falResult(apiKey, responseUrl) {
    var res = await fetch(responseUrl, { headers: { Authorization: "Key " + apiKey } });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error((data && data.detail) || "فشل جلب النتيجة");
    return data;
  }

  async function generateFal(apiKey, modelId, prompt, onProgress) {
    if (!apiKey) throw new Error("ادخل مفتاح fal.ai من الاعدادات");
    if (onProgress) onProgress(5, "ارسال الطلب…");
    var sub = await falSubmit(apiKey, modelId, prompt, "9:16");
    var statusUrl = sub.status_url || sub.statusUrl;
    var responseUrl = sub.response_url || sub.responseUrl;
    if (!statusUrl) {
      if (sub.video && sub.video.url) return { videoUrl: sub.video.url };
      if (sub.video_url) return { videoUrl: sub.video_url };
      throw new Error("لم يرجع الخادم رابط متابعة");
    }
    var tries = 0;
    while (tries < 90) {
      tries++;
      if (onProgress) onProgress(Math.min(90, 10 + tries), "انتظار التوليد… (" + tries + ")");
      await sleep(2500);
      var st = await falStatus(apiKey, statusUrl);
      var status = (st.status || st.state || "").toString().toUpperCase();
      if (status === "COMPLETED" || status === "OK" || status === "SUCCESS") {
        var result = responseUrl ? await falResult(apiKey, responseUrl) : st;
        var v = (result.video && result.video.url) || result.video_url ||
          (result.output && result.output.video && result.output.video.url) ||
          (st.video && st.video.url);
        if (!v) throw new Error("اكتمل التوليد بدون رابط فيديو");
        if (onProgress) onProgress(100, "جاهز");
        return { videoUrl: v };
      }
      if (status === "FAILED" || status === "ERROR") {
        throw new Error((st.error || st.message || "فشل التوليد").toString());
      }
    }
    throw new Error("انتهى وقت الانتظار");
  }

  global.LaqtaProviders = {
    PROVIDERS: PROVIDERS,
    generateFal: generateFal,
    list: function () {
      return Object.keys(PROVIDERS).map(function (k) { return PROVIDERS[k]; });
    }
  };
})(window);
