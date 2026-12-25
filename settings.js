(() => {
  "use strict";

  const API = window.ImageSearchAPI;
  const $ = (id) => document.getElementById(id);
  const CUSTOM_SENTINEL = "__custom__";

  function maskKey(key) {
    if (!key || key.length < 10) return "••••••";
    return `${key.slice(0, 5)}••••${key.slice(-4)}`;
  }

  function setupRoleForm(role) {
    const isOcr = role === "ocr";
    const providers = isOcr ? API.OCR_PROVIDERS : API.SOLVER_PROVIDERS;
    const form = $(isOcr ? "ocrForm" : "solverForm");
    const providerEl = $(isOcr ? "ocrProvider" : "solverProvider");
    const modelSelectEl = $(isOcr ? "ocrModelSelect" : "solverModelSelect");
    const customGroupEl = $(isOcr ? "ocrCustomModelGroup" : "solverCustomModelGroup");
    const customInputEl = $(isOcr ? "ocrCustomModel" : "solverCustomModel");
    const accountGroupEl = $(isOcr ? "ocrAccountIdGroup" : "solverAccountIdGroup");
    const accountInputEl = $(isOcr ? "ocrAccountId" : "solverAccountId");
    const baseGroupEl = $(isOcr ? "ocrBaseUrlGroup" : "solverBaseUrlGroup");
    const baseInputEl = $(isOcr ? "ocrBaseUrl" : "solverBaseUrl");
    const keyInputEl = $(isOcr ? "ocrApiKey" : "solverApiKey");
    const keyHintEl = $(isOcr ? "ocrKeyHint" : "solverKeyHint");
    const modelsStatusEl = $(isOcr ? "ocrModelsStatus" : "solverModelsStatus");
    const modelsRefreshEl = $(isOcr ? "ocrModelsRefresh" : "solverModelsRefresh");
    const listEl = $(isOcr ? "ocrSavedList" : "solverSavedList");

    // Populate providers
    providerEl.innerHTML = "";
    providers.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name;
      providerEl.appendChild(opt);
    });

    function syncModels() {
      const pid = providerEl.value;
      const meta = providers.find((p) => p.id === pid);
      const models = API.getModelsFor(role, pid);
      const previous = modelSelectEl.value;

      modelSelectEl.innerHTML = "";
      models.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m;
        opt.textContent = m;
        modelSelectEl.appendChild(opt);
      });
      const customOpt = document.createElement("option");
      customOpt.value = CUSTOM_SENTINEL;
      customOpt.textContent = "+ Add custom model...";
      modelSelectEl.appendChild(customOpt);
      if (models.includes(previous)) modelSelectEl.value = previous;

      customGroupEl.classList.add("hidden");
      customInputEl.value = "";

      if (meta?.requiresAccountId) {
        accountGroupEl.classList.remove("hidden");
      } else {
        accountGroupEl.classList.add("hidden");
        accountInputEl.value = "";
      }

      if (meta?.requiresBaseUrl) {
        baseGroupEl.classList.remove("hidden");
        if (!baseInputEl.value) baseInputEl.value = meta.defaultBaseUrl || "";
      } else {
        baseGroupEl.classList.add("hidden");
        baseInputEl.value = "";
      }
      keyInputEl.placeholder = meta?.placeholder || "Enter API key";
      if (keyHintEl) {
        if (meta?.keyUrl) {
          keyHintEl.innerHTML = `Get API key at <a href="${meta.keyUrl}" target="_blank" rel="noopener noreferrer">${meta.keyLabel}</a>`;
        } else {
          keyHintEl.textContent = meta?.keyLabel || "";
        }
      }
      API.enhanceSelect(providerEl);
      API.enhanceSelect(modelSelectEl);
    }

    function showModelsStatus(message = "") {
      const pid = providerEl.value;
      const live = API.getLiveModels(pid);
      modelsRefreshEl.classList.toggle("hidden", !API.supportsLiveModels(pid));
      if (message) modelsStatusEl.textContent = message;
      else if (!API.supportsLiveModels(pid)) modelsStatusEl.textContent = "Built-in list";
      else if (live) modelsStatusEl.textContent = `Live list, updated ${new Date(live.time).toLocaleString("en-GB")}`;
      else modelsStatusEl.textContent = "Built-in list. Add a key to load the live one.";
    }

    function findKey(pid) {
      const store = API.loadStore();
      const saved = [...store.ocr, ...store.solver].find((p) => p.provider === pid);
      return keyInputEl.value.trim() || saved?.apiKey || "";
    }

    async function refreshModels(manual) {
      const pid = providerEl.value;
      const key = findKey(pid);
      if (!API.supportsLiveModels(pid)) return;
      if (!manual && (!API.isLiveListStale(pid) || (!key && pid !== "openrouter"))) return;
      showModelsStatus("Loading models...");
      modelsRefreshEl.disabled = true;
      let error = "";
      try {
        await API.refreshLiveModels(pid, key);
        document.dispatchEvent(new Event("isearch:models"));
      } catch (err) {
        error = `Could not load the live list. ${err.message}`;
      }
      modelsRefreshEl.disabled = false;
      if (providerEl.value === pid) showModelsStatus(error);
    }

    modelsRefreshEl.addEventListener("click", () => refreshModels(true));
    // Either form may have loaded a new list
    document.addEventListener("isearch:models", () => {
      if (modelSelectEl.value !== CUSTOM_SENTINEL) syncModels();
      showModelsStatus();
      renderSaved();
    });

    modelSelectEl.addEventListener("change", () => {
      if (modelSelectEl.value === CUSTOM_SENTINEL) {
        customGroupEl.classList.remove("hidden");
        customInputEl.focus();
      } else {
        customGroupEl.classList.add("hidden");
      }
    });

    providerEl.addEventListener("change", () => {
      syncModels();
      showModelsStatus();
      refreshModels(false);
    });

    function renderSaved() {
      const store = API.loadStore();
      const items = store[role] || [];
      const selectedId = isOcr ? store.selectedOcrId : store.selectedSolverId;
      listEl.innerHTML = "";

      if (items.length === 0) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "No models saved yet.";
        listEl.appendChild(empty);
        return;
      }

      items.forEach((item) => {
        const row = document.createElement("div");
        row.className = `saved-item ${item.id === selectedId ? "active" : ""}`;

        const info = document.createElement("div");
        info.className = "saved-item-info";
        const meta = providers.find((p) => p.id === item.provider);
        const nameEl = document.createElement("strong");
        nameEl.textContent = item.model;
        const detailEl = document.createElement("span");
        detailEl.className = "muted";
        detailEl.textContent = `${meta ? meta.name : item.provider} • ${maskKey(item.apiKey)}`;
        info.append(nameEl, detailEl);
        if (!API.isModelListed(item.provider, item.model)) {
          const warnEl = document.createElement("span");
          warnEl.className = "saved-item-warn";
          warnEl.textContent = "Not in the provider's current list, it may have been removed";
          info.append(warnEl);
        }

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-xs btn-danger-ghost";
        delBtn.textContent = "Remove";
        delBtn.addEventListener("click", () => {
          const next = API.loadStore();
          next[role] = (next[role] || []).filter((x) => x.id !== item.id);
          if (isOcr && next.selectedOcrId === item.id) {
            next.selectedOcrId = next.ocr[0]?.id || "";
          }
          if (!isOcr && next.selectedSolverId === item.id) {
            next.selectedSolverId = next.solver[0]?.id || "";
          }
          API.saveStore(next);
          renderSaved();
        });

        row.appendChild(info);
        row.appendChild(delBtn);
        listEl.appendChild(row);
      });
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const pid = providerEl.value;
      let model = modelSelectEl.value;
      if (model === CUSTOM_SENTINEL) {
        model = customInputEl.value.trim();
        if (!model) {
          customInputEl.focus();
          return;
        }
        API.addCustomModel(role, pid, model);
      }

      const apiKey = keyInputEl.value.trim();
      if (!apiKey) {
        keyInputEl.focus();
        return;
      }

      const accountId = accountInputEl.value.trim();
      const meta = providers.find((p) => p.id === pid);
      if (meta?.requiresAccountId && !accountId) {
        accountInputEl.focus();
        return;
      }

      const store = API.loadStore();
      const id = `${role}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const entry = {
        id,
        provider: pid,
        model,
        apiKey,
        accountId,
        baseUrl: baseInputEl.value.trim(),
      };
      store[role].push(entry);
      if (isOcr) store.selectedOcrId = id;
      else store.selectedSolverId = id;
      API.saveStore(store);

      keyInputEl.value = "";
      syncModels();
      renderSaved();
      refreshModels(false);
    });

    syncModels();
    showModelsStatus();
    renderSaved();
    refreshModels(false);
  }

  document.addEventListener("DOMContentLoaded", () => {
    API.initTheme($("btnThemeToggle"));

    document.querySelectorAll(".toggle-vis").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = $(btn.dataset.target);
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.textContent = show ? "Hide" : "Show";
      });
    });

    const chkAutoSwitch = $("chkAutoSwitch");
    chkAutoSwitch.checked = API.getAutoSwitch();
    chkAutoSwitch.addEventListener("change", () => API.setAutoSwitch(chkAutoSwitch.checked));

    setupRoleForm("ocr");
    setupRoleForm("solver");
  });
})();
