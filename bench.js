(() => {
  "use strict";

  const API = window.ImageSearchAPI;
  const ImageTools = window.ISearchImage;
  const Zip = window.ISearchZip;
  const Metrics = window.ISearchMetrics;
  const { renderRich } = window.ISearchRender;
  const $ = (id) => document.getElementById(id);

  const GROUPS = ["Screenshot", "Printed paper", "Handwriting", "Whiteboard (glare)", "Projector (blurry)", "Other"];
  const MODELS_KEY = "isearch_bench_models_v1";
  const RATE_LIMIT_WAITS = [20, 40, 60]; // seconds; free plans usually reset every minute

  // checked === false marks a draft written by a model: it must be confirmed before it can be used
  // for scoring, otherwise that model would be graded against its own answer.
  const NEXT_RUN = " They are not part of the test that is running now.";
  const RUNNING_KEY = "isearch_bench_running_v1";
  let items = []; // { id, name, group, truth, blob, checked, draftBy, unsure, historyId }
  let results = new Map(); // key -> { key, itemId, provider, model, variant, text, ms, tokens, error }
  let contestants = []; // { provider, model, on }
  let controller = null;
  const urls = new Map();

  const db = window.ISearchDb.run;
  function save(store, method, ...args) {
    return db(store, method, ...args).catch((err) => notify("error", `Could not save: ${err?.message || err}`));
  }

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }
  function setStatus(state, text) {
    $("benchBanner").className = `process-banner ${state}`;
    $("benchStatus").textContent = text;
  }
  // Made with an older OCR prompt: not comparable, so it is hidden and run again
  const isOutdated = (r) => r.version !== API.OCR_VERSION;
  const isReady = (item) => item.checked !== false && Boolean(item.truth.trim());
  // Messages about other actions must not replace the progress of a running test
  let noticeTimer = null;
  function notify(state, text) {
    if (!controller) {
      setStatus(state, text);
      return;
    }
    $("benchNotice").textContent = text;
    $("benchNotice").classList.remove("hidden");
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => $("benchNotice").classList.add("hidden"), 10000);
  }

  function setProgress(done, total, label, extra = "") {
    setStatus("working", `${label}: ${done} of ${total} done, ${total - done} left.${extra}`);
    $("benchBar").style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
  }

  const newId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const baseName = (name) => name.replace(/\.[^.]+$/, "").toLowerCase();
  const resultKey = (itemId, c, variant) => [itemId, c.provider, c.model, variant].join("|");
  // Exact ids matter when comparing, only the routers get a readable name
  const isRouter = (model) => model.startsWith("openrouter/");
  const modelLabel = (model) => (isRouter(model) ? `${API.displayName(model)} (random model)` : model);
  const percent = (x) => (x === null || x === undefined ? "–" : `${(x * 100).toFixed(1)}%`);

  // ---- Tabs
  const TABS = ["Images", "Models", "Results"];
  function showTab(name) {
    TABS.forEach((t) => {
      const active = t === name;
      $(`tab${t}`).setAttribute("aria-selected", String(active));
      $(`tab${t}`).tabIndex = active ? 0 : -1;
      $(`panel${t}`).classList.toggle("hidden", !active);
    });
  }

  function initTabs() {
    TABS.forEach((t, i) => {
      $(`tab${t}`).addEventListener("click", () => showTab(t));
      $(`tab${t}`).addEventListener("keydown", (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        const next = TABS[(i + step + TABS.length) % TABS.length];
        showTab(next);
        $(`tab${next}`).focus();
      });
    });
    showTab("Images");
  }

  // Everything around the lists that depends on how many images and models there are
  function refreshSummary() {
    const empty = items.filter((x) => !x.truth.trim()).length;
    const drafter = contestants.find((c) => c.on);
    $("countImages").textContent = `${items.filter(isReady).length}/${items.length}`;
    $("countModels").textContent = String(contestants.filter((c) => c.on).length);
    $("btnDraft").classList.toggle("hidden", !empty || !drafter);
    $("btnDraft").textContent = `Fill in ${empty} empty with AI`;
    $("btnDraft").title = drafter ? `${drafter.model} types the text, you only check it` : "";
    $("btnExport").disabled = !items.length;
    if (!controller) setStatus("idle", planText());
  }

  // ---- Dataset
  function loadImage(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("This image format cannot be opened by the browser."));
      };
      img.src = url;
    });
  }

  async function addItem(item) {
    const { url } = await loadImage(item.blob);
    urls.set(item.id, url);
    items.push(item);
    await save("items", "put", item);
  }

  async function removeResultsOf(itemId) {
    for (const [key, r] of results) {
      if (r.itemId !== itemId) continue;
      results.delete(key);
      await save("results", "delete", key);
    }
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList);
    const problems = [];
    const datasets = files.filter((f) => /\.(zip|json)$/i.test(f.name));
    let added = 0;
    for (const file of datasets) {
      try {
        added += await importDataset(file, files);
      } catch (err) {
        problems.push(`${file.name}: ${err.message}`);
      }
    }
    for (const file of files.filter((f) => f.type.startsWith("image/"))) {
      try {
        await addItem({ id: newId(), name: file.name, group: $("newGroup").value, truth: "", blob: file });
        added++;
      } catch (err) {
        problems.push(`${file.name}: ${err.message}`);
      }
    }
    for (const file of files.filter((f) => /\.txt$/i.test(f.name))) {
      const matches = items.filter((x) => baseName(x.name) === baseName(file.name));
      if (matches.length !== 1) {
        problems.push(`${file.name}: ${matches.length ? "several images have" : "no image has"} this name`);
        continue;
      }
      matches[0].truth = await file.text();
      matches[0].checked = true;
      await save("items", "put", matches[0]);
    }
    renderItems();
    renderResults();
    if (problems.length) notify("error", problems.join(" · "));
    else if (added) notify("idle", `${added} image(s) added.${controller ? NEXT_RUN : ` ${planText()}`}`);
    else if (datasets.length) notify("idle", "Nothing new: every image in this file is already here.");
  }

  function download(name, type, content) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    el("a", { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // ---- Dataset file: a ZIP that people can open (pictures, texts, tables) and the app can read back
  const IMAGE_TYPES = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
    gif: "image/gif", bmp: "image/bmp", avif: "image/avif", heic: "image/heic", svg: "image/svg+xml",
  };
  const DATASET_INFO = "isearch.json";
  const typeOfFile = (name) => IMAGE_TYPES[name.split(".").pop().toLowerCase()] || "";

  // API keys are never part of it
  async function exportDataset() {
    const files = [];
    const list = [["Image", "Name", "Type", "Checked", "Correct text"]];
    const info = items.map(({ blob, truth, ...rest }, i) => {
      const ext = Object.keys(IMAGE_TYPES).find((x) => IMAGE_TYPES[x] === blob.type) || "png";
      const name = rest.name.replace(/\.[^.\s]+$/, "").replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 60);
      const base = `${String(i + 1).padStart(3, "0")}-${name}`;
      const image = `images/${base}.${ext}`;
      files.push({ name: image, content: blob });
      files.push({ name: `texts/${base}.txt`, content: truth });
      list.push([image, rest.name, rest.group, isReady(items[i]) ? "yes" : "no", truth]);
      return { ...rest, file: image, textFile: `texts/${base}.txt` };
    });
    files.push({ name: "dataset.csv", content: toCsv(list) });
    if (buildRows().rows.length) files.push({ name: "results.csv", content: resultsCsv() });
    files.push({ name: DATASET_INFO, content: JSON.stringify({ format: "isearch-dataset-1", items: info, results: [...results.values()] }) });
    const zip = await Zip.write(files);
    download(`isearch-dataset-${new Date().toLocaleDateString("sv")}.zip`, zip.type, zip);
  }

  // Images and texts of a ZIP made by hand are appended to looseFiles, to be added like normal files
  async function importDataset(file, looseFiles) {
    if (/\.json$/i.test(file.name)) {
      const data = JSON.parse(await file.text());
      if (data.format !== "isearch-bench-1") throw new Error("not an iSearch backup");
      return restoreItems(data, async (raw) => {
        if (!/^data:image\//.test(raw.image)) return null;
        return { blob: await (await fetch(raw.image)).blob(), truth: String(raw.truth || "") };
      });
    }
    const entries = await Zip.read(file);
    const infoPath = [...entries.keys()].find((name) => name.split("/").pop() === DATASET_INFO);
    if (!infoPath) {
      let found = 0;
      for (const [path, blob] of entries) {
        const name = path.split("/").pop();
        if (name.startsWith(".") || (!typeOfFile(name) && !/\.txt$/i.test(name))) continue;
        looseFiles.push(new File([blob], name, { type: typeOfFile(name) || "text/plain" }));
        found++;
      }
      if (!found) throw new Error("no images in this ZIP");
      return 0;
    }
    const data = JSON.parse(await entries.get(infoPath).text());
    if (data.format !== "isearch-dataset-1") throw new Error("not an iSearch dataset");
    const folder = infoPath.slice(0, -DATASET_INFO.length); // unpacking and zipping again adds a folder
    return restoreItems(data, async (raw) => {
      const image = entries.get(folder + raw.file);
      if (!image) return null;
      return {
        blob: new Blob([image], { type: typeOfFile(raw.file) }),
        truth: (await entries.get(folder + raw.textFile)?.text()) || "",
      };
    });
  }

  async function restoreItems(data, readFiles) {
    let count = 0;
    for (const raw of data.items || []) {
      if (items.some((x) => x.id === String(raw.id))) continue;
      const content = await readFiles(raw);
      if (!content) continue;
      await addItem({
        id: String(raw.id),
        name: String(raw.name),
        group: GROUPS.includes(raw.group) ? raw.group : "Other",
        checked: raw.checked !== false,
        draftBy: String(raw.draftBy || ""),
        unsure: Array.isArray(raw.unsure) ? raw.unsure : [],
        historyId: raw.historyId,
        ...content,
      });
      count++;
    }
    for (const r of data.results || []) {
      if (results.has(r.key) || !items.some((x) => x.id === r.itemId)) continue;
      results.set(r.key, r);
      await save("results", "put", r);
    }
    return count;
  }

  function fillGroups(select, value) {
    GROUPS.forEach((g) => select.append(el("option", { value: g, textContent: g })));
    select.value = value;
  }

  // "#" is replaced by the selected text, or left as an empty spot for the cursor
  const SYMBOL_BUTTONS = [
    ["a/b", "Fraction", "\\frac{#}{}"],
    ["x²", "Power", "^{#}"],
    ["x₁", "Subscript", "_{#}"],
    ["√", "Square root", "\\sqrt{#}"],
    ["≤", "Less than or equal", "\\leq #"],
    ["≥", "Greater than or equal", "\\geq #"],
    ["≠", "Not equal", "\\neq #"],
    ["±", "Plus or minus", "\\pm #"],
    ["×", "Times", "\\times #"],
    ["°", "Degree", "^\\circ #"],
    ["π", "Pi", "\\pi #"],
    ["∞", "Infinity", "\\infty #"],
    ["→", "Arrow", "\\to #"],
    ["vec", "Vector", "\\vec{#}"],
    ["∫", "Integral", "\\int_{#}^{}"],
    ["H₂O", "Chemical formula", "\\ce{#}"],
  ];

  function insertFormula(input, template) {
    const { selectionStart: start, selectionEnd: end, value } = input;
    const before = value.slice(0, start);
    // An odd number of $ before the cursor means it is already inside a formula
    const inside = (before.match(/(?<!\\)\$/g) || []).length % 2 === 1;
    // Selecting a whole formula together with its $ signs should not nest them
    const selected = inside ? value.slice(start, end) : value.slice(start, end).replace(/\$/g, "");
    const [head, tail] = template.split("#");
    const open = (inside ? "" : "$") + head;
    input.setRangeText(open + selected + tail + (inside ? "" : "$"), start, end, "end");
    // Next empty {} if there is one, e.g. the denominator after a selected numerator
    const gap = selected ? tail.indexOf("{}") : -1;
    const cursor = start + open.length + selected.length + (gap >= 0 ? gap + 1 : 0);
    input.focus();
    input.setSelectionRange(cursor, cursor);
  }

  function readHistory() {
    try {
      const list = JSON.parse(localStorage.getItem("isearch_history_v1"));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  async function addFromHistory() {
    const list = readHistory().filter((h) => h.imageDataUrl && h.ocrText && !items.some((x) => x.historyId === h.id));
    let added = 0;
    let failed = 0;
    for (const h of list) {
      try {
        const capture = await db("captures", "get", h.id);
        // Older entries only have the small copy of the uncropped image
        const blob = capture?.blob || (await (await fetch(h.imageDataUrl)).blob());
        const name = `History ${new Date(h.timestamp).toLocaleString("en-GB")}`;
        await addItem({ id: newId(), name, group: $("newGroup").value, truth: h.ocrText, unsure: h.unsure || [], blob, checked: false, draftBy: h.modelLabel || "", historyId: h.id });
        added++;
      } catch {
        failed++;
      }
    }
    renderItems();
    renderResults();
    if (failed) notify("error", `${added} added, ${failed} could not be read from History.`);
    else if (added) notify("idle", `${added} added from History as drafts. Compare each one with its image, then turn on "Checked".${controller ? NEXT_RUN : ""}`);
    else notify("idle", "Nothing new in History. Extract text from an image on the main page first.");
  }

  async function writeDrafts() {
    const c = contestants.find((x) => x.on);
    const todo = items.filter((x) => !x.truth.trim());
    if (!c || controller) return;
    if (!todo.length) return;
    const { signal } = startWork();
    let done = 0;
    let problem = "";
    const progress = (extra) => setProgress(done, todo.length, "Writing drafts", extra);
    progress();
    for (const item of todo) {
      let outcome;
      try {
        outcome = await runJob({ item, c, variant: "original" }, signal, (s) => progress(` ${c.model} is busy, waiting ${s}s...`));
      } catch (err) {
        outcome = { error: err.message };
      }
      if (!outcome) break;
      if (outcome.error) {
        problem = outcome.error;
        if (outcome.fatal) break;
        continue;
      }
      // Leave it alone if the user removed the image or typed something meanwhile
      if (items.includes(item) && !item.truth.trim() && outcome.text) {
        Object.assign(item, { truth: outcome.text, unsure: outcome.unsure, checked: false, draftBy: c.model });
        await save("items", "put", item);
        done++;
      }
      progress();
    }
    endWork();
    renderItems();
    if (problem) setStatus("error", `${done} of ${todo.length} drafts written. ${problem}`);
    else setStatus("idle", `${done} of ${todo.length} drafts written. Compare each one with its image, then turn on "Checked".`);
  }

  function startWork() {
    controller = new AbortController();
    ["btnRun", "btnDraft", "btnClearResults"].forEach((id) => ($(id).disabled = true));
    $("btnStop").classList.remove("hidden");
    $("benchBarTrack").classList.remove("hidden");
    return controller;
  }

  function endWork() {
    controller = null;
    localStorage.removeItem(RUNNING_KEY);
    $("benchBarTrack").classList.add("hidden");
    $("benchNotice").classList.add("hidden");
    ["btnRun", "btnDraft", "btnClearResults"].forEach((id) => ($(id).disabled = false));
    $("btnStop").classList.add("hidden");
  }

  function renderItems() {
    const list = $("itemList");
    const openId = list.querySelector("details[open]")?.dataset.id;
    list.replaceChildren(...items.map((item) => renderItem(item, item.id === openId)));
    if (!items.length) {
      list.append(el("p", { className: "history-empty", textContent: "No images yet. Questions you scanned on the main page can be brought in with Add from History." }));
    }
    refreshSummary();
  }

  function renderItem(item, open) {
    const status = el("span", { className: "bench-status" });
    const type = el("span", { className: "bench-type", textContent: item.group });
    const box = el("details", { className: "bench-item", name: "bench-item", open },
      el("summary", {},
        el("img", { src: urls.get(item.id), alt: "", loading: "lazy" }),
        el("strong", { textContent: item.name, title: item.name }),
        type,
        status
      )
    );
    box.dataset.id = item.id;
    const showStatus = () => {
      const [text, look] = isReady(item) ? ["Checked", "ok"] : item.truth.trim() ? ["Needs check", "warn"] : ["No text", ""];
      status.textContent = text;
      status.className = `bench-status ${look}`;
    };
    showStatus();
    // The editor is only built when opened, which keeps long lists fast
    const build = () => {
      if (box.childElementCount === 1) box.append(renderEditor(item, type, showStatus));
    };
    box.addEventListener("toggle", () => box.open && build());
    if (open) build();
    return box;
  }

  function renderEditor(item, type, showStatus) {
    const group = el("select", { className: "glass-input compact", ariaLabel: `Type of ${item.name}` });
    fillGroups(group, item.group);
    group.addEventListener("change", () => {
      item.group = type.textContent = group.value;
      commit();
    });
    const truth = el("textarea", {
      className: "glass-textarea",
      rows: 5,
      value: item.truth,
      placeholder: "What the image says, e.g. Giải phương trình x^2 - 5x + 6 = 0",
      ariaLabel: `Correct text of ${item.name}`,
    });
    const preview = el("div", { className: "ocr-preview markdown-body" });
    const checked = el("input", { type: "checkbox", className: "switch" });
    const hint = el("span");
    const sync = () => {
      const hasText = Boolean(item.truth.trim());
      // Shows where the model hesitated until the text has been checked
      renderRich(preview, item.truth, { highlight: isReady(item) ? [] : ["[?]", ...(item.unsure || []).map((u) => u.part)] });
      preview.classList.toggle("hidden", !hasText);
      checked.checked = isReady(item);
      checked.disabled = !hasText;
      if (isReady(item)) hint.textContent = "Checked: same as the image";
      else if (hasText) hint.textContent = `Checked${item.draftBy ? ` (written by ${item.draftBy}, please compare)` : ""}`;
      else hint.textContent = "Checked (type the text first)";
      showStatus();
    };
    const commit = () => {
      save("items", "put", item);
      renderResults();
      refreshSummary();
    };
    truth.addEventListener("input", () => {
      item.truth = truth.value;
      sync();
    });
    truth.addEventListener("change", commit);
    checked.addEventListener("change", () => {
      item.checked = checked.checked;
      sync();
      commit();
    });
    const symbols = el("div", { className: "bench-symbols" });
    SYMBOL_BUTTONS.forEach(([label, title, tex]) => {
      const button = el("button", { type: "button", className: "btn btn-xs btn-glass", textContent: label, title, ariaLabel: title });
      button.addEventListener("click", () => {
        insertFormula(truth, tex);
        item.truth = truth.value;
        sync();
        commit();
      });
      symbols.append(button);
    });
    const remove = el("button", { type: "button", className: "btn btn-xs btn-danger-ghost", textContent: "Remove" });
    remove.addEventListener("click", async () => {
      if (item.truth.trim() && !confirm(`Remove ${item.name} and its text?`)) return;
      items = items.filter((x) => x !== item);
      URL.revokeObjectURL(urls.get(item.id));
      await save("items", "delete", item.id);
      await removeResultsOf(item.id);
      renderItems();
      renderResults();
    });
    sync();
    const editor = el("div", { className: "bench-editor" },
      el("img", { src: urls.get(item.id), alt: item.name }),
      el("div", { className: "bench-editor-body" },
        preview,
        truth,
        symbols,
        el("div", { className: "bench-toolbar" },
          el("label", { className: "checkbox-label small" }, checked, hint),
          el("div", { className: "bench-toolbar-end" }, group, remove)
        )
      )
    );
    API.enhanceSelect(group);
    return editor;
  }

  // ---- Models
  function savedProfiles() {
    const store = API.loadStore();
    return [...store.ocr, ...store.solver];
  }
  function profileFor(c) {
    const profiles = savedProfiles().filter((p) => p.provider === c.provider);
    const profile = profiles.find((p) => p.model === c.model) || profiles[0];
    return profile ? { ...profile, model: c.model } : null;
  }
  const providerName = (id) => API.OCR_PROVIDERS.find((p) => p.id === id)?.name || id;

  function saveContestants() {
    localStorage.setItem(MODELS_KEY, JSON.stringify(contestants));
  }

  function loadContestants() {
    try {
      contestants = JSON.parse(localStorage.getItem(MODELS_KEY)) || [];
    } catch {
      contestants = [];
    }
    API.loadStore().ocr.forEach((p) => addContestant(p.provider, p.model));
    contestants = contestants.filter((c) => profileFor(c));
  }

  function addContestant(provider, model) {
    if (!model) return false;
    const existing = contestants.find((c) => c.provider === provider && c.model === model);
    if (!existing) contestants.push({ provider, model, on: true });
    return true;
  }

  function renderModels() {
    const list = $("modelList");
    if (!contestants.length) {
      list.replaceChildren(el("p", { className: "history-empty", textContent: "No models yet. Pick one above and press Add model." }));
      refreshSummary();
      return;
    }
    const rows = contestants.map((c) => {
      const toggle = el("input", { type: "checkbox", className: "switch", checked: c.on, ariaLabel: `Test ${c.model}` });
      toggle.addEventListener("change", () => {
        c.on = toggle.checked;
        saveContestants();
        refreshSummary();
      });
      // Models saved in API Keys come back on every visit, so those can only be switched off
      const saved = API.loadStore().ocr.some((p) => p.provider === c.provider && p.model === c.model);
      const last = el("td");
      if (!saved) {
        const remove = el("button", { type: "button", className: "btn btn-xs btn-ghost", textContent: "Remove", ariaLabel: `Remove ${c.model}` });
        remove.addEventListener("click", () => {
          contestants = contestants.filter((x) => x !== c);
          saveContestants();
          renderModels();
        });
        last.append(remove);
      }
      return el("tr", {}, el("td", {}, toggle), el("td", { textContent: modelLabel(c.model) }), el("td", { textContent: providerName(c.provider) }), last);
    });
    list.replaceChildren(
      el("div", { className: "table-scroll" },
        el("table", {},
          el("thead", {}, el("tr", {}, ...["Test", "Model", "Provider", ""].map((h) => el("th", { textContent: h, scope: "col" })))),
          el("tbody", {}, ...rows)
        )
      )
    );
    refreshSummary();
  }

  const hasKey = (providerId) => savedProfiles().some((p) => p.provider === providerId);

  function fillModelSelect() {
    const provider = $("benchProvider").value;
    const select = $("benchModel");
    const models = API.getModelsFor("ocr", provider);
    select.replaceChildren(...models.map((m) => el("option", { value: m, textContent: modelLabel(m) })));
    API.enhanceSelect(select);
    $("btnAddModel").disabled = !hasKey(provider);
    if (hasKey(provider)) $("providerNote").textContent = "One OpenRouter key gives access to models of almost every company, some of them free.";
    else {
      $("providerNote").replaceChildren(
        `You have no ${providerName(provider)} key yet. `,
        el("a", { href: "./settings.html", textContent: "Add it in API Keys" })
      );
    }
  }

  function initModelAdder() {
    const select = $("benchProvider");
    const providers = [...API.OCR_PROVIDERS].sort((a, b) => hasKey(b.id) - hasKey(a.id));
    select.replaceChildren(
      ...providers.map((p) => el("option", { value: p.id, textContent: hasKey(p.id) ? p.name : `${p.name} (no key)` }))
    );
    API.enhanceSelect(select);
    const refresh = async () => {
      fillModelSelect();
      const id = select.value;
      const key = savedProfiles().find((p) => p.provider === id)?.apiKey;
      if (!API.supportsLiveModels(id) || !API.isLiveListStale(id) || (!key && id !== "openrouter")) return;
      try {
        await API.refreshLiveModels(id, key);
        if (select.value === id) fillModelSelect();
      } catch {
        // The built-in list is still there
      }
    };
    select.addEventListener("change", refresh);
    refresh();
    $("btnAddModel").addEventListener("click", () => {
      addContestant(select.value, $("benchModel").value);
      saveContestants();
      renderModels();
    });
  }

  // ---- Running
  function selectedVariants() {
    const v = $("benchVariant").value;
    return v === "both" ? ["original", "enhanced"] : [v];
  }

  function plan() {
    const jobs = [];
    contestants.filter((c) => c.on).forEach((c) => {
      items.filter(isReady).forEach((item) => {
        selectedVariants().forEach((variant) => {
          const done = results.get(resultKey(item.id, c, variant));
          if (!done || done.error || isOutdated(done)) jobs.push({ item, c, variant });
        });
      });
    });
    return jobs;
  }

  function planText() {
    const missing = items.filter((x) => !isReady(x)).length;
    const skipped = missing ? ` ${missing} image(s) not checked yet will be skipped.` : "";
    if (!items.length) return "Add images to start.";
    if (!contestants.some((c) => c.on)) return `Switch on at least one model.${skipped}`;
    const n = plan().length;
    const old = [...results.values()].some((r) => isOutdated(r) && items.some((x) => x.id === r.itemId));
    if (n && old) return `OCR settings have changed, so older results need a new run: ${n} request(s).${skipped}`;
    return (n ? `Ready: ${n} request(s) to send.` : "Nothing left to run.") + skipped;
  }

  function wait(seconds, signal) {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, seconds * 1000);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
    });
  }

  async function runJob({ item, c, variant }, signal, onWait) {
    const { img, url } = await loadImage(item.blob);
    let payload;
    try {
      payload = ImageTools.toPayload(img, { enhanced: variant === "enhanced" });
    } finally {
      URL.revokeObjectURL(url);
    }
    for (let attempt = 0; ; attempt++) {
      const started = performance.now();
      try {
        const res = await API.runOcr(profileFor(c), payload.base64, payload.mimeType, signal, { single: true });
        const ms = Math.round(performance.now() - started);
        // An empty reply is a real result: the model read nothing, so it scores 0
        return { text: res.text, unsure: res.unsure || [], ms, tokens: res.outputTokens || 0, truncated: res.truncated, answeredBy: res.model, error: "" };
      } catch (err) {
        if (signal.aborted) return null;
        if ([429, 502, 503, 504].includes(err.statusCode) && attempt < RATE_LIMIT_WAITS.length) {
          onWait(RATE_LIMIT_WAITS[attempt], c.model);
          await wait(RATE_LIMIT_WAITS[attempt], signal);
          if (signal.aborted) return null;
          continue;
        }
        return { text: "", ms: 0, tokens: 0, error: err.message, fatal: Boolean(err.permanent) };
      }
    }
  }

  async function run() {
    const jobs = plan();
    if (!jobs.length) {
      setStatus("idle", planText());
      return;
    }
    const { signal } = startWork();
    showTab("Results");
    let done = 0;
    let failed = 0;
    const progress = (extra) => setProgress(done, jobs.length, "Testing", extra);
    localStorage.setItem(RUNNING_KEY, "1");
    progress();

    // One request at a time per provider: respects rate limits and keeps timings comparable
    const queues = Map.groupBy ? [...Map.groupBy(jobs, (j) => j.c.provider).values()] : [jobs];
    await Promise.all(queues.map(async (queue) => {
      const dead = new Map();
      for (const job of queue) {
        if (signal.aborted) return;
        const deadKey = `${job.c.provider}|${job.c.model}`;
        let outcome;
        if (dead.has(deadKey)) {
          outcome = { text: "", ms: 0, tokens: 0, error: dead.get(deadKey) };
        } else {
          try {
            outcome = await runJob(job, signal, (s, model) => progress(` ${model} is busy, waiting ${s}s...`));
          } catch (err) {
            outcome = { text: "", ms: 0, tokens: 0, error: err.message };
          }
          if (!outcome) return;
          if (outcome.fatal) dead.set(deadKey, outcome.error);
        }
        delete outcome.fatal;
        delete outcome.unsure;
        done++;
        if (outcome.error) failed++;
        // The image may have been removed while its request was running
        if (items.includes(job.item)) {
          const key = resultKey(job.item.id, job.c, job.variant);
          const record = { key, itemId: job.item.id, provider: job.c.provider, model: job.c.model, variant: job.variant, version: API.OCR_VERSION, ...outcome };
          results.set(key, record);
          await save("results", "put", record);
        }
        progress();
        renderResults();
      }
    }));

    const stopped = signal.aborted;
    endWork();
    const added = plan().length - failed; // images checked or models added during the run
    const more = !stopped && added > 0 ? ` ${added} new request(s) waiting, press Run test to send them.` : "";
    if (stopped) setStatus("idle", `Stopped after ${done} of ${jobs.length}. Run again to continue.`);
    else if (failed) setStatus("error", `Finished with ${failed} failed request(s). Open an image in Results for the reason, or run again to retry them.${more}`);
    else setStatus("done", `Finished ${done} request(s).${more}`);
  }

  // ---- Results. Scores are always computed from the current answers, so fixing a typo re-scores everything.
  const scoreCache = new Map();
  function scoreOf(item, r) {
    const cached = scoreCache.get(r.key);
    if (cached && cached.truth === item.truth && cached.text === r.text) return cached.score;
    const score = Metrics.score(item.truth, r.text);
    scoreCache.set(r.key, { truth: item.truth, text: r.text, score });
    return score;
  }

  function buildRows() {
    const scored = items.filter(isReady);
    const rows = new Map();
    for (const r of results.values()) {
      const item = scored.find((x) => x.id === r.itemId);
      if (!item || isOutdated(r)) continue;
      const id = `${r.provider}|${r.model}|${r.variant}`;
      if (!rows.has(id)) rows.set(id, { provider: r.provider, model: r.model, variant: r.variant, ok: [] });
      if (!r.error) rows.get(id).ok.push({ item, r, score: scoreOf(item, r) });
    }
    const average = (list, key) => (list.length ? list.reduce((t, x) => t + x.r[key], 0) / list.length : null);
    const out = [...rows.values()].map((row) => ({
      ...row,
      total: Metrics.summarize(row.ok.map((x) => x.score)),
      groups: Object.fromEntries(
        GROUPS.map((g) => [g, Metrics.summarize(row.ok.filter((x) => x.item.group === g).map((x) => x.score)).accuracy])
      ),
      ms: average(row.ok, "ms"),
      tokens: average(row.ok, "tokens"),
      complete: row.ok.length === scored.length,
    }));
    out.sort((a, b) => b.complete - a.complete || (a.total.cer ?? Infinity) - (b.total.cer ?? Infinity));
    return { rows: out, count: scored.length, groups: GROUPS.filter((g) => scored.some((x) => x.group === g)), scored };
  }

  function rowLabel(row) {
    return `${modelLabel(row.model)}${row.variant === "enhanced" ? " + enhanced image" : ""}`;
  }

  function tableData({ rows, count, groups, scored }) {
    const head = [
      "Model", "Accuracy", "CER", "WER", "Formulas",
      ...groups.map((g) => `${g} (${scored.filter((x) => x.group === g).length})`),
      "Avg time", "Avg tokens", "Images",
    ];
    const body = rows.map((row) => [
      rowLabel(row),
      percent(row.total.accuracy),
      percent(row.total.cer),
      percent(row.total.wer),
      percent(row.total.formulaRate),
      ...groups.map((g) => percent(row.groups[g])),
      row.ms === null ? "–" : `${(row.ms / 1000).toFixed(1)}s`,
      row.tokens ? String(Math.round(row.tokens)) : "–",
      `${row.ok.length}/${count}`,
    ]);
    return { head, body };
  }

  function renderResults() {
    const data = buildRows();
    const holder = $("resultTable");
    const details = $("resultDetails");
    $("btnCsv").disabled = !data.rows.length;
    if (!data.rows.length) {
      holder.replaceChildren(el("p", { className: "history-empty", textContent: "No results yet." }));
      details.replaceChildren();
      return;
    }
    const { head, body } = tableData(data);
    const table = el("table", {},
      el("thead", {}, el("tr", {}, ...head.map((h) => el("th", { textContent: h, scope: "col" })))),
      el("tbody", {}, ...body.map((cells, i) => {
        const tr = el("tr", {}, ...cells.map((c) => el("td", { textContent: c })));
        const first = data.rows[0];
        const tied = data.rows[i].complete && data.rows[i].total.cer === first.total.cer;
        if (tied && data.rows.length > 1) tr.firstChild.append(el("span", { className: "bench-best", textContent: "Best" }));
        return tr;
      }))
    );
    holder.replaceChildren(el("div", { className: "table-scroll" }, table));

    const openIds = new Set([...details.querySelectorAll("details[open]")].map((d) => d.dataset.id));
    details.replaceChildren(...data.scored.map((item) => {
      const box = el("details", {}, el("summary", { textContent: `${item.name} (${item.group})` }));
      box.dataset.id = item.id;
      const fill = () => {
        if (box.childElementCount > 1) return;
        const own = [...results.values()].filter((r) => r.itemId === item.id && !isOutdated(r));
        if (!own.length) box.append(el("p", { className: "muted", textContent: "Not tested yet." }));
        own.forEach((r) => box.append(renderOutput(item, r)));
      };
      box.addEventListener("toggle", () => box.open && fill());
      if (openIds.has(item.id)) {
        box.open = true;
        fill();
      }
      return box;
    }));
  }

  function renderOutput(item, r) {
    const box = el("div", { className: "bench-output" });
    if (r.error) {
      box.append(el("h4", { textContent: `${rowLabel(r)}: failed` }), r.error);
      return box;
    }
    const s = Metrics.summarize([scoreOf(item, r)]);
    box.append(el("h4", { textContent: `${rowLabel(r)}: ${percent(s.accuracy)}${r.truncated ? " (output was cut off)" : ""}${isRouter(r.model) && r.answeredBy ? `, answered by ${r.answeredBy}` : ""}` }));
    const parts = Metrics.diffWords(item.truth, r.text);
    if (!parts) box.append(r.text);
    else {
      parts.forEach((p) => {
        const tag = { same: "span", missing: "del", extra: "ins" }[p.type];
        box.append(el(tag, { textContent: p.text }));
      });
    }
    return box;
  }

  function toCsv(rows) {
    // A leading = + - @ would be run as a formula by Excel
    const cell = (v) => {
      let t = String(v ?? "");
      if (/^[=+\-@\t]/.test(t)) t = `'${t}`;
      return `"${t.replace(/"/g, '""')}"`;
    };
    return `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`;
  }

  function resultsCsv() {
    const data = buildRows();
    const { head, body } = tableData(data);
    const lines = [head, ...body, [], ["Image", "Type", "Model", "Accuracy", "CER", "WER", "Formulas", "Time (s)", "Error", "Correct text", "Model output"]];
    data.scored.forEach((item) => {
      [...results.values()].filter((r) => r.itemId === item.id && !isOutdated(r)).forEach((r) => {
        const s = r.error ? {} : Metrics.summarize([scoreOf(item, r)]);
        lines.push([
          item.name, item.group, rowLabel(r), percent(s.accuracy), percent(s.cer), percent(s.wer), percent(s.formulaRate),
          r.error ? "" : (r.ms / 1000).toFixed(1), r.error, item.truth, r.text,
        ]);
      });
    });
    return toCsv(lines);
  }

  // ---- Boot
  async function init() {
    API.initTheme($("btnThemeToggle"));
    fillGroups($("newGroup"), GROUPS[0]);
    API.enhanceSelect($("newGroup"));
    API.enhanceSelect($("benchVariant"));
    try {
      const saved = await db("items", "getAll");
      for (const item of saved.sort((a, b) => a.id.localeCompare(b.id))) {
        urls.set(item.id, URL.createObjectURL(item.blob));
        items.push(item);
      }
      results = new Map((await db("results", "getAll")).map((r) => [r.key, r]));
    } catch (err) {
      setStatus("error", `Browser storage is not available, nothing will be saved: ${err?.message || err}`);
    }
    initTabs();
    loadContestants();
    renderItems();
    renderModels();
    initModelAdder();
    renderResults();
    if (localStorage.getItem(RUNNING_KEY)) {
      localStorage.removeItem(RUNNING_KEY);
      const left = plan().length;
      if (left) setStatus("idle", `The last test was interrupted. Finished results are saved, ${left} request(s) left. Press Run test to continue.`);
    }
    window.addEventListener("beforeunload", (e) => {
      if (controller) e.preventDefault();
    });

    $("btnAddFiles").addEventListener("click", () => $("benchFiles").click());
    $("btnImport").addEventListener("click", () => $("benchFiles").click());
    $("benchFiles").addEventListener("change", async () => {
      const files = Array.from($("benchFiles").files);
      $("benchFiles").value = "";
      await addFiles(files);
    });
    document.addEventListener("dragover", (e) => e.preventDefault());
    document.addEventListener("drop", (e) => {
      e.preventDefault();
      if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
    });
    $("benchVariant").addEventListener("change", refreshSummary);
    $("btnExport").addEventListener("click", async () => {
      $("btnExport").disabled = true;
      try {
        await exportDataset();
      } catch (err) {
        notify("error", `Could not export: ${err.message}`);
      } finally {
        $("btnExport").disabled = !items.length;
      }
    });
    $("btnFromHistory").addEventListener("click", addFromHistory);
    $("btnDraft").addEventListener("click", writeDrafts);
    $("btnRun").addEventListener("click", run);
    $("btnStop").addEventListener("click", () => controller?.abort());
    $("btnCsv").addEventListener("click", () => download("isearch-ocr-results.csv", "text/csv;charset=utf-8", resultsCsv()));
    $("btnClearResults").addEventListener("click", async () => {
      if (!results.size || !confirm("Delete all results? Images and correct answers are kept.")) return;
      results.clear();
      await save("results", "clear");
      renderResults();
      setStatus("idle", planText());
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
