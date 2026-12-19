(() => {
  "use strict";

  const STORAGE_KEY = "imagesearch_pages_profiles_v1";
  const CUSTOM_MODELS_KEY = "imagesearch_pages_custom_models_v1";
  const THEME_KEY = "imagesearch_solver_theme";

  const OCR_PROVIDERS = [
    {
      id: "gemini",
      name: "Google Gemini",
      models: ["gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.5-pro"],
      requiresBaseUrl: false,
      placeholder: "AIzaSy...",
    },
    {
      id: "openai",
      name: "OpenAI (ChatGPT Vision)",
      models: ["gpt-4o-mini", "gpt-4o"],
      requiresBaseUrl: false,
      placeholder: "sk-...",
    },
    {
      id: "grok",
      name: "Grok (xAI Vision)",
      models: ["grok-2-vision-1212"],
      requiresBaseUrl: false,
      defaultBaseUrl: "https://api.x.ai/v1",
      placeholder: "xai-...",
    },
    {
      id: "openrouter",
      name: "OpenRouter (Vision)",
      models: ["google/gemini-2.0-flash-001", "openai/gpt-4o-mini", "anthropic/claude-3.5-sonnet"],
      requiresBaseUrl: false,
      placeholder: "sk-or-v1-...",
    },
    {
      id: "groq",
      name: "Groq (Vision)",
      models: ["meta-llama/llama-4-scout-17b-16e-instruct"],
      requiresBaseUrl: false,
      placeholder: "gsk_...",
    },
    {
      id: "mistral",
      name: "Mistral AI (Vision)",
      models: ["pixtral-12b-2409", "mistral-small-latest"],
      requiresBaseUrl: false,
      placeholder: "Mistral API Key",
    },
    {
      id: "ocrspace",
      name: "OCR.space",
      models: ["eng", "vie"],
      requiresBaseUrl: false,
      placeholder: "K8...",
    },
    {
      id: "ollama",
      name: "Ollama (Local)",
      models: ["llama3.2-vision", "llava"],
      requiresBaseUrl: false,
      defaultBaseUrl: "http://localhost:11434/v1",
      placeholder: "ollama (bất kỳ ký tự)",
    },
    {
      id: "together",
      name: "Together AI (Vision)",
      models: ["meta-llama/Llama-Vision-Free", "Qwen/Qwen2.5-VL-72B-Instruct"],
      requiresBaseUrl: false,
      placeholder: "Together API Key",
    },
    {
      id: "fireworks",
      name: "Fireworks AI (Vision)",
      models: ["accounts/fireworks/models/llama-v3p2-11b-vision-instruct"],
      requiresBaseUrl: false,
      placeholder: "fw_...",
    },
    {
      id: "custom_openai",
      name: "Custom OpenAI-Compatible",
      models: ["gpt-4o-mini"],
      requiresBaseUrl: true,
      defaultBaseUrl: "https://api.openai.com/v1",
      placeholder: "API Key",
    },
  ];

  const SOLVER_PROVIDERS = [
    {
      id: "gemini",
      name: "Google Gemini",
      models: ["gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.5-pro"],
      requiresBaseUrl: false,
      placeholder: "AIzaSy...",
    },
    {
      id: "openai",
      name: "OpenAI (ChatGPT)",
      models: ["gpt-4o-mini", "gpt-4o", "o3-mini"],
      requiresBaseUrl: false,
      placeholder: "sk-...",
    },
    {
      id: "anthropic",
      name: "Anthropic Claude",
      models: ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest"],
      requiresBaseUrl: false,
      placeholder: "sk-ant-...",
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      models: ["deepseek-chat", "deepseek-reasoner"],
      requiresBaseUrl: false,
      defaultBaseUrl: "https://api.deepseek.com/v1",
      placeholder: "sk-...",
    },
    {
      id: "grok",
      name: "Grok (xAI)",
      models: ["grok-3-mini", "grok-3", "grok-2-latest"],
      requiresBaseUrl: false,
      defaultBaseUrl: "https://api.x.ai/v1",
      placeholder: "xai-...",
    },
    {
      id: "groq",
      name: "Groq",
      models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
      requiresBaseUrl: false,
      placeholder: "gsk_...",
    },
    {
      id: "mistral",
      name: "Mistral AI",
      models: ["mistral-small-latest", "mistral-large-latest", "codestral-latest"],
      requiresBaseUrl: false,
      placeholder: "Mistral API Key",
    },
    {
      id: "cerebras",
      name: "Cerebras",
      models: ["llama-3.3-70b", "llama3.1-8b", "qwen-3-32b"],
      requiresBaseUrl: false,
      placeholder: "csk-...",
    },
    {
      id: "huggingface",
      name: "Hugging Face Inference",
      models: ["deepseek-ai/DeepSeek-R1", "meta-llama/Llama-3.3-70B-Instruct", "Qwen/Qwen2.5-72B-Instruct"],
      requiresBaseUrl: false,
      placeholder: "hf_...",
    },
    {
      id: "sambanova",
      name: "SambaNova Cloud",
      models: ["Meta-Llama-3.3-70B-Instruct", "DeepSeek-R1", "Qwen2.5-72B-Instruct"],
      requiresBaseUrl: false,
      placeholder: "SambaNova API Key",
    },
    {
      id: "nvidia",
      name: "NVIDIA NIM",
      models: [
        "nvidia/nemotron-4-340b-instruct",
        "meta/llama-3.3-70b-instruct",
        "deepseek-ai/deepseek-r1",
        "qwen/qwen2.5-72b-instruct",
      ],
      requiresBaseUrl: false,
      placeholder: "nvapi-...",
    },
    {
      id: "together",
      name: "Together AI",
      models: ["meta-llama/Llama-3.3-70B-Instruct-Turbo", "deepseek-ai/DeepSeek-V3", "Qwen/Qwen2.5-72B-Instruct-Turbo"],
      requiresBaseUrl: false,
      placeholder: "Together API Key",
    },
    {
      id: "fireworks",
      name: "Fireworks AI",
      models: ["accounts/fireworks/models/llama-v3p3-70b-instruct", "accounts/fireworks/models/deepseek-v3"],
      requiresBaseUrl: false,
      placeholder: "fw_...",
    },
    {
      id: "openrouter",
      name: "OpenRouter",
      models: [
        "openai/gpt-4o-mini",
        "google/gemini-2.5-flash",
        "deepseek/deepseek-chat",
        "anthropic/claude-3.5-sonnet",
        "nvidia/nemotron-4-340b-instruct",
        "meta-llama/llama-3.3-70b-instruct:free",
      ],
      requiresBaseUrl: false,
      placeholder: "sk-or-v1-...",
    },
    {
      id: "ollama",
      name: "Ollama (Local)",
      models: ["qwen2.5:7b", "llama3.2", "deepseek-r1:7b"],
      requiresBaseUrl: false,
      defaultBaseUrl: "http://localhost:11434/v1",
      placeholder: "ollama (bất kỳ ký tự)",
    },
    {
      id: "custom_openai",
      name: "Custom OpenAI-Compatible",
      models: ["gpt-4o-mini"],
      requiresBaseUrl: true,
      defaultBaseUrl: "https://api.openai.com/v1",
      placeholder: "API Key",
    },
  ];

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ocr: Array.isArray(parsed.ocr) ? parsed.ocr : [],
          solver: Array.isArray(parsed.solver) ? parsed.solver : [],
          selectedOcrId: parsed.selectedOcrId || "",
          selectedSolverId: parsed.selectedSolverId || "",
        };
      }
    } catch { }
    return { ocr: [], solver: [], selectedOcrId: "", selectedSolverId: "" };
  }

  function saveStore(store) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }

  function loadCustomModels() {
    try {
      const raw = localStorage.getItem(CUSTOM_MODELS_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch { }
    return {};
  }

  function addCustomModel(role, providerId, modelName) {
    const clean = (modelName || "").trim();
    if (!clean) return;
    const all = loadCustomModels();
    const key = `${role}:${providerId}`;
    const list = Array.isArray(all[key]) ? all[key] : [];
    if (!list.includes(clean)) {
      list.push(clean);
      all[key] = list;
      localStorage.setItem(CUSTOM_MODELS_KEY, JSON.stringify(all));
    }
  }

  function getModelsFor(role, providerId) {
    const registry = role === "ocr" ? OCR_PROVIDERS : SOLVER_PROVIDERS;
    const meta = registry.find((p) => p.id === providerId);
    const builtIn = meta ? [...meta.models] : [];
    const custom = loadCustomModels()[`${role}:${providerId}`] || [];
    const merged = [...builtIn];
    custom.forEach((m) => {
      if (!merged.includes(m)) merged.push(m);
    });
    return merged;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
  }

  function initTheme(btnEl) {
    const saved = localStorage.getItem(THEME_KEY) || "dark";
    applyTheme(saved);
    if (btnEl) {
      btnEl.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme");
        applyTheme(current === "dark" ? "light" : "dark");
      });
    }
  }

  function getGeminiModelsChain(primary) {
    const chosen = primary || "gemini-4-hydrogen";
    const fallbacks = ["gemini-3.5-flash-lite", "gemini-2.5-flash"];
    const chain = [chosen];
    fallbacks.forEach((m) => {
      if (!chain.includes(m)) chain.push(m);
    });
    return chain;
  }

  function enhanceSelect(selectEl) {
    if (!selectEl) return;
    let wrapper = selectEl.nextElementSibling;
    if (!wrapper || !wrapper.classList.contains("glass-select")) {
      selectEl.classList.add("native-select-hidden");
      wrapper = document.createElement("div");
      wrapper.className = "glass-select";
      if (selectEl.classList.contains("compact")) wrapper.classList.add("compact");

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "glass-select-trigger";
      trigger.setAttribute("aria-haspopup", "listbox");
      trigger.setAttribute("aria-expanded", "false");

      const labelSpan = document.createElement("span");
      labelSpan.className = "glass-select-label";

      const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      chevron.setAttribute("class", "glass-select-chevron");
      chevron.setAttribute("width", "15");
      chevron.setAttribute("height", "15");
      chevron.setAttribute("viewBox", "0 0 24 24");
      chevron.setAttribute("fill", "none");
      chevron.setAttribute("stroke", "currentColor");
      chevron.setAttribute("stroke-width", "2.2");
      chevron.setAttribute("stroke-linecap", "round");
      chevron.setAttribute("stroke-linejoin", "round");
      chevron.innerHTML = '<path d="m6 9 6 6 6-6"/>';

      trigger.appendChild(labelSpan);
      trigger.appendChild(chevron);

      const menu = document.createElement("div");
      menu.className = "glass-select-menu";
      menu.setAttribute("role", "listbox");

      wrapper.appendChild(trigger);
      wrapper.appendChild(menu);
      selectEl.insertAdjacentElement("afterend", wrapper);

      if (selectEl.id) {
        document.querySelectorAll(`label[for="${selectEl.id}"]`).forEach((lbl) => {
          lbl.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            trigger.click();
          });
        });
      }

      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        if (selectEl.disabled) return;
        const willOpen = !wrapper.classList.contains("open");
        document.querySelectorAll(".glass-select.open").forEach((el) => {
          el.classList.remove("open");
          el.querySelector(".glass-select-trigger")?.setAttribute("aria-expanded", "false");
        });
        if (willOpen) {
          wrapper.classList.add("open");
          trigger.setAttribute("aria-expanded", "true");
        }
      });

      if (!window.__glassSelectGlobalBound) {
        window.__glassSelectGlobalBound = true;
        document.addEventListener("click", () => {
          document.querySelectorAll(".glass-select.open").forEach((el) => {
            el.classList.remove("open");
            el.querySelector(".glass-select-trigger")?.setAttribute("aria-expanded", "false");
          });
        });
        document.addEventListener("keydown", (e) => {
          if (e.key === "Escape") {
            document.querySelectorAll(".glass-select.open").forEach((el) => {
              el.classList.remove("open");
              el.querySelector(".glass-select-trigger")?.setAttribute("aria-expanded", "false");
            });
          }
        });
      }
    }

    const trigger = wrapper.querySelector(".glass-select-trigger");
    const labelSpan = wrapper.querySelector(".glass-select-label");
    const menu = wrapper.querySelector(".glass-select-menu");

    trigger.disabled = selectEl.disabled;
    wrapper.classList.toggle("disabled", selectEl.disabled);

    const selectedOpt = selectEl.options[selectEl.selectedIndex];
    labelSpan.textContent = selectedOpt ? selectedOpt.textContent : "";

    menu.innerHTML = "";
    Array.from(selectEl.options).forEach((opt) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = `glass-select-option ${opt.value === selectEl.value ? "selected" : ""}`;
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", opt.value === selectEl.value ? "true" : "false");

      const textSpan = document.createElement("span");
      textSpan.textContent = opt.textContent;
      item.appendChild(textSpan);

      if (opt.value === selectEl.value) {
        const check = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        check.setAttribute("width", "14");
        check.setAttribute("height", "14");
        check.setAttribute("viewBox", "0 0 24 24");
        check.setAttribute("fill", "none");
        check.setAttribute("stroke", "currentColor");
        check.setAttribute("stroke-width", "2.5");
        check.setAttribute("stroke-linecap", "round");
        check.setAttribute("stroke-linejoin", "round");
        check.innerHTML = '<path d="M20 6 9 17l-5-5"/>';
        item.appendChild(check);
      }

      item.addEventListener("click", (e) => {
        e.stopPropagation();
        if (selectEl.value !== opt.value) {
          selectEl.value = opt.value;
          selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
        wrapper.classList.remove("open");
        trigger.setAttribute("aria-expanded", "false");
        enhanceSelect(selectEl);
      });

      menu.appendChild(item);
    });
  }

  function createAbortError() {
    const err = new Error("Request cancelled.");
    err.name = "AbortError";
    return err;
  }

  function sleepAbortable(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(createAbortError());
        return;
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        reject(createAbortError());
      };
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  async function fetchJsonWithRetry(url, options, signal, skipRetryOnBusy = false) {
    const delays = skipRetryOnBusy ? [] : [800, 1600];
    let lastErr;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      if (signal?.aborted) throw createAbortError();
      try {
        const res = await fetch(url, { ...options, signal });
        const raw = await res.text();
        let parsed = {};
        try {
          parsed = raw ? JSON.parse(raw) : {};
        } catch { }
        if (!res.ok) {
          const detail = parsed?.error?.message || parsed?.error || parsed?.message || raw || `HTTP ${res.status}`;
          lastErr = new Error(`API error (${res.status}): ${detail}`);
          lastErr.statusCode = res.status;
          if ([429, 502, 503, 504].includes(res.status) && attempt < delays.length) {
            await sleepAbortable(delays[attempt], signal);
            continue;
          }
          throw lastErr;
        }
        return parsed;
      } catch (err) {
        if (err.name === "AbortError" || signal?.aborted) throw createAbortError();
        lastErr = err;
        if (err.message?.startsWith("API error (")) throw err;
        if (attempt < delays.length) {
          await sleepAbortable(delays[attempt], signal);
          continue;
        }
        throw new Error(`Network/CORS error: ${err.message}`);
      }
    }
    throw lastErr;
  }

  const OCR_MAX_OUTPUT_TOKENS = 2048;
  const SOLVER_MAX_OUTPUT_TOKENS = 4096;

  async function fetchSseWithRetry(url, options, signal, parseLine, skipRetryOnBusy = false) {
    const delays = skipRetryOnBusy ? [] : [800, 1600];
    let lastErr;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      if (signal?.aborted) throw createAbortError();
      try {
        const res = await fetch(url, { ...options, signal });
        if (!res.ok) {
          const raw = await res.text();
          let parsed = {};
          try {
            parsed = raw ? JSON.parse(raw) : {};
          } catch { }
          const detail = parsed?.error?.message || parsed?.error || parsed?.message || raw || `HTTP ${res.status}`;
          lastErr = new Error(`API error (${res.status}): ${detail}`);
          lastErr.statusCode = res.status;
          if ([429, 502, 503, 504].includes(res.status) && attempt < delays.length) {
            await sleepAbortable(delays[attempt], signal);
            continue;
          }
          throw lastErr;
        }

        if (!res.body) {
          throw new Error("Streaming is not supported in this browser.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let fullText = "";
        let truncated = false;

        while (true) {
          if (signal?.aborted) {
            try { await reader.cancel(); } catch { }
            throw createAbortError();
          }
          const { done, value } = await reader.read();
          if (done) {
            if (buffer.trim().startsWith("data:")) {
              const tail = buffer.trim().slice(5).trim();
              if (tail && tail !== "[DONE]") {
                const ev = parseLine(tail);
                if (ev?.delta) {
                  fullText += ev.delta;
                  if (ev.onChunk) ev.onChunk(fullText);
                }
                if (ev?.truncated) truncated = true;
              }
            }
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const data = trimmed.slice(5).trim();
            if (!data || data === "[DONE]") continue;
            const ev = parseLine(data);
            if (ev?.delta) {
              fullText += ev.delta;
              if (ev.onChunk) ev.onChunk(fullText);
            }
            if (ev?.truncated) truncated = true;
          }
        }
        return { text: fullText.trim(), truncated };
      } catch (err) {
        if (err.name === "AbortError" || signal?.aborted) throw createAbortError();
        lastErr = err;
        if (err.message?.startsWith("API error (")) throw err;
        if (attempt < delays.length) {
          await sleepAbortable(delays[attempt], signal);
          continue;
        }
        throw new Error(`Network/CORS error: ${err.message}`);
      }
    }
    throw lastErr;
  }

  async function runOcr(profile, imageBase64, mimeType = "image/png", signal) {
    if (!profile || !profile.apiKey) throw new Error("No OCR API key configured.");
    const { provider, apiKey, model, baseUrl } = profile;

    const prompt =
      "You are an academic OCR engine. Extract ALL text, numbers, multiple-choice options, " +
      "and Math/Physics/Chemistry formulas from the image.\n" +
      "Rules:\n" +
      "- Format all mathematical, physical, and chemical formulas/equations/symbols in standard LaTeX ($...$ inline, $$...$$ block).\n" +
      "- Preserve question structure and line breaks clearly.\n" +
      "- Return ONLY the extracted problem text. Do NOT solve it.";

    if (provider === "gemini") {
      const models = getGeminiModelsChain(model || "gemini-4-hydrogen");
      let lastErr;
      for (let i = 0; i < models.length; i++) {
        const chosen = models[i];
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosen)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        try {
          const res = await fetchJsonWithRetry(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: OCR_MAX_OUTPUT_TOKENS },
            }),
          }, signal, i < models.length - 1);
          const candidate = res?.candidates?.[0] || {};
          const parts = candidate?.content?.parts || [];
          const truncated = candidate?.finishReason === "MAX_TOKENS";
          return { text: parts.map((p) => p.text || "").join("\n").trim(), provider, model: chosen, truncated };
        } catch (err) {
          if (err.name === "AbortError" || signal?.aborted) throw createAbortError();
          lastErr = err;
          if ([404, 429, 503].includes(err.statusCode) && i < models.length - 1) continue;
          throw err;
        }
      }
      throw lastErr;
    }

    if (["openai", "grok", "groq", "mistral", "together", "fireworks", "openrouter", "ollama", "custom_openai"].includes(provider)) {
      let endpoint = "https://api.openai.com/v1/chat/completions";
      if (provider === "grok") endpoint = "https://api.x.ai/v1/chat/completions";
      else if (provider === "groq") endpoint = "https://api.groq.com/openai/v1/chat/completions";
      else if (provider === "mistral") endpoint = "https://api.mistral.ai/v1/chat/completions";
      else if (provider === "together") endpoint = "https://api.together.xyz/v1/chat/completions";
      else if (provider === "fireworks") endpoint = "https://api.fireworks.ai/inference/v1/chat/completions";
      else if (provider === "openrouter") endpoint = "https://openrouter.ai/api/v1/chat/completions";
      else if (provider === "ollama") endpoint = "http://localhost:11434/v1/chat/completions";
      else if (provider === "custom_openai") {
        const root = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
        endpoint = root.endsWith("/chat/completions") ? root : `${root}/chat/completions`;
      }
      const res = await fetchJsonWithRetry(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: OCR_MAX_OUTPUT_TOKENS,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
              ],
            },
          ],
        }),
      }, signal);
      const choice = res?.choices?.[0] || {};
      const truncated = choice?.finish_reason === "length";
      return { text: (choice?.message?.content || "").trim(), provider, model, truncated };
    }

    if (provider === "ocrspace") {
      const lang = model === "vie" ? "vie" : "eng";
      const form = new URLSearchParams({
        base64Image: `data:${mimeType};base64,${imageBase64}`,
        language: lang,
        isOverlayRequired: "false",
        OCREngine: "2",
      });
      const res = await fetchJsonWithRetry("https://api.ocr.space/parse/image", {
        method: "POST",
        headers: { apikey: apiKey, "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }, signal);
      if (res.IsErroredOnProcessing) throw new Error(String(res.ErrorMessage || "OCR.space error"));
      const text = (res.ParsedResults || []).map((r) => r.ParsedText || "").join("\n").trim();
      return { text, provider, model: `OCREngine2-${lang}` };
    }

    throw new Error(`Unsupported OCR provider: ${provider}`);
  }

  async function callSolverLlm(profile, systemPrompt, userPrompt, temperature = 0.1, signal, onChunk = null) {
    if (!profile || !profile.apiKey) throw new Error("No Solver API key configured.");
    const { provider, apiKey, model, baseUrl } = profile;

    if (provider === "gemini") {
      const models = getGeminiModelsChain(model || "gemini-4-hydrogen");
      let lastErr;
      for (let i = 0; i < models.length; i++) {
        const chosen = models[i];
        const body = JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: { temperature, maxOutputTokens: SOLVER_MAX_OUTPUT_TOKENS },
        });
        try {
          if (onChunk) {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosen)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
            const streamRes = await fetchSseWithRetry(
              url,
              { method: "POST", headers: { "Content-Type": "application/json" }, body },
              signal,
              (raw) => {
                try {
                  const j = JSON.parse(raw);
                  const cand = j?.candidates?.[0] || {};
                  const parts = cand?.content?.parts || [];
                  const delta = parts.map((p) => p.text || "").join("");
                  return { delta, truncated: cand?.finishReason === "MAX_TOKENS", onChunk };
                } catch {
                  return null;
                }
              },
              i < models.length - 1
            );
            return { text: streamRes.text, provider, model: chosen, truncated: streamRes.truncated };
          }
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosen)}:generateContent?key=${encodeURIComponent(apiKey)}`;
          const res = await fetchJsonWithRetry(url, { method: "POST", headers: { "Content-Type": "application/json" }, body }, signal, i < models.length - 1);
          const candidate = res?.candidates?.[0] || {};
          const parts = candidate?.content?.parts || [];
          const truncated = candidate?.finishReason === "MAX_TOKENS";
          return { text: parts.map((p) => p.text || "").join("\n").trim(), provider, model: chosen, truncated };
        } catch (err) {
          if (err.name === "AbortError" || signal?.aborted) throw createAbortError();
          lastErr = err;
          if ([404, 429, 503].includes(err.statusCode) && i < models.length - 1) continue;
          throw err;
        }
      }
      throw lastErr;
    }

    if (provider === "anthropic") {
      const headers = {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      };
      const payload = {
        model,
        max_tokens: SOLVER_MAX_OUTPUT_TOKENS,
        temperature,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      };
      if (onChunk) {
        payload.stream = true;
        const streamRes = await fetchSseWithRetry(
          "https://api.anthropic.com/v1/messages",
          { method: "POST", headers, body: JSON.stringify(payload) },
          signal,
          (raw) => {
            try {
              const j = JSON.parse(raw);
              if (j.type === "content_block_delta" && j.delta?.text) {
                return { delta: j.delta.text, onChunk };
              }
              if (j.type === "message_delta" && j.delta?.stop_reason === "max_tokens") {
                return { truncated: true };
              }
              return null;
            } catch {
              return null;
            }
          }
        );
        return { text: streamRes.text, provider, model, truncated: streamRes.truncated };
      }
      const res = await fetchJsonWithRetry(
        "https://api.anthropic.com/v1/messages",
        { method: "POST", headers, body: JSON.stringify(payload) },
        signal
      );
      const text = (res.content || []).filter((c) => c.type === "text").map((c) => c.text || "").join("\n").trim();
      return { text, provider, model, truncated: res.stop_reason === "max_tokens" };
    }

    if (["openai", "deepseek", "grok", "groq", "mistral", "cerebras", "huggingface", "sambanova", "nvidia", "together", "fireworks", "openrouter", "ollama", "custom_openai"].includes(provider)) {
      let endpoint = "https://api.openai.com/v1/chat/completions";
      if (provider === "deepseek") endpoint = "https://api.deepseek.com/v1/chat/completions";
      else if (provider === "grok") endpoint = "https://api.x.ai/v1/chat/completions";
      else if (provider === "groq") endpoint = "https://api.groq.com/openai/v1/chat/completions";
      else if (provider === "mistral") endpoint = "https://api.mistral.ai/v1/chat/completions";
      else if (provider === "cerebras") endpoint = "https://api.cerebras.ai/v1/chat/completions";
      else if (provider === "huggingface") endpoint = "https://router.huggingface.co/v1/chat/completions";
      else if (provider === "sambanova") endpoint = "https://api.sambanova.ai/v1/chat/completions";
      else if (provider === "nvidia") endpoint = "https://integrate.api.nvidia.com/v1/chat/completions";
      else if (provider === "together") endpoint = "https://api.together.xyz/v1/chat/completions";
      else if (provider === "fireworks") endpoint = "https://api.fireworks.ai/inference/v1/chat/completions";
      else if (provider === "openrouter") endpoint = "https://openrouter.ai/api/v1/chat/completions";
      else if (provider === "ollama") endpoint = "http://localhost:11434/v1/chat/completions";
      else if (provider === "custom_openai") {
        const root = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
        endpoint = root.endsWith("/chat/completions") ? root : `${root}/chat/completions`;
      }
      const payload = {
        model,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
      };
      if (!String(model).startsWith("o1") && !String(model).startsWith("o3")) {
        payload.temperature = temperature;
        payload.max_tokens = SOLVER_MAX_OUTPUT_TOKENS;
      } else {
        payload.max_completion_tokens = SOLVER_MAX_OUTPUT_TOKENS;
      }
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` };
      if (onChunk) {
        payload.stream = true;
        const streamRes = await fetchSseWithRetry(
          endpoint,
          { method: "POST", headers, body: JSON.stringify(payload) },
          signal,
          (raw) => {
            try {
              const j = JSON.parse(raw);
              const ch = j?.choices?.[0] || {};
              const delta = ch?.delta?.content || "";
              return { delta, truncated: ch?.finish_reason === "length", onChunk };
            } catch {
              return null;
            }
          }
        );
        return { text: streamRes.text, provider, model, truncated: streamRes.truncated };
      }
      const res = await fetchJsonWithRetry(endpoint, { method: "POST", headers, body: JSON.stringify(payload) }, signal);
      const choice = res?.choices?.[0] || {};
      return { text: (choice?.message?.content || "").trim(), provider, model, truncated: choice?.finish_reason === "length" };
    }

    throw new Error(`Unsupported Solver provider: ${provider}`);
  }

  const MAX_INPUT_TOKENS = 1000;

  function enforceTokenLimit(text) {
    const count = text ? Math.ceil(text.length / 3.8) : 0;
    if (count > MAX_INPUT_TOKENS) {
      throw new Error(`Input text exceeds the maximum allowed limit (~${count} / ${MAX_INPUT_TOKENS} tokens). Please shorten the question.`);
    }
  }

  async function extractKeywords(profile, text, signal) {
    enforceTokenLimit(text.trim());
    const systemPrompt =
      "Trích xuất các từ khóa cốt lõi, dữ kiện đã cho và câu hỏi chính từ đề bài dài sau.\n" +
      "Giữ nguyên các con số và công thức Toán/Lý/Hóa ở dạng LaTeX ($...$). Trình bày ngắn gọn bằng tiếng Việt.";
    const res = await callSolverLlm(profile, systemPrompt, `Đề bài:\n${text.trim()}`, 0.1, signal);
    return { keywords: res.text };
  }

  async function solveProblem(profile, text, keywords = "", signal, onChunk = null) {
    enforceTokenLimit(text.trim());
    const systemPrompt =
      "Bạn là gia sư AI giải bài tập có độ chính xác cao và trình bày súc tích.\n" +
      "Quy tắc:\n" +
      "- Kiểm tra kỹ phép tính, công thức, đơn vị và điều kiện bài toán trước khi kết luận.\n" +
      "- Trả lời hoàn toàn bằng tiếng Việt, đủ ý và dễ hiểu, không dài dòng.\n" +
      "- Nếu đề có nhiều câu/ý (a, b, c...), trình bày gọn từng ý để tránh bị cắt ngang.\n" +
      "- Nếu đề chỉ có 1 câu dài, giải trọn vẹn và rõ ràng từng bước.\n" +
      "- KHÔNG ghi tên môn học hay dòng nhận diện môn học trong phần trả lời; đi thẳng vào lời giải.\n" +
      "- Chỉ dùng LaTeX ($...$ inline, $$...$$ block) cho công thức Toán/Lý/Hóa thực sự, viết đúng cú pháp KaTeX.\n" +
      "- Kết thúc bằng dòng in đậm **Đáp án:** (kèm chữ cái A/B/C/D nếu là trắc nghiệm).";
    const userPrompt =
      keywords && keywords.trim()
        ? `Từ khóa & tóm tắt dữ kiện:\n${keywords.trim()}\n\nĐề bài:\n${text.trim()}`
        : `Hãy giải bài tập sau:\n\n${text.trim()}`;
    const res = await callSolverLlm(profile, systemPrompt, userPrompt, 0.1, signal, onChunk);
    return { solution: res.text, truncated: Boolean(res.truncated) };
  }

  window.ImageSearchAPI = {
    OCR_PROVIDERS,
    SOLVER_PROVIDERS,
    loadStore,
    saveStore,
    addCustomModel,
    getModelsFor,
    enhanceSelect,
    initTheme,
    runOcr,
    extractKeywords,
    solveProblem,
  };
})();
