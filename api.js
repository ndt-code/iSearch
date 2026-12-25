(() => {
  "use strict";

  const STORAGE_KEY = "imagesearch_pages_profiles_v1";
  const CUSTOM_MODELS_KEY = "imagesearch_pages_custom_models_v1";
  const AUTO_SWITCH_KEY = "isearch_auto_switch_v1";
  const LIVE_MODELS_KEY = "isearch_live_models_v1";
  const LIVE_MODELS_MAX_AGE = 24 * 60 * 60 * 1000;
  const THEME_KEY = "imagesearch_solver_theme";

  const OCR_PROVIDERS = [
    // Top AI providers
    {
      id: "gemini",
      name: "Google Gemini",
      models: [
        "gemini-helium",
        "gemini-4-hydrogen",
        "gemini-4-neon",
        "gemini-4-carbon",
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
      ],
      requiresBaseUrl: false,
      placeholder: "AIzaSy...",
      keyUrl: "https://aistudio.google.com/apikey",
      keyLabel: "aistudio.google.com",
    },
    {
      id: "openai",
      name: "OpenAI (ChatGPT Vision)",
      models: [
        "gpt-6.2-sol",
        "gpt-6.3-astra",
        "gpt-6.1-terra",
        "gpt-6-luna",
      ],
      requiresBaseUrl: false,
      placeholder: "sk-...",
      keyUrl: "https://platform.openai.com/api-keys",
      keyLabel: "platform.openai.com",
    },
    {
      id: "grok",
      name: "Grok (xAI Vision)",
      models: [
        "grok-4.7",
        "grok-4.6",
        "grok-4.3",
      ],
      requiresBaseUrl: false,
      defaultBaseUrl: "https://api.x.ai/v1",
      placeholder: "xai-...",
      keyUrl: "https://console.x.ai/",
      keyLabel: "console.x.ai",
    },
    {
      id: "anthropic",
      name: "Anthropic Claude",
      models: [
        "claude-opus-5-6",
        "claude-sonnet-5-6",
        "claude-haiku-5-5",
        "claude-fable-5-2",
      ],
      requiresBaseUrl: false,
      placeholder: "sk-ant-...",
      keyUrl: "https://console.anthropic.com/settings/keys",
      keyLabel: "console.anthropic.com",
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      models: [
        "deepseek-flash",
      ],
      requiresBaseUrl: false,
      defaultBaseUrl: "https://api.deepseek.com/v1",
      placeholder: "sk-...",
      keyUrl: "https://platform.deepseek.com/api_keys",
      keyLabel: "platform.deepseek.com",
    },
    // Multi-model sources
    {
      id: "openrouter",
      name: "OpenRouter",
      models: [
        "openrouter/free",
        "nvidia/nemotron-3.5-super-vl:free",
        "google/gemma-4-31b-it:free",
        "google/gemini-helium",
        "qwen/qwen3.8-flash",
        "qwen/qwen4-max",
        "openai/gpt-6.1-terra",
        "anthropic/claude-sonnet-5.6",
      ],
      requiresBaseUrl: false,
      placeholder: "sk-or-v1-...",
      keyUrl: "https://openrouter.ai/settings/keys",
      keyLabel: "openrouter.ai",
    },
    {
      id: "cloudflare",
      name: "Cloudflare Workers AI",
      models: [
        "@cf/qwen/qwen3.8-27b",
        "@cf/google/gemma-4-26b-a4b-it",
        "@cf/deepseek-ai/deepseek-v4.1-flash-1214",
      ],
      requiresAccountId: true,
      requiresBaseUrl: false,
      placeholder: "Cloudflare API Token",
      keyUrl: "https://dash.cloudflare.com/",
      keyLabel: "dash.cloudflare.com (note: Cloudflare blocks direct browser calls, so this may fail)",
    },
    {
      id: "groq",
      name: "Groq",
      models: [
        "qwen/qwen3.8-27b",
      ],
      requiresBaseUrl: false,
      placeholder: "gsk_...",
      keyUrl: "https://console.groq.com/keys",
      keyLabel: "console.groq.com",
    },
    {
      id: "custom_openai",
      name: "Custom OpenAI-Compatible",
      models: [
        "gpt-6.1-terra",
      ],
      requiresBaseUrl: true,
      defaultBaseUrl: "https://api.openai.com/v1",
      placeholder: "API Key",
      keyUrl: "",
      keyLabel: "Use any OpenAI-compatible provider",
    },
  ];

  const SOLVER_PROVIDERS = [
    // Top AI providers
    {
      id: "gemini",
      name: "Google Gemini",
      models: [
        "gemini-helium",
        "gemini-4-hydrogen",
        "gemini-4-neon",
        "gemini-4-carbon",
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
      ],
      requiresBaseUrl: false,
      placeholder: "AIzaSy...",
      keyUrl: "https://aistudio.google.com/apikey",
      keyLabel: "aistudio.google.com",
    },
    {
      id: "openai",
      name: "OpenAI (ChatGPT)",
      models: [
        "gpt-6.2-sol",
        "gpt-6.3-astra",
        "gpt-6.1-terra",
        "gpt-6-luna",
      ],
      requiresBaseUrl: false,
      placeholder: "sk-...",
      keyUrl: "https://platform.openai.com/api-keys",
      keyLabel: "platform.openai.com",
    },
    {
      id: "anthropic",
      name: "Anthropic Claude",
      models: [
        "claude-opus-5-6",
        "claude-sonnet-5-6",
        "claude-haiku-5-5",
        "claude-fable-5-2",
      ],
      requiresBaseUrl: false,
      placeholder: "sk-ant-...",
      keyUrl: "https://console.anthropic.com/settings/keys",
      keyLabel: "console.anthropic.com",
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      models: [
        "deepseek-flash",
        "deepseek-v4-pro",
      ],
      requiresBaseUrl: false,
      defaultBaseUrl: "https://api.deepseek.com/v1",
      placeholder: "sk-...",
      keyUrl: "https://platform.deepseek.com/api_keys",
      keyLabel: "platform.deepseek.com",
    },
    {
      id: "grok",
      name: "Grok (xAI)",
      models: [
        "grok-4.7",
        "grok-4.6",
        "grok-4.3",
      ],
      requiresBaseUrl: false,
      defaultBaseUrl: "https://api.x.ai/v1",
      placeholder: "xai-...",
      keyUrl: "https://console.x.ai/",
      keyLabel: "console.x.ai",
    },
    // Multi-model sources
    {
      id: "openrouter",
      name: "OpenRouter",
      models: [
        "openrouter/free",
        "z-ai/glm-5.3:free",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "nvidia/nemotron-3.5-super-vl:free",
        "deepseek/deepseek-v4.1-flash-1214",
        "google/gemini-helium",
        "google/gemini-4-carbon",
        "openai/gpt-6.2-sol",
        "anthropic/claude-opus-5.6",
        "x-ai/grok-4.7",
      ],
      requiresBaseUrl: false,
      placeholder: "sk-or-v1-...",
      keyUrl: "https://openrouter.ai/settings/keys",
      keyLabel: "openrouter.ai",
    },
    {
      id: "cloudflare",
      name: "Cloudflare Workers AI",
      models: [
        "@cf/openai/gpt-oss-120b",
        "@cf/zai-org/glm-5.3",
        "@cf/deepseek-ai/deepseek-v4.1-flash-1214",
        "@cf/qwen/qwen3.8-27b",
      ],
      requiresAccountId: true,
      requiresBaseUrl: false,
      placeholder: "Cloudflare API Token",
      keyUrl: "https://dash.cloudflare.com/",
      keyLabel: "dash.cloudflare.com (note: Cloudflare blocks direct browser calls, so this may fail)",
    },
    {
      id: "groq",
      name: "Groq",
      models: [
        "openai/gpt-oss-120b",
        "openai/gpt-oss-20b",
        "qwen/qwen3.8-27b",
      ],
      requiresBaseUrl: false,
      placeholder: "gsk_...",
      keyUrl: "https://console.groq.com/keys",
      keyLabel: "console.groq.com",
    },
    {
      id: "custom_openai",
      name: "Custom OpenAI-Compatible",
      models: [
        "gpt-6.1-terra",
      ],
      requiresBaseUrl: true,
      defaultBaseUrl: "https://api.openai.com/v1",
      placeholder: "API Key",
      keyUrl: "",
      keyLabel: "Use any OpenAI-compatible provider",
    },
  ];

  // Saved profiles that point at a model its provider no longer serves are moved to the
  // closest current one, otherwise every request would fail with 404 (checked 2026-12-25).
  const RETIRED_MODELS = {
    "gemini:gemini-4-argon": "gemini-4-carbon",
    "gemini:gemini-3.1-pro": "gemini-4-carbon",
    "anthropic:claude-3-5-sonnet-latest": "claude-sonnet-5-6",
    "anthropic:claude-3-5-haiku-latest": "claude-haiku-5-5",
    "deepseek:deepseek-chat": "deepseek-flash",
    "deepseek:deepseek-reasoner": "deepseek-flash",
    "grok:grok-2-vision-1212": "grok-4.3",
    "grok:grok-3": "grok-4.3",
    "grok:grok-3-mini": "grok-4.3",
    "groq:meta-llama/llama-4-scout-17b-16e-instruct": "qwen/qwen3.8-27b",
    "groq:qwen/qwen3-32b": "qwen/qwen3.8-27b",
    "openrouter:meta-llama/llama-3.3-70b-instruct:free": "openrouter/free",
    "openrouter:google/gemini-2.5-flash": "google/gemini-3.5-flash-lite",
    "openrouter:anthropic/claude-3.5-sonnet": "anthropic/claude-sonnet-5.6",
    "cloudflare:@cf/deepseek-ai/deepseek-r1-distill-qwen-32b": "@cf/deepseek-ai/deepseek-v4.1-flash-1214",
  };

  function upgradeProfiles(list) {
    if (!Array.isArray(list)) return [];
    return list.map((p) => {
      const next = RETIRED_MODELS[`${p.provider}:${p.model}`];
      return next ? { ...p, model: next } : p;
    });
  }

  function getAutoSwitch() {
    return localStorage.getItem(AUTO_SWITCH_KEY) !== "0"; // on unless switched off
  }

  function setAutoSwitch(on) {
    localStorage.setItem(AUTO_SWITCH_KEY, on ? "1" : "0");
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ocr: upgradeProfiles(parsed.ocr),
          solver: upgradeProfiles(parsed.solver),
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

  // ---- Live model lists. Providers allow this call straight from the browser, no backend needed.
  const NOT_CHAT_RE =
    /embed|tts|whisper|transcri|speech|audio|realtime|image|imagen|dall-e|sora|veo|lyria|banana|omni|moderation|guard|robotics|computer-use|deep-research|search|codex|cyber|aqa|\blive\b|orpheus|\d{4}-\d{2}-\d{2}$/i;
  const TEXT_ONLY_RE = /gpt-oss|deepseek-v4-pro|glm-5\.3(?!-flash)|nemotron-3-ultra|llama-3\.[13]/i;

  function loadLiveCache() {
    try {
      return JSON.parse(localStorage.getItem(LIVE_MODELS_KEY)) || {};
    } catch {
      return {};
    }
  }

  // { time, models: [[id, image]] } where image is 1 (reads images), 0 (text only) or null (unknown)
  function getLiveModels(providerId) {
    const entry = loadLiveCache()[providerId];
    return entry && Array.isArray(entry.models) && entry.models.length ? entry : null;
  }

  function supportsLiveModels(providerId) {
    return ["gemini", "openai", "anthropic", "deepseek", "grok", "openrouter", "groq"].includes(providerId);
  }

  function isLiveListStale(providerId) {
    const entry = getLiveModels(providerId);
    if (providerId === "openrouter" && entry && entry.models[0].length < 3) return true; // saved before prices were kept
    return !entry || Date.now() - entry.time > LIVE_MODELS_MAX_AGE;
  }

  async function refreshLiveModels(providerId, apiKey) {
    const bearer = { Authorization: `Bearer ${apiKey}` };
    const source = {
      gemini: ["https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", { "x-goog-api-key": apiKey }],
      openai: ["https://api.openai.com/v1/models", bearer],
      anthropic: [
        "https://api.anthropic.com/v1/models?limit=1000",
        {
          "x-api-key": apiKey,
          "anthropic-version": "2026-10-21",
          "anthropic-dangerous-direct-browser-access": "true",
        },
      ],
      deepseek: ["https://api.deepseek.com/v1/models", bearer],
      grok: ["https://api.x.ai/v1/models", bearer],
      groq: ["https://api.groq.com/openai/v1/models", bearer],
      openrouter: ["https://openrouter.ai/api/v1/models", {}],
    }[providerId];
    if (!source) throw new Error("This provider has no public model list.");
    if (providerId !== "openrouter" && !apiKey) throw new Error("Enter or save an API key first.");

    const json = await fetchJsonWithRetry(source[0], { headers: source[1] });
    let rows = json.data || json.models || [];
    if (providerId === "gemini") {
      rows = rows
        .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
        .map((m) => ({ id: String(m.name).replace(/^models\//, "") }));
    } else if (providerId === "openrouter") {
      rows = rows.filter(
        (m) => (m.architecture?.output_modalities || []).join() === "text" && !/^~|:(batch|tee)$/.test(m.id)
      );
    }
    if (providerId !== "openrouter") rows = rows.filter((m) => !NOT_CHAT_RE.test(m.id));
    rows.sort((a, b) => (Date.parse(b.created_at) || b.created || 0) - (Date.parse(a.created_at) || a.created || 0));
    const models = rows.map((m) => {
      const known = m.architecture?.input_modalities
        ? m.architecture.input_modalities.includes("image")
        : m.capabilities?.image_input?.supported;
      const row = [m.id, typeof known === "boolean" ? Number(known) : null];
      // USD per million tokens, input + output: only used to compare models
      if (m.pricing) row.push(Math.max(0, (Number(m.pricing.prompt) + Number(m.pricing.completion)) * 1e6) || 0);
      return row;
    });
    if (!models.length) throw new Error("The provider returned an empty list.");
    const cache = loadLiveCache();
    cache[providerId] = { time: Date.now(), models };
    try {
      localStorage.setItem(LIVE_MODELS_KEY, JSON.stringify(cache));
    } catch { }
    return cache[providerId];
  }

  // true / false, or undefined when nobody told us
  function readsImages(providerId, model) {
    const row = getLiveModels(providerId)?.models.find(([id]) => id === model);
    if (row && row[1] !== null) return Boolean(row[1]);
    // Groq does not say it in its list; its docs name these two (checked 2026-12-25)
    if (providerId === "groq") return /qwen3\.8-27b|muse-spark/.test(model);
    return TEXT_ONLY_RE.test(model) ? false : undefined;
  }

  // false only when a live list exists and the model is missing from it
  function isModelListed(providerId, model) {
    const live = getLiveModels(providerId);
    if (!live) return true;
    // Some lists only contain the dated name of an alias (name-20260101)
    return live.models.some(([id]) => id === model || id.startsWith(`${model}-20`));
  }

  function getModelsFor(role, providerId) {
    const registry = role === "ocr" ? OCR_PROVIDERS : SOLVER_PROVIDERS;
    const builtIn = registry.find((p) => p.id === providerId)?.models || [];
    const custom = loadCustomModels()[`${role}:${providerId}`] || [];
    const live = (getLiveModels(providerId)?.models || [])
      .map(([id]) => id)
      .filter((id) => role !== "ocr" || readsImages(providerId, id) !== false);
    // Recommended models first, without the ones the provider has since removed
    return [...new Set([...builtIn.filter((m) => isModelListed(providerId, m)), ...custom, ...live])];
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

  // ---- What to try when the chosen model fails:
  // same company, then other companies of the same provider, then the other saved keys.

  // Strongest first. A fallback only goes down the list, so it never costs more than the choice.
  const PAID_LADDERS = {
    openai: ["gpt-6.3-astra", "gpt-6.2-sol", "gpt-6.1-terra", "gpt-6-luna"],
    anthropic: ["claude-fable-5-2", "claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"],
    grok: ["grok-4.7", "grok-4.6", "grok-4.3"],
  };
  const OPENROUTER_FALLBACKS = {
    paid: ["google/gemini-3.8-flash", "openai/gpt-6.1-terra", "openai/gpt-6-luna", "qwen/qwen3.8-flash"],
    freeOcr: ["google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free", "nvidia/nemotron-3.5-super-vl:free"],
    freeSolver: ["z-ai/glm-5.3:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "nvidia/nemotron-3.5-super-vl:free"],
  };
  const ROUTER_FREE = "openrouter/free";
  const isFreeModel = (model) => model === ROUTER_FREE || model.endsWith(":free");

  function openRouterChain(role, profile) {
    const primary = profile.model;
    const free = isFreeModel(primary);
    const rows = getLiveModels("openrouter")?.models || [];
    const priceOf = (id) => rows.find((r) => r[0] === id)?.[2];
    const limit = priceOf(primary);
    const company = (id) => id.replace(/^~/, "").split("/")[0];
    const allowed = (id) => {
      if (id === primary || isFreeModel(id) !== free || !isModelListed("openrouter", id)) return false;
      if (role === "ocr" && readsImages("openrouter", id) === false) return false;
      return free || limit === undefined || (priceOf(id) ?? Infinity) <= limit;
    };
    const saved = loadStore()[role].filter((p) => p.provider === "openrouter" && p.apiKey === profile.apiKey).map((p) => p.model);
    const curated = free ? OPENROUTER_FALLBACKS[role === "ocr" ? "freeOcr" : "freeSolver"] : OPENROUTER_FALLBACKS.paid;
    // "pro" versions list the same price but use far more tokens
    const live = limit === undefined ? [] : rows.map((r) => r[0]).filter((id) => !/^~|^openrouter\/|-pro\b/.test(id) && !NOT_CHAT_RE.test(id));
    const same = [...new Set([...saved, ...curated, ...live])].filter((id) => company(id) === company(primary) && allowed(id)).slice(0, 2);
    const seen = new Set([company(primary)]);
    const others = [];
    for (const id of [...saved, ...curated].filter(allowed)) {
      if (seen.has(company(id)) || others.length === 2) continue;
      seen.add(company(id));
      others.push(id);
    }
    return [primary, ...same, ...others, ...(primary === ROUTER_FREE ? [] : [ROUTER_FREE])];
  }

  function getModelChain(role, profile) {
    const { provider, model } = profile;
    if (provider === "openrouter") return openRouterChain(role, profile);
    let next = [];
    if (provider === "gemini") next = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
    else if (provider === "groq") next = role === "ocr" ? ["qwen/qwen3.8-27b"] : ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"];
    else if (PAID_LADDERS[provider]) next = PAID_LADDERS[provider].slice(PAID_LADDERS[provider].indexOf(model) + 1).slice(-2);
    return [model, ...next.filter((m) => m !== model && isModelListed(provider, m))];
  }

  // One entry per other key: callModel already walks through the models behind each key
  function getFallbackProfiles(role, primary) {
    if (!getAutoSwitch()) return [];
    const store = loadStore();
    const keyOf = (p) => `${p.provider}|${p.apiKey}`;
    const seen = new Set([keyOf(primary)]);
    const out = [];
    const add = (p) => {
      if (!p.apiKey || seen.has(keyOf(p))) return;
      seen.add(keyOf(p));
      out.push(p);
    };
    store[role].forEach(add);
    // Keys that were only saved for the other job can do this one with a suitable model
    const registry = role === "ocr" ? OCR_PROVIDERS : SOLVER_PROVIDERS;
    store[role === "ocr" ? "solver" : "ocr"].forEach((p) => {
      const known = registry.find((x) => x.id === p.provider);
      if (!known || ["cloudflare", "custom_openai"].includes(p.provider)) return;
      const fits = role === "solver" || readsImages(p.provider, p.model) === true;
      add(fits ? p : { ...p, model: known.models[0] });
    });
    return out;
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
          wrapper.querySelector(".glass-select-search")?.focus({ preventScroll: true });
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
    if (selectEl.options.length > 12) {
      const search = document.createElement("input");
      search.type = "search";
      search.className = "glass-input glass-select-search";
      search.placeholder = "Search...";
      search.setAttribute("aria-label", "Search options");
      search.addEventListener("click", (e) => e.stopPropagation());
      search.addEventListener("keydown", (e) => {
        if (e.key === "Enter") e.preventDefault();
      });
      search.addEventListener("input", () => {
        const words = search.value.toLowerCase().split(/\s+/);
        menu.querySelectorAll(".glass-select-option").forEach((el) => {
          const name = el.textContent.toLowerCase();
          el.classList.toggle("hidden", !words.every((w) => name.includes(w)));
        });
      });
      menu.appendChild(search);
    }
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

  function createApiError(url, status, parsed, raw) {
    let detail = parsed?.error?.message || parsed?.error || parsed?.message || raw || `HTTP ${status}`;
    if (typeof detail !== "string") detail = JSON.stringify(detail);
    const meta = parsed?.error?.metadata || {};
    const isOpenRouter = url.startsWith("https://openrouter.ai/");
    if (isOpenRouter) {
      // OpenRouter often answers "Provider returned error" and keeps the real reason in metadata
      if (typeof meta.raw === "string" && !detail.includes(meta.raw)) detail += ` ${meta.raw.slice(0, 300)}`;
      if (status === 403) {
        if (Array.isArray(meta.reasons)) detail += ` The content was flagged (${meta.reasons.join(", ")}).`;
        else if (meta.limit_source) detail += " Raise the limit of this key at openrouter.ai/settings/keys.";
        else detail += " Check this key's limit at openrouter.ai/settings/keys and your guardrails at openrouter.ai/settings/privacy, or try another model.";
      }
    }
    const err = new Error(`API error (${status}): ${detail}`);
    err.statusCode = status;
    // Problems with the key or the model itself: sending another image would fail the same way
    err.noCredit = status === 402 || (status === 403 && Boolean(meta.limit_source));
    err.badKey = status === 401 || /api key (not valid|expired)|invalid api key/i.test(detail);
    err.permanent = [401, 402, 404].includes(status) || (status === 403 && !Array.isArray(meta.reasons));
    return err;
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
          lastErr = createApiError(url, res.status, parsed, raw);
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

  // Reasoning models spend "thinking" tokens from this same budget, so small limits
  // cut answers off or return nothing at all.
  const OCR_MAX_OUTPUT_TOKENS = 8192;
  const SOLVER_MAX_OUTPUT_TOKENS = 32000;

  function outputLimit(provider, wanted, model = "") {
    // OpenRouter refuses paid requests whose maximum cost is above the remaining credit
    if (provider === "openrouter" && !/:free$|^openrouter\/free$/.test(model)) return Math.min(wanted, 20000);
    // Groq counts the requested maximum against its per-minute quota; the size of
    // Cloudflare and custom models is unknown.
    return ["groq", "cloudflare", "custom_openai"].includes(provider) ? Math.min(wanted, 4096) : wanted;
  }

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
          lastErr = createApiError(url, res.status, parsed, raw);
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

  function chatEndpoint({ provider, baseUrl, accountId }) {
    const fixed = {
      openai: "https://api.openai.com/v1/chat/completions",
      deepseek: "https://api.deepseek.com/v1/chat/completions",
      grok: "https://api.x.ai/v1/chat/completions",
      openrouter: "https://openrouter.ai/api/v1/chat/completions",
      groq: "https://api.groq.com/openai/v1/chat/completions",
    };
    if (fixed[provider]) return fixed[provider];
    if (provider === "cloudflare") {
      if (!accountId || !accountId.trim()) {
        throw new Error("Cloudflare Account ID is required. Please update it in API Keys.");
      }
      return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId.trim())}/ai/v1/chat/completions`;
    }
    if (provider === "custom_openai") {
      const root = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
      return root.endsWith("/chat/completions") ? root : `${root}/chat/completions`;
    }
    throw new Error(`Unsupported provider: ${provider}`);
  }

  // Each builder returns { url, headers, body, read }. read() turns one response object
  // (whole reply or one stream event) into { text, truncated, refused, error, model }.
  // Sampling parameters are left out: current Gemini, GPT and Claude models ignore or reject them.
  function geminiRequest(profile, model, req, stream) {
    const parts = [{ text: req.user }];
    if (req.image) parts.push({ inline_data: { mime_type: req.image.mimeType, data: req.image.base64 } });
    const body = {
      contents: [{ role: "user", parts }],
      generationConfig: { maxOutputTokens: outputLimit("gemini", req.maxTokens) },
    };
    if (/^gemini-(helium|[3-9])/.test(model)) {
      body.generationConfig.thinkingConfig = { thinkingLevel: req.effort };
      if (stream) body.generationConfig.thinkingConfig.includeThoughts = true;
    }
    if (req.system) body.system_instruction = { parts: [{ text: req.system }] };
    const method = stream ? "streamGenerateContent?alt=sse&" : "generateContent?";
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${method}key=${encodeURIComponent(profile.apiKey)}`,
      headers: {},
      body,
      read: (j) => {
        const cand = j?.candidates?.[0] || {};
        return {
          text: (cand.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join(""),
          thought: (cand.content?.parts || []).filter((p) => p.thought).map((p) => p.text || "").join(""),
          truncated: cand.finishReason === "MAX_TOKENS",
          error: j?.error?.message,
          outputTokens: (j?.usageMetadata?.candidatesTokenCount || 0) + (j?.usageMetadata?.thoughtsTokenCount || 0),
        };
      },
    };
  }

  function anthropicRequest(profile, model, req, stream) {
    const content = [];
    if (req.image) {
      content.push({
        type: "image",
        source: { type: "base64", media_type: req.image.mimeType, data: req.image.base64 },
      });
    }
    content.push({ type: "text", text: req.user });
    const body = {
      model,
      max_tokens: outputLimit("anthropic", req.maxTokens),
      messages: [{ role: "user", content }],
    };
    if (req.system) body.system = req.system;
    if (/^claude-[a-z]+-5/.test(model)) {
      body.output_config = { effort: req.effort };
      if (stream) body.thinking = { type: "adaptive", display: "summarized" };
    }
    if (stream) body.stream = true;
    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: {
        "x-api-key": profile.apiKey,
        "anthropic-version": "2026-10-21",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body,
      read: (j) => {
        const stop = j?.stop_reason || j?.delta?.stop_reason;
        const text = Array.isArray(j?.content)
          ? j.content.filter((c) => c.type === "text").map((c) => c.text || "").join("")
          : (j?.type === "content_block_delta" && j.delta?.text) || "";
        const thought = (j?.type === "content_block_delta" && j.delta?.thinking) || "";
        return { text, thought, truncated: stop === "max_tokens", refused: stop === "refusal", error: j?.error?.message, outputTokens: j?.usage?.output_tokens };
      },
    };
  }

  function chatRequest(profile, model, req, stream) {
    const { provider, apiKey } = profile;
    const content = req.image
      ? [
          { type: "text", text: req.user },
          { type: "image_url", image_url: { url: `data:${req.image.mimeType};base64,${req.image.base64}` } },
        ]
      : req.user;
    const messages = [{ role: "user", content }];
    if (req.system) messages.unshift({ role: "system", content: req.system });
    const body = { model, messages };
    // OpenAI's reasoning models only accept the newer name
    const isOpenAiReasoning = /^(o\d|gpt-([5-9]|\d\d))/.test(model) && ["openai", "custom_openai"].includes(provider);
    body[isOpenAiReasoning ? "max_completion_tokens" : "max_tokens"] = outputLimit(provider, req.maxTokens, model);
    if (provider === "openrouter") body.reasoning = { effort: req.effort };
    else if (provider === "openai" && isOpenAiReasoning) body.reasoning_effort = req.effort;
    else if (provider === "groq") {
      // Without this Qwen runs with reasoning off and writes its thoughts into the answer instead
      if (/qwen3\.8/.test(model)) Object.assign(body, { reasoning_effort: req.effort, reasoning_format: "parsed" });
      else if (/gpt-oss/.test(model)) body.reasoning_effort = req.effort;
    }
    if (stream) body.stream = true;
    return {
      url: chatEndpoint(profile),
      headers: { Authorization: `Bearer ${apiKey}` },
      body,
      read: (j) => {
        const choice = j?.choices?.[0] || {};
        return {
          text: (choice.delta || choice.message)?.content || "",
          thought: choice.delta?.reasoning || choice.delta?.reasoning_content || "",
          truncated: choice.finish_reason === "length",
          error: j?.error?.message || choice.error?.message,
          errorCode: Number(j?.error?.code || choice.error?.code) || 0,
          model: j?.model,
          outputTokens: j?.usage?.completion_tokens,
        };
      },
    };
  }

  // Some open models put their reasoning inside the answer
  function stripThinking(text) {
    return text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
  }

  // Many models answer an image with one of these messages
  const NO_IMAGE_RE = /must be a string|image[_ ]?(url|input)|support(s)? (image|vision)|vision|multimodal|modalit/i;

  // One request to one model. Fails with statusCode 408 when the model stays silent too long.
  async function askModel(profile, model, req, signal, { onChunk, onThought }, quickFail) {
    const { provider } = profile;
    const build =
      provider === "gemini" ? geminiRequest : provider === "anthropic" ? anthropicRequest : chatRequest;
    const { url, headers, body, read } = build(profile, model, req, Boolean(onChunk));
    const state = { refused: false, error: "", code: 0, model: "" };
    let thoughts = "";
    const track = (part) => {
      if (part.refused) state.refused = true;
      if (part.error) Object.assign(state, { error: part.error, code: part.errorCode || 0 });
      // Only a router's choice is worth showing; other providers just echo the name
      if (part.model && model.startsWith("openrouter/")) state.model = part.model;
      return part;
    };

    const ctrl = new AbortController();
    const stop = () => ctrl.abort();
    if (signal?.aborted) throw createAbortError();
    signal?.addEventListener("abort", stop, { once: true });
    let timedOut = 0;
    const startTimer = (seconds) =>
      setTimeout(() => {
        timedOut = seconds;
        ctrl.abort();
      }, seconds * 1000);
    const { silent, total } = req.timeouts;
    let silentTimer = onChunk ? startTimer(silent) : null;
    const totalTimer = total ? startTimer(total) : null;

    const options = {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    };
    try {
      let result;
      if (onChunk) {
        const emit = (full) => {
          const visible = stripThinking(full);
          if (visible) onChunk(visible);
        };
        result = await fetchSseWithRetry(url, options, ctrl.signal, (raw) => {
          let event;
          try {
            event = JSON.parse(raw);
          } catch {
            return null;
          }
          const part = track(read(event));
          if (part.text || part.thought) {
            clearTimeout(silentTimer);
            silentTimer = startTimer(silent);
          }
          if (part.thought && onThought) {
            thoughts += part.thought;
            onThought(thoughts);
          }
          return { delta: part.text, truncated: part.truncated, onChunk: emit };
        }, quickFail);
      } else {
        result = track(read(await fetchJsonWithRetry(url, options, ctrl.signal, quickFail)));
      }
      if (state.refused) throw new Error("The model declined to answer this request. Try another model.");
      if (state.error) throw Object.assign(new Error(`${displayName(model)}: ${state.error}`), { statusCode: state.code });
      return { ...result, text: stripThinking(result.text), model: state.model || model };
    } catch (err) {
      if (signal?.aborted) throw createAbortError();
      if (timedOut) {
        throw Object.assign(new Error(`${displayName(model)} did not answer within ${timedOut} seconds. Try another model.`), { statusCode: 408 });
      }
      if (req.image && !req.imageOptional && [400, 404, 415, 422].includes(err.statusCode) && NO_IMAGE_RE.test(err.message)) {
        throw Object.assign(new Error(`${displayName(model)} cannot read images. Pick another OCR model.`), { statusCode: 415, permanent: true });
      }
      throw err;
    } finally {
      clearTimeout(silentTimer);
      clearTimeout(totalTimer);
      signal?.removeEventListener("abort", stop);
    }
  }

  async function callModel(profile, req, signal, { onChunk = null, onFallback = null, onThought = null } = {}) {
    // req.single: exactly this model, one attempt (OCR test page, where a substitute would falsify scores)
    const single = req.single || !getAutoSwitch();
    const queue = single ? [profile.model] : getModelChain(req.imageOptional ? "solver" : "ocr", profile);
    const tried = [];
    let firstError = null; // why the model the user picked did not answer

    while (queue.length) {
      const model = queue.shift();
      let sent = req.imageOptional && readsImages(profile.provider, model) === false ? { ...req, image: null } : req;
      for (;;) {
        try {
          const res = await askModel(profile, model, sent, signal, { onChunk, onThought }, queue.length > 0 || req.single);
          if (!res.text && req.imageOptional && queue.length) throw new Error(`${displayName(model)} returned an empty answer.`);
          return {
            text: res.text,
            truncated: Boolean(res.truncated),
            model: res.model,
            provider: profile.provider,
            requestedModel: profile.model,
            fellBack: tried.length > 0,
            fallbackStatus: firstError?.statusCode || 0,
            usedImage: Boolean(sent.image),
            outputTokens: res.outputTokens || 0,
          };
        } catch (err) {
          if (err.name === "AbortError" || signal?.aborted) throw createAbortError();
          // Many models cannot read images: ask the same one again with text only
          if (sent.image && req.imageOptional && [400, 404, 415, 422].includes(err.statusCode)) {
            sent = { ...req, image: null };
            continue;
          }
          firstError ||= err;
          tried.push(model);
          if (err.badKey) queue.length = 0;
          if (err.noCredit) queue.splice(0, queue.length, ...queue.filter(isFreeModel));
          if (queue.length && onFallback) onFallback(model, queue[0]);
          break;
        }
      }
    }
    throw Object.assign(firstError, { tried });
  }

  // The app can draw exactly these formats, so both prompts ask for them
  // Raise this when the prompt or OCR settings change: older test results are then no longer comparable
  const OCR_VERSION = 5;
  const OCR_PROMPT = `You are an academic OCR engine for school and university exercises in any subject.
Transcribe ALL text in the image, in its original language (usually Vietnamese, keep every diacritic).
Rules:
- Math and physics: LaTeX, $...$ inline and $$...$$ for separate lines. Use only commands KaTeX supports: no tikz, no tabular.
- Chemistry: mhchem inside math, e.g. $\\ce{2H2 + O2 ->[t^o] 2H2O}$.
- Tables (data, truth tables, matching columns): Markdown tables. Variation/sign tables: a LaTeX array in $$...$$.
- Program code: fenced code block with the language name, keep indentation.
- Underlined parts (pronunciation, error-finding questions): <u>...</u>. Keep bold and italic as Markdown. Keep IPA symbols.
- Blanks to fill in: write ____ .
- Figures, graphs, maps, circuits: one line [Hình: ...] listing every label, value and relation visible in it.
- Handwriting: read the whole page first, then join text that belongs together, e.g. a sentence written in the margin that continues in the formula beside it. Equations joined by a brace: $\\begin{cases} x + y = 1 \\\\ x - y = 3 \\end{cases}$, with two backslashes between the lines. Look closely at the size and height of small characters to tell $x_{n+1}$ from $x_n + 1$ and $3^n$ from $3n$.
- Skip what is printed on the notebook itself (date line "Thứ ... ngày ... tháng ... năm", ruled lines, decorations), text showing through from the back of the page, and crossed-out text. Handwriting on top of printed text must still be read.
- Keep abbreviations exactly as written; they are normal in Vietnamese notes: no (nghiệm), pt, hpt, bpt, đk.
- Keep question numbers, options A/B/C/D and line breaks. Mark unreadable parts as [?] instead of guessing.
- Skip lines that are cut in half by the image border: they are leftovers of other questions.
- Do NOT solve it and do NOT correct mistakes.
- Write the transcription once, between <ocr> and </ocr>. No comments, no reasoning, no second version, no code block around it.
- Only if some characters were hard to read and you had to choose between two readings, add this at the end, just before </ocr> (at most 5 lines, most doubtful first, nothing for parts you read clearly):
<<<UNSURE>>>
part ||| other possible reading
"part" is copied exactly from your transcription, short, but with enough characters around it to appear only once. "other possible reading" is the full replacement for "part", e.g. 12)3^n ||| 12)3^{n+1}`;

  // ---- Parts the model was not sure about: a list after the transcription, never shown as text
  const UNSURE_MARK = "<<<UNSURE>>>";
  const UNSURE_RE = /^[ \t*`#]*<<<\s*UNSURE\s*>>>.*$/im;

  function splitUnsure(raw) {
    const match = UNSURE_RE.exec(raw);
    if (!match) return { text: raw, unsure: [] };
    const text = raw.slice(0, match.index).trim();
    const unsure = [];
    for (const line of raw.slice(match.index + match[0].length).split("\n")) {
      if (!line.includes("|||")) continue;
      const [part, alt] = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").split("|||").map((x) => x.replace(/`/g, "").trim());
      // Several matches: unknown which one is meant, and marking all of them would only be noise
      const at = text.indexOf(part);
      if (at < 0 || at !== text.lastIndexOf(part)) continue;
      if (!part || part === alt || part.length > 120 || unsure.some((u) => u.part === part)) continue;
      unsure.push({ part, alt: alt || "" });
    }
    return { text, unsure: unsure.slice(0, 5) };
  }

  // Some models think out loud or write several versions: only the last <ocr> block counts.
  // Returns null when there is no such block.
  function lastOcrBlock(raw) {
    const blocks = raw.split(/<ocr>/i).slice(1);
    const block = blocks.findLast((b) => b.replace(/<\/ocr>/i, "").trim());
    return block === undefined ? null : block.replace(/<\/ocr>/i, "").trim();
  }

  // Lines of a system joined by a single backslash would be drawn as one long line
  function repairLineBreaks(text) {
    return text.replace(/(\\begin\{(cases|aligned|array|[bpvBV]?matrix)\})([\s\S]*?)(\\end\{\2\})/g, (all, open, _name, body, close) =>
      /\\\\|\\cr\b/.test(body) ? all : open + body.replace(/(?<![,;\\\s])\s*\\\s+(?=\S)/g, " \\\\ ") + close
    );
  }

  function readOcrAnswer(raw) {
    let body = lastOcrBlock(raw);
    // Models that forget the tags but announce the final version, e.g. "Transcription:"
    if (body === null) body = raw.split(/^[ \t*#]*(?:final )?transcription[ \t*]*:[ \t*]*$/im).pop();
    body = body.trim().replace(/^```(?:latex|markdown|md|text)?\n([\s\S]*)\n```$/, "$1");
    return splitUnsure(repairLineBreaks(body));
  }

  // While streaming, markers arrive in pieces, so unfinished ones are hidden too
  function visibleOcrText(raw) {
    const block = lastOcrBlock(raw);
    if (block === null) return "";
    const { text } = splitUnsure(block);
    for (const mark of [UNSURE_MARK, "</ocr>"]) {
      for (let n = mark.length - 1; n > 0; n--) {
        if (text.endsWith(mark.slice(0, n))) return text.slice(0, -n);
      }
    }
    return text;
  }

  async function runOcr(profile, imageBase64, mimeType = "image/png", signal, { single = false, ...handlers } = {}) {
    if (!profile || !profile.apiKey) throw new Error("No OCR API key configured.");
    const { provider, apiKey, model } = profile;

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
      return { text, model: `OCREngine2-${lang}`, provider, requestedModel: model, truncated: false };
    }

    const req = {
      user: OCR_PROMPT,
      image: { base64: imageBase64, mimeType },
      maxTokens: OCR_MAX_OUTPUT_TOKENS,
      // Copying text needs little reasoning; the default level makes some models take a minute
      effort: "low",
      single,
      // Seconds. A model that is this slow is stuck in a queue: better to ask another one.
      timeouts: { silent: 40, total: single ? 180 : 120 },
    };
    const { onChunk, onThought } = handlers;
    if (onChunk) {
      handlers.onChunk = (raw) => {
        const text = visibleOcrText(raw);
        if (text) onChunk(text);
        else if (onThought && raw.length > 20) onThought(raw); // thinking out loud before the answer
      };
    }
    const res = await callModel(profile, req, signal, handlers);
    return { ...res, ...readOcrAnswer(res.text) };
  }

  async function callSolverLlm(profile, system, user, signal, { image = null, ...handlers } = {}) {
    if (!profile || !profile.apiKey) throw new Error("No Solver API key configured.");
    const res = await callModel(
      profile,
      { system, user, image, imageOptional: true, effort: "high", maxTokens: SOLVER_MAX_OUTPUT_TOKENS, timeouts: { silent: 240, total: 0 } },
      signal,
      handlers
    );
    if (!res.text) {
      throw new Error(
        res.truncated
          ? "The model used its whole output limit on reasoning. Try a shorter question or another model."
          : "The model returned an empty answer. Try again or pick another model."
      );
    }
    return res;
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
      "Giữ nguyên các con số và công thức Toán/Lý/Hóa ở dạng LaTeX ($...$, hóa học dùng $\\ce{...}$), giữ các mô tả [Hình: ...]. Trình bày ngắn gọn bằng tiếng Việt.";
    const res = await callSolverLlm(profile, systemPrompt, `Đề bài:\n${text.trim()}`, signal);
    return { keywords: res.text, model: res.model };
  }

  async function solveProblem(profile, text, keywords = "", signal, options = {}) {
    enforceTokenLimit(text.trim());
    const systemPrompt =
      "Bạn là gia sư AI giải bài tập có độ chính xác cao và trình bày súc tích.\n" +
      "Quy tắc:\n" +
      "- Tự giải trước, sau đó mới so với các phương án. Nếu không phương án nào khớp, kiểm tra lại cách hiểu đề và phép tính; vẫn không khớp thì nói rõ, KHÔNG chọn bừa.\n" +
      "- Trước khi kết luận, kiểm tra lại bằng cách khác khi có thể: thay kết quả vào đề, kiểm tra đơn vị, điều kiện xác định, trường hợp đặc biệt.\n" +
      "- Phần chữ của đề được máy đọc từ ảnh nên có thể sai ký hiệu, số mũ, dấu. Nếu có ảnh kèm theo, hãy đối chiếu với ảnh và dùng hình vẽ, đồ thị, bảng trong ảnh; chỗ nào khác nhau thì theo ảnh và nói ngắn gọn.\n" +
      "- Hiểu các chữ viết tắt thường gặp khi chép tay: no = nghiệm, pt = phương trình, hpt = hệ phương trình, bpt = bất phương trình, đk = điều kiện, gt = giả thiết, kl = kết luận.\n" +
      "- Chỉ giải các câu có trong phần chữ, dù ảnh có thêm câu khác. Nếu ảnh không liên quan đến phần chữ thì bỏ qua ảnh.\n" +
      "- Trả lời hoàn toàn bằng tiếng Việt, đủ ý và dễ hiểu, không dài dòng.\n" +
      "- Nếu đề có nhiều câu/ý (a, b, c...), trình bày gọn từng ý để tránh bị cắt ngang.\n" +
      "- Nếu đề chỉ có 1 câu dài, giải trọn vẹn và rõ ràng từng bước.\n" +
      "- KHÔNG ghi tên môn học hay dòng nhận diện môn học trong phần trả lời; đi thẳng vào lời giải.\n" +
      "- Chỉ dùng LaTeX ($...$ inline, $$...$$ block) cho công thức Toán/Lý thực sự, viết đúng cú pháp KaTeX (không dùng tikz, tabular).\n" +
      "- Phương trình, công thức Hóa: dùng $\\ce{...}$. Bảng số liệu, so sánh: dùng bảng Markdown. Code: đặt trong khối ``` kèm tên ngôn ngữ.\n" +
      "- Môn Văn, Sử, Địa, Ngoại ngữ...: trình bày bằng văn bản thường, không dùng LaTeX. Nếu đề là ngoại ngữ, giữ nguyên từ/câu gốc và giải thích bằng tiếng Việt.\n" +
      "- Đoạn [Hình: ...] là mô tả hình trong đề. Nếu thiếu dữ kiện từ hình hoặc có [?], nói rõ thay vì tự đoán.\n" +
      "- Kết thúc bằng dòng in đậm **Đáp án:** (kèm chữ cái A/B/C/D nếu là trắc nghiệm).";
    const userPrompt =
      keywords && keywords.trim()
        ? `Từ khóa & tóm tắt dữ kiện:\n${keywords.trim()}\n\nĐề bài:\n${text.trim()}`
        : `Hãy giải bài tập sau:\n\n${text.trim()}`;
    const res = await callSolverLlm(profile, systemPrompt, userPrompt, signal, options);
    return { ...res, solution: res.text };
  }

  const BRANDS = {
    gpt: "GPT", glm: "GLM", openai: "OpenAI", openrouter: "OpenRouter", deepseek: "DeepSeek",
    o1: "O1", o3: "O3", o4: "O4", vl: "VL",
  };

  function displayName(modelId) {
    if (!modelId) return "";
    const id = String(modelId);
    // "openrouter/free" would be just "Free" without its first half
    const [name, variant] = (id.startsWith("openrouter/") ? id.replace("/", " ") : id.split("/").pop()).split(":");
    const words = name.replace(/[-_]+/g, " ").trim().split(/\s+/);
    const label = words.map((w) => BRANDS[w.toLowerCase()] || w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    return variant ? `${label} (${variant})` : label;
  }

  window.ImageSearchAPI = {
    displayName,
    OCR_VERSION,
    OCR_PROVIDERS,
    SOLVER_PROVIDERS,
    loadStore,
    saveStore,
    addCustomModel,
    getModelsFor,
    getLiveModels,
    supportsLiveModels,
    isLiveListStale,
    refreshLiveModels,
    isModelListed,
    getAutoSwitch,
    getFallbackProfiles,
    setAutoSwitch,
    enhanceSelect,
    initTheme,
    runOcr,
    extractKeywords,
    solveProblem,
  };
})();
