(() => {
  "use strict";

  const API = window.ImageSearchAPI;
  const { renderRich, renderInline, isInMath } = window.ISearchRender;
  const ImageTools = window.ISearchImage;
  const Db = window.ISearchDb;
  const { createTyper, createProgress } = window.ISearchStream;
  const ENHANCE_KEY = "isearch_enhance_v1";
  const SEND_IMAGE_KEY = "isearch_send_image_v1";
  const SOFT_TOKEN_LIMIT = 600;
  const HARD_TOKEN_LIMIT = 1000;
  const SESSION_KEY = "isearch_session_v1";
  const RETURN_FLAG_KEY = "isearch_return_from_settings_v1";
  const HISTORY_KEY = "isearch_history_v1";
  const MAX_HISTORY_ITEMS = 25;

  const $ = (id) => document.getElementById(id);

  // State
  let loadedImage = null;
  let loadedImageDataUrl = "";
  let lastSolutionTruncated = false;
  let currentHistoryId = null;
  let imageScale = 1;
  let enhancedPreview = null;
  let cropRect = null;
  let dragState = null;
  let webcamStream = null;
  let extractedKeywords = "";
  let unsureParts = []; // [{ part, alt }] places where the OCR model hesitated
  let lastSolutionMarkdown = "";
  let isExtracting = false;
  let isSolving = false;
  let ocrAbortController = null;
  let solveAbortController = null;
  let undoStack = [];
  let redoStack = [];
  let lastCommittedText = "";

  // DOM Elements
  const btnThemeToggle = $("btnThemeToggle");
  const ocrModelPicker = $("ocrModelPicker");
  const solverModelPicker = $("solverModelPicker");

  const dropZone = $("dropZone");
  const fileInput = $("fileInput");
  const cameraInput = $("cameraInput");
  const btnUpload = $("btnUpload");
  const btnMobileCamera = $("btnMobileCamera");
  const btnWebcam = $("btnWebcam");
  const btnPasteClipboard = $("btnPasteClipboard");

  const cropperWrapper = $("cropperWrapper");
  const cropCanvas = $("cropCanvas");
  const ctx = cropCanvas.getContext("2d");
  const btnClearCrop = $("btnClearCrop");
  const btnChangeImage = $("btnChangeImage");
  const btnRunOcr = $("btnRunOcr");
  const chkEnhance = $("chkEnhance");
  const chkSendImage = $("chkSendImage");

  const processBanner = $("processBanner");
  const processText = $("processText");

  const ocrLoading = $("ocrLoading");
  const btnStopOcr = $("btnStopOcr");
  const ocrPreview = $("ocrPreview");
  const btnUndoText = $("btnUndoText");
  const btnRedoText = $("btnRedoText");
  const btnToggleEdit = $("btnToggleEdit");
  const ocrTextEditor = $("ocrTextEditor");
  const unsurePanel = $("unsurePanel");
  const btnClearText = $("btnClearText");
  const tokenCountText = $("tokenCountText");
  const tokenBarFill = $("tokenBarFill");
  const tokenSoftWarning = $("tokenSoftWarning");
  const tokenHardWarning = $("tokenHardWarning");
  const chkAutoKeywords = $("chkAutoKeywords");
  const btnExtractKeywords = $("btnExtractKeywords");
  const keywordsBox = $("keywordsBox");
  const keywordsContent = $("keywordsContent");
  const btnClearKeywords = $("btnClearKeywords");

  const btnSolve = $("btnSolve");
  const solutionEmptyState = $("solutionEmptyState");
  const solutionLoading = $("solutionLoading");
  const btnStopSolve = $("btnStopSolve");
  const solutionSection = $("solutionSection");
  const solutionOutput = $("solutionOutput");
  const solutionTruncatedNotice = $("solutionTruncatedNotice");
  const btnStopStream = $("btnStopStream");

  const ocrProgress = createProgress(ocrLoading);
  const solveProgress = createProgress(solutionLoading);

  const webcamModal = $("webcamModal");
  const webcamVideo = $("webcamVideo");
  const btnCloseWebcam = $("btnCloseWebcam");
  const btnCaptureWebcam = $("btnCaptureWebcam");

  const btnOpenHistory = $("btnOpenHistory");
  const historyCountBadge = $("historyCountBadge");
  const historyModal = $("historyModal");
  const historyList = $("historyList");
  const btnCloseHistory = $("btnCloseHistory");
  const btnClearHistory = $("btnClearHistory");

  // ========================
  // Persistence & History
  // ========================
  function compressImageForStorage(img, maxWidth = 960, quality = 0.72) {
    try {
      const ratio = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const cctx = c.getContext("2d");
      cctx.fillStyle = "#ffffff";
      cctx.fillRect(0, 0, w, h);
      cctx.drawImage(img, 0, 0, w, h);
      return c.toDataURL("image/jpeg", quality);
    } catch {
      return "";
    }
  }

  function safeSetStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHistory(items) {
    const trimmed = items.slice(0, MAX_HISTORY_ITEMS);
    while (trimmed.length >= 0) {
      if (safeSetStorage(HISTORY_KEY, trimmed)) break;
      if (trimmed.length === 0) break;
      trimmed.pop();
    }
    updateHistoryBadge(trimmed.length);
    pruneCaptures(new Set(trimmed.map((x) => x.id)));
  }

  // The OCR Test page reuses these: history itself only keeps a small copy of the full image
  async function saveCapture(id, payload) {
    try {
      const blob = await (await fetch(`data:${payload.mimeType};base64,${payload.base64}`)).blob();
      await Db.run("captures", "put", { id, blob });
    } catch {
      // Optional extra, the solver works without it
    }
  }

  async function pruneCaptures(keepIds) {
    try {
      const ids = await Db.run("captures", "getAllKeys");
      for (const id of ids) if (!keepIds.has(id)) await Db.run("captures", "delete", id);
    } catch {
      // Same as above
    }
  }

  function updateHistoryBadge(count) {
    if (!historyCountBadge) return;
    if (count > 0) {
      historyCountBadge.textContent = String(count);
      historyCountBadge.classList.remove("hidden");
    } else {
      historyCountBadge.classList.add("hidden");
    }
  }

  function saveSessionForSettingsReturn() {
    const payload = {
      imageDataUrl: loadedImageDataUrl || "",
      ocrText: ocrTextEditor.value || "",
      keywords: extractedKeywords || "",
      unsure: unsureParts,
      solution: lastSolutionMarkdown || "",
      truncated: Boolean(lastSolutionTruncated),
      historyId: currentHistoryId || null,
      statusState: processBanner.className.replace("process-banner", "").trim() || "idle",
      statusText: processText.textContent || "",
    };
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
      sessionStorage.setItem(RETURN_FLAG_KEY, "1");
    } catch {
      try {
        payload.imageDataUrl = "";
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
        sessionStorage.setItem(RETURN_FLAG_KEY, "1");
      } catch {}
    }
  }

  function createHistoryEntry(entry) {
    const items = loadHistory();
    const id = `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    items.unshift({
      id,
      timestamp: Date.now(),
      imageDataUrl: entry.imageDataUrl || "",
      ocrText: entry.ocrText || "",
      keywords: entry.keywords || "",
      solution: entry.solution || "",
      truncated: Boolean(entry.truncated),
      modelLabel: entry.modelLabel || "",
      unsure: entry.unsure || [],
    });
    saveHistory(items);
    return id;
  }

  function updateHistoryEntry(id, patch) {
    if (!id) return createHistoryEntry(patch);
    const items = loadHistory();
    const idx = items.findIndex((x) => x.id === id);
    if (idx === -1) return createHistoryEntry(patch);
    const updated = {
      ...items[idx],
      ...patch,
      timestamp: Date.now(),
    };
    items.splice(idx, 1);
    items.unshift(updated);
    saveHistory(items);
    return id;
  }

  function clearSolutionUI() {
    lastSolutionMarkdown = "";
    lastSolutionTruncated = false;
    solutionSection.classList.add("hidden");
    solveProgress.stop();
    solutionTruncatedNotice.classList.add("hidden");
    btnStopStream.classList.add("hidden");
    solutionEmptyState.classList.remove("hidden");
  }

  function loadImageSilent(dataUrl, onDone) {
    if (!dataUrl) {
      loadedImage = null;
      loadedImageDataUrl = "";
      cropRect = null;
      cropperWrapper.classList.add("hidden");
      dropZone.classList.remove("hidden");
      if (onDone) onDone();
      return;
    }
    const img = new Image();
    img.onload = () => {
      loadedImage = img;
      loadedImageDataUrl = dataUrl;
      dropZone.classList.add("hidden");
      cropperWrapper.classList.remove("hidden");
      renderCanvasImage(true);
      if (onDone) onDone();
    };
    img.onerror = () => {
      loadedImage = null;
      loadedImageDataUrl = "";
      cropperWrapper.classList.add("hidden");
      dropZone.classList.remove("hidden");
      if (onDone) onDone();
    };
    img.src = dataUrl;
  }

  function restoreWorkspaceState(data, statusMsg = null) {
    if (!data) return;
    currentHistoryId = data.historyId || data.id || null;
    lastSolutionMarkdown = data.solution || "";
    lastSolutionTruncated = Boolean(data.truncated);
    extractedKeywords = data.keywords || "";
    unsureParts = Array.isArray(data.unsure) ? data.unsure : [];

    if (extractedKeywords) {
      renderRich(keywordsContent, extractedKeywords);
      keywordsBox.classList.remove("hidden");
    } else {
      keywordsBox.classList.add("hidden");
    }

    const ocrVal = data.ocrText || "";
    ocrTextEditor.value = ocrVal;
    lastCommittedText = ocrVal;
    undoStack = [];
    redoStack = [];
    syncUndoRedoButtons();
    updateTokenGuard();
    setOcrViewMode(ocrVal.trim() ? "preview" : "edit");

    if (lastSolutionMarkdown) {
      renderSolution(lastSolutionMarkdown);
      solutionEmptyState.classList.add("hidden");
      solveProgress.stop();
      solutionSection.classList.remove("hidden");
      solutionTruncatedNotice.classList.toggle("hidden", !lastSolutionTruncated);
    } else {
      solutionSection.classList.add("hidden");
      solveProgress.stop();
      solutionTruncatedNotice.classList.add("hidden");
      solutionEmptyState.classList.remove("hidden");
    }

    if (statusMsg) {
      setProcessStatus("done", statusMsg);
    } else if (data.statusText) {
      setProcessStatus(data.statusState || "idle", data.statusText);
    }

    loadImageSilent(data.imageDataUrl || "", () => {
      syncActionButtons();
    });
  }

  function restoreFromSettingsIfNeeded() {
    try {
      if (sessionStorage.getItem(RETURN_FLAG_KEY) !== "1") return;
      sessionStorage.removeItem(RETURN_FLAG_KEY);
      const raw = sessionStorage.getItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data.imageDataUrl && !data.ocrText && !data.solution) return;
      restoreWorkspaceState(data);
    } catch {}
  }

  function formatHistoryTime(ts) {
    try {
      return new Date(ts).toLocaleString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  }

  function renderHistoryList() {
    const items = loadHistory();
    updateHistoryBadge(items.length);
    historyList.innerHTML = "";

    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "history-empty";
      empty.textContent = "No solved problems yet.";
      historyList.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "history-item";

      if (item.imageDataUrl) {
        const img = document.createElement("img");
        img.className = "history-thumb";
        img.src = item.imageDataUrl;
        img.alt = "Question preview";
        row.appendChild(img);
      } else {
        const ph = document.createElement("div");
        ph.className = "history-thumb-placeholder";
        ph.textContent = "Text";
        row.appendChild(ph);
      }

      const info = document.createElement("div");
      info.className = "history-info";
      const title = document.createElement("div");
      title.className = "history-title";
      const previewSource = (item.ocrText || "Untitled problem").replace(/\r?\n+/g, " ").trim().slice(0, 180);
      renderInline(title, previewSource);
      const meta = document.createElement("div");
      meta.className = "history-meta";
      const statusTag = item.solution ? "Solved" : "OCR only";
      meta.textContent = [formatHistoryTime(item.timestamp), statusTag, item.modelLabel].filter(Boolean).join(" • ");
      info.appendChild(title);
      info.appendChild(meta);
      row.appendChild(info);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-xs btn-danger-ghost history-delete";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const next = loadHistory().filter((x) => x.id !== item.id);
        if (currentHistoryId === item.id) currentHistoryId = null;
        saveHistory(next);
        renderHistoryList();
      });
      row.appendChild(delBtn);

      row.addEventListener("click", () => {
        cancelActiveRequests();
        restoreWorkspaceState(item, "Loaded from history.");
        historyModal.classList.add("hidden");
      });

      historyList.appendChild(row);
    });
  }

  // ========================
  // Process Status & Model Pickers
  // ========================
  function setProcessStatus(state, message) {
    processBanner.className = `process-banner ${state}`;
    processText.textContent = message;
  }

  function getSelectedProfile(role) {
    const store = API.loadStore();
    const list = store[role] || [];
    const selectedId = role === "ocr" ? store.selectedOcrId : store.selectedSolverId;
    return list.find((x) => x.id === selectedId) || list[0] || null;
  }

  const formatModelDisplayName = API.displayName;

  function populateModelPickers() {
    const store = API.loadStore();

    const fill = (selectEl, items, selectedId, emptyLabel) => {
      selectEl.innerHTML = "";
      if (!items.length) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = emptyLabel;
        selectEl.appendChild(opt);
        selectEl.disabled = true;
        return;
      }
      selectEl.disabled = false;
      const names = items.map((item) => formatModelDisplayName(item.model));
      items.forEach((item, i) => {
        const opt = document.createElement("option");
        opt.value = item.id;
        // The same model can be saved through two providers
        const provider = [...API.OCR_PROVIDERS, ...API.SOLVER_PROVIDERS].find((p) => p.id === item.provider);
        const isDuplicate = names.filter((n) => n === names[i]).length > 1;
        opt.textContent = isDuplicate && provider ? `${names[i]} · ${provider.name}` : names[i];
        selectEl.appendChild(opt);
      });
      selectEl.value = items.some((x) => x.id === selectedId) ? selectedId : items[0].id;
    };

    fill(ocrModelPicker, store.ocr, store.selectedOcrId, "No OCR key (open API Keys)");
    fill(solverModelPicker, store.solver, store.selectedSolverId, "No Solver key (open API Keys)");
    API.enhanceSelect(ocrModelPicker);
    API.enhanceSelect(solverModelPicker);

    if (!store.ocr.length || !store.solver.length) {
      setProcessStatus("idle", "Add your API keys in API Keys (top right) to start.");
    }
  }

  // ========================
  // Image Loading & Cropper
  // ========================
  function loadImageFromFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      setProcessStatus("error", "Selected file is not a valid image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => loadImageFromDataUrl(e.target.result);
    reader.readAsDataURL(file);
  }

  function syncUndoRedoButtons() {
    btnUndoText.disabled = undoStack.length === 0;
    btnRedoText.disabled = redoStack.length === 0;
  }

  function recordTextChange(nextText) {
    if (nextText === lastCommittedText) return;
    undoStack.push(lastCommittedText);
    if (undoStack.length > 50) undoStack.shift();
    redoStack = [];
    lastCommittedText = nextText;
    syncUndoRedoButtons();
  }

  function applyTextValue(val, viewMode = null) {
    ocrTextEditor.value = val;
    lastCommittedText = val;
    extractedKeywords = "";
    keywordsBox.classList.add("hidden");
    updateTokenGuard();
    if (viewMode) {
      setOcrViewMode(viewMode);
    } else if (!ocrPreview.classList.contains("hidden")) {
      setOcrViewMode(val.trim() ? "preview" : "edit");
    }
    syncUndoRedoButtons();
  }

  function cancelActiveRequests() {
    if (ocrAbortController) {
      ocrAbortController.abort();
      ocrAbortController = null;
    }
    if (solveAbortController) {
      solveAbortController.abort();
      solveAbortController = null;
    }
    // The aborted handlers see they are no longer current and leave the UI alone,
    // so the busy state has to be released here.
    isExtracting = false;
    isSolving = false;
    ocrProgress.stop();
    solveProgress.stop();
    btnStopStream.classList.add("hidden");
    syncActionButtons();
  }

  function loadImageFromDataUrl(dataUrl) {
    const img = new Image();
    img.onload = () => {
      cancelActiveRequests();
      loadedImage = img;
      loadedImageDataUrl = compressImageForStorage(img) || dataUrl;
      currentHistoryId = null;
      dropZone.classList.add("hidden");
      cropperWrapper.classList.remove("hidden");
      // Clear previous question & solution when a new image arrives
      if (ocrTextEditor.value) recordTextChange("");
      applyTextValue("", "edit");
      ocrProgress.stop();
      clearSolutionUI();
      syncActionButtons();
      renderCanvasImage(true);
      setProcessStatus("idle", "Image loaded. Crop the question area (optional) and click Extract Text.");
    };
    img.onerror = () => {
      setProcessStatus("error", "Could not load this image.");
    };
    img.src = dataUrl;
  }

  function renderCanvasImage(resetCrop = false) {
    if (!loadedImage) return;
    const stageWidth = Math.max(300, cropperWrapper.clientWidth - 4);
    const maxStageHeight = 480;

    const scaleX = stageWidth / loadedImage.naturalWidth;
    const scaleY = maxStageHeight / loadedImage.naturalHeight;
    imageScale = Math.min(1, scaleX, scaleY);
    if (loadedImage.naturalWidth < stageWidth && loadedImage.naturalHeight < maxStageHeight) {
      imageScale = Math.min(stageWidth / loadedImage.naturalWidth, maxStageHeight / loadedImage.naturalHeight, 1.5);
    }

    const cw = Math.round(loadedImage.naturalWidth * imageScale);
    const ch = Math.round(loadedImage.naturalHeight * imageScale);
    cropCanvas.width = cw;
    cropCanvas.height = ch;
    enhancedPreview = chkEnhance.checked
      ? ImageTools.toCanvas(loadedImage, { maxSide: Math.max(cw, ch), enhanced: true })
      : null;

    if (resetCrop) cropRect = null;
    drawCropOverlay();
  }

  function drawCropOverlay() {
    if (!loadedImage) return;
    const cw = cropCanvas.width;
    const ch = cropCanvas.height;

    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(enhancedPreview || loadedImage, 0, 0, cw, ch);

    if (!cropRect || cropRect.w < 8 || cropRect.h < 8) {
      return;
    }

    const { x, y, w, h } = cropRect;
    ctx.fillStyle = "rgba(8, 12, 24, 0.56)";
    ctx.fillRect(0, 0, cw, y);
    ctx.fillRect(0, y + h, cw, ch - (y + h));
    ctx.fillRect(0, y, x, h);
    ctx.fillRect(x + w, y, cw - (x + w), h);

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    const hs = 9;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#6366f1";
    ctx.lineWidth = 2;
    [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.rect(cx - hs / 2, cy - hs / 2, hs, hs);
      ctx.fill();
      ctx.stroke();
    });
  }

  function getCanvasCoords(evt) {
    const rect = cropCanvas.getBoundingClientRect();
    const scaleX = cropCanvas.width / rect.width;
    const scaleY = cropCanvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(cropCanvas.width, (evt.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(cropCanvas.height, (evt.clientY - rect.top) * scaleY)),
    };
  }

  function hitTestHandle(px, py) {
    if (!cropRect) return null;
    const { x, y, w, h } = cropRect;
    const tol = 14;
    if (Math.hypot(px - x, py - y) <= tol) return "nw";
    if (Math.hypot(px - (x + w), py - y) <= tol) return "ne";
    if (Math.hypot(px - x, py - (y + h)) <= tol) return "sw";
    if (Math.hypot(px - (x + w), py - (y + h)) <= tol) return "se";
    if (px >= x && px <= x + w && py >= y && py <= y + h) return "move";
    return null;
  }

  function initCropperEvents() {
    cropCanvas.addEventListener("pointerdown", (e) => {
      if (!loadedImage) return;
      cropCanvas.setPointerCapture(e.pointerId);
      const pos = getCanvasCoords(e);
      const hit = hitTestHandle(pos.x, pos.y);
      if (hit && cropRect) {
        dragState = { mode: hit, startX: pos.x, startY: pos.y, origRect: { ...cropRect } };
      } else {
        dragState = { mode: "draw", startX: pos.x, startY: pos.y };
        cropRect = { x: pos.x, y: pos.y, w: 0, h: 0 };
      }
      drawCropOverlay();
    });

    cropCanvas.addEventListener("pointermove", (e) => {
      if (!loadedImage) return;
      const pos = getCanvasCoords(e);
      if (!dragState) {
        const hit = hitTestHandle(pos.x, pos.y);
        cropCanvas.style.cursor = hit === "move" ? "move" : hit ? "nwse-resize" : "crosshair";
        return;
      }

      if (dragState.mode === "draw") {
        const x = Math.min(dragState.startX, pos.x);
        const y = Math.min(dragState.startY, pos.y);
        const w = Math.abs(pos.x - dragState.startX);
        const h = Math.abs(pos.y - dragState.startY);
        cropRect = { x, y, w, h };
      } else if (dragState.mode === "move") {
        const dx = pos.x - dragState.startX;
        const dy = pos.y - dragState.startY;
        const nx = Math.max(0, Math.min(cropCanvas.width - dragState.origRect.w, dragState.origRect.x + dx));
        const ny = Math.max(0, Math.min(cropCanvas.height - dragState.origRect.h, dragState.origRect.y + dy));
        cropRect = { ...dragState.origRect, x: nx, y: ny };
      } else {
        let { x, y, w, h } = dragState.origRect;
        const x2 = x + w;
        const y2 = y + h;
        if (dragState.mode.includes("w")) x = Math.min(pos.x, x2 - 12);
        if (dragState.mode.includes("n")) y = Math.min(pos.y, y2 - 12);
        if (dragState.mode.includes("e")) w = Math.max(12, pos.x - x);
        if (dragState.mode.includes("s")) h = Math.max(12, pos.y - y);
        if (dragState.mode.includes("w")) w = x2 - x;
        if (dragState.mode.includes("n")) h = y2 - y;
        cropRect = { x, y, w, h };
      }
      drawCropOverlay();
    });

    cropCanvas.addEventListener("pointerup", () => {
      if (cropRect && (cropRect.w < 10 || cropRect.h < 10)) cropRect = null;
      dragState = null;
      drawCropOverlay();
    });

    btnClearCrop.addEventListener("click", () => {
      cropRect = null;
      drawCropOverlay();
    });

    btnChangeImage.addEventListener("click", () => {
      cancelActiveRequests();
      loadedImage = null;
      loadedImageDataUrl = "";
      cropRect = null;
      currentHistoryId = null;
      ocrProgress.stop();
      if (ocrTextEditor.value) recordTextChange("");
      applyTextValue("", "edit");
      clearSolutionUI();
      syncActionButtons();
      cropperWrapper.classList.add("hidden");
      dropZone.classList.remove("hidden");
      setProcessStatus("idle", "Ready. Add an image and click Extract Text.");
      dropZone.focus();
    });

    window.addEventListener("resize", () => {
      if (loadedImage) renderCanvasImage(false);
    });
  }

  function exportImage(enhanced) {
    if (!loadedImage) return null;
    let rect = null;
    if (cropRect && cropRect.w >= 10 && cropRect.h >= 10) {
      const x = Math.max(0, Math.round(cropRect.x / imageScale));
      const y = Math.max(0, Math.round(cropRect.y / imageScale));
      rect = {
        x,
        y,
        w: Math.min(loadedImage.naturalWidth - x, Math.round(cropRect.w / imageScale)),
        h: Math.min(loadedImage.naturalHeight - y, Math.round(cropRect.h / imageScale)),
      };
    }
    return ImageTools.toPayload(loadedImage, { rect, enhanced });
  }

  // ========================
  // Upload, Camera, Webcam & Clipboard Paste
  // ========================
  function initImageInputs() {
    btnUpload.addEventListener("click", (e) => {
      e.stopPropagation();
      fileInput.click();
    });
    btnMobileCamera.addEventListener("click", (e) => {
      e.stopPropagation();
      cameraInput.click();
    });

    fileInput.addEventListener("change", () => {
      if (fileInput.files[0]) loadImageFromFile(fileInput.files[0]);
      fileInput.value = "";
    });
    cameraInput.addEventListener("change", () => {
      if (cameraInput.files[0]) loadImageFromFile(cameraInput.files[0]);
      cameraInput.value = "";
    });

    dropZone.addEventListener("click", () => dropZone.focus());

    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZone.classList.add("drag-over");
    });
    dropZone.addEventListener("dragleave", () => {
      dropZone.classList.remove("drag-over");
    });
    dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZone.classList.remove("drag-over");
      const file = e.dataTransfer?.files?.[0];
      if (file) loadImageFromFile(file);
    });

    document.addEventListener("paste", (e) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "TEXTAREA" || activeTag === "INPUT") {
        const items = e.clipboardData?.items || [];
        const hasImage = Array.from(items).some((it) => it.type.startsWith("image/"));
        if (!hasImage) return;
      }
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const blob = item.getAsFile();
          if (blob) loadImageFromFile(blob);
          return;
        }
      }
    });

    btnPasteClipboard.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        if (!navigator.clipboard?.read) {
          dropZone.focus();
          setProcessStatus("idle", "Press Ctrl+V (or Cmd+V) to paste an image.");
          return;
        }
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith("image/"));
          if (imgType) {
            const blob = await item.getType(imgType);
            loadImageFromFile(blob);
            return;
          }
        }
        setProcessStatus("error", "No image found in clipboard.");
      } catch {
        dropZone.focus();
        setProcessStatus("idle", "Press Ctrl+V now to paste your image.");
      }
    });

    btnWebcam.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        webcamStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        webcamVideo.srcObject = webcamStream;
        webcamModal.classList.remove("hidden");
      } catch (err) {
        setProcessStatus("error", `Camera error: ${err.message}`);
      }
    });

    const closeWebcam = () => {
      if (webcamStream) {
        webcamStream.getTracks().forEach((t) => t.stop());
        webcamStream = null;
      }
      webcamVideo.srcObject = null;
      webcamModal.classList.add("hidden");
    };

    btnCloseWebcam.addEventListener("click", closeWebcam);
    btnCaptureWebcam.addEventListener("click", () => {
      if (!webcamVideo.videoWidth) return;
      const cap = document.createElement("canvas");
      cap.width = webcamVideo.videoWidth;
      cap.height = webcamVideo.videoHeight;
      cap.getContext("2d").drawImage(webcamVideo, 0, 0);
      const dataUrl = cap.toDataURL("image/png");
      closeWebcam();
      loadImageFromDataUrl(dataUrl);
    });
  }

  // ========================
  // Token Estimator, Locks & Guard
  // ========================
  function estimateTokens(text) {
    if (!text) return 0;
    return Math.ceil(text.length / 3.8);
  }

  function syncActionButtons() {
    const text = ocrTextEditor.value.trim();
    const count = estimateTokens(ocrTextEditor.value);
    const busy = isExtracting || isSolving;
    const hasOcrKey = Boolean(getSelectedProfile("ocr"));
    const hasSolverKey = Boolean(getSelectedProfile("solver"));

    btnRunOcr.disabled = !loadedImage || !hasOcrKey || busy;
    btnSolve.disabled = busy || !hasSolverKey || !text || count > HARD_TOKEN_LIMIT;
  }

  function updateTokenGuard() {
    const text = ocrTextEditor.value;
    const count = estimateTokens(text);

    tokenCountText.textContent = `${count.toLocaleString()} / ${HARD_TOKEN_LIMIT.toLocaleString()}`;
    const pct = Math.min(100, Math.round((count / HARD_TOKEN_LIMIT) * 100));
    tokenBarFill.style.width = `${pct}%`;

    tokenBarFill.classList.remove("warn", "danger");
    tokenSoftWarning.classList.add("hidden");
    tokenHardWarning.classList.add("hidden");

    if (count > HARD_TOKEN_LIMIT) {
      tokenBarFill.classList.add("danger");
      tokenHardWarning.classList.remove("hidden");
    } else if (count > SOFT_TOKEN_LIMIT) {
      tokenBarFill.classList.add("warn");
      tokenSoftWarning.classList.remove("hidden");
    }
    syncActionButtons();
  }

  function setOcrViewMode(mode) {
    const hasText = ocrTextEditor.value.trim().length > 0;
    if (mode === "preview" && hasText) {
      renderRich(ocrPreview, ocrTextEditor.value, { highlight: ["[?]", ...currentUnsure().map((u) => u.part)] });
      ocrPreview.classList.remove("hidden");
      ocrTextEditor.classList.add("hidden");
      btnToggleEdit.classList.remove("hidden");
      btnToggleEdit.textContent = "Edit";
    } else {
      ocrPreview.classList.add("hidden");
      ocrTextEditor.classList.remove("hidden");
      if (hasText) {
        btnToggleEdit.classList.remove("hidden");
        btnToggleEdit.textContent = "Preview";
      } else {
        btnToggleEdit.classList.add("hidden");
      }
    }
    renderUnsurePanel();
  }

  // Parts the user has already edited away are no longer in the text
  const currentUnsure = () => unsureParts.filter((u) => ocrTextEditor.value.includes(u.part));

  function renderUnsurePanel() {
    const text = ocrTextEditor.value;
    const list = currentUnsure();
    const show = !ocrPreview.classList.contains("hidden") && (list.length > 0 || text.includes("[?]"));
    unsurePanel.classList.toggle("hidden", !show);
    if (!show) return;

    const draw = (target, value, at) => {
      const isMath = !value.includes("$") && isInMath(text, at);
      renderInline(target, isMath ? `$${value}$` : value);
      // Half a formula cannot be drawn
      if (target.querySelector(".katex-error")) target.textContent = value;
    };
    const makeButton = (className, onClick) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `btn btn-xs ${className}`;
      button.addEventListener("click", onClick);
      return button;
    };
    const rows = list.map((u) => {
      const at = text.indexOf(u.part);
      const row = document.createElement("div");
      row.className = "unsure-row";
      const part = document.createElement("span");
      part.className = "unsure";
      draw(part, u.part, at);
      row.append(part);
      const settle = () => {
        unsureParts = unsureParts.filter((x) => x !== u);
      };
      // With several matches it is unknown which one is meant
      if (u.alt && at === text.lastIndexOf(u.part)) {
        const change = makeButton("btn-glass", () => {
          settle();
          const next = text.slice(0, at) + u.alt + text.slice(at + u.part.length);
          recordTextChange(next);
          applyTextValue(next, "preview");
        });
        const alt = document.createElement("span");
        draw(alt, u.alt, at);
        change.append("Change to ", alt);
        row.append(change);
      }
      const keep = makeButton("btn-ghost", () => {
        settle();
        setOcrViewMode("preview");
      });
      keep.textContent = "Keep";
      row.append(keep);
      return row;
    });
    const title = document.createElement("p");
    title.textContent = list.length
      ? "The model was not sure about these parts. Compare them with the image."
      : "";
    if (text.includes("[?]")) title.textContent += `${list.length ? " " : ""}[?] marks text it could not read. Click Edit to type it.`;
    unsurePanel.replaceChildren(title, ...rows);
  }

  function renderSolution(markdownText) {
    lastSolutionMarkdown = markdownText;
    renderRich(solutionOutput, markdownText);
  }

  // ========================
  // API Pipeline
  // ========================
  async function executeWithProfileFallback(role, primaryProfile, runner, signal) {
    const candidates = [primaryProfile, ...API.getFallbackProfiles(role, primaryProfile)];
    const tried = [];
    let firstError = null;
    for (let i = 0; i < candidates.length; i++) {
      try {
        const res = await runner(candidates[i]);
        return firstError ? { ...res, fallbackStatus: firstError.statusCode } : res;
      } catch (err) {
        if (err.name === "AbortError" || signal?.aborted) throw err;
        firstError ||= err;
        tried.push(...(err.tried || [candidates[i].model]));
        if (i < candidates.length - 1) showSwitch(candidates[i].model, candidates[i + 1].model);
      }
    }
    const others = [...new Set(tried.slice(1).map(formatModelDisplayName))];
    if (others.length) firstError.message += `\nAlso tried without success: ${others.join(", ")}.`;
    throw firstError;
  }

  function showSwitch(fromModel, toModel) {
    setProcessStatus("working", `${formatModelDisplayName(fromModel)} did not work, trying ${formatModelDisplayName(toModel)}...`);
  }

  function fallbackNote(requestedModel, res) {
    // Routers such as openrouter/free always answer with another model: not a fallback
    if (!res.fellBack && res.requestedModel === requestedModel) return "";
    const status = res.fallbackStatus;
    const reason =
      {
        402: "has no credit left",
        404: "is no longer offered",
        408: "took too long",
        415: "cannot read images",
        429: "has reached its usage limit",
        503: "is overloaded",
      }[status] || "was unavailable";
    // 408 and 415 are decided by this app, not sent by the provider
    const code = status && ![408, 415].includes(status) ? ` (error ${status})` : "";
    const provider = [...API.OCR_PROVIDERS, ...API.SOLVER_PROVIDERS].find((p) => p.id === res.provider)?.name;
    return `\nNote: ${formatModelDisplayName(requestedModel)} ${reason}${code}, so ${formatModelDisplayName(res.model)}${provider ? ` from ${provider}` : ""} answered.`;
  }

  function answeredBy(res, profile) {
    const actual = formatModelDisplayName(res.model || profile.model);
    const isRouter = res.requestedModel?.startsWith("openrouter/") && !res.fellBack && res.model !== res.requestedModel;
    return isRouter ? `${formatModelDisplayName(res.requestedModel)}: ${actual}` : actual;
  }

  async function handleRunOcr() {
    const profile = getSelectedProfile("ocr");
    if (!loadedImage || !profile || isExtracting || isSolving) {
      if (!profile) setProcessStatus("error", "Please add an OCR API key in API Keys.");
      return;
    }

    const controller = new AbortController();
    ocrAbortController = controller;
    isExtracting = true;
    syncActionButtons();
    ocrPreview.classList.add("hidden");
    ocrTextEditor.classList.add("hidden");
    unsurePanel.classList.add("hidden");
    btnToggleEdit.classList.add("hidden");
    ocrProgress.start("Reading the image");
    clearSolutionUI();
    setProcessStatus("working", `Extracting text (${formatModelDisplayName(profile.model)})...`);

    const typer = createTyper((text) => {
      ocrPreview.classList.add("streaming");
      ocrPreview.classList.remove("hidden");
      renderRich(ocrPreview, text);
      ocrPreview.scrollTop = ocrPreview.scrollHeight;
    });
    controller.signal.addEventListener("abort", () => {
      typer.cancel();
      ocrPreview.classList.remove("streaming");
    });
    const onChunk = (text) => {
      if (controller.signal.aborted) return;
      ocrProgress.write();
      typer.push(text);
    };
    const onThought = (text) => !controller.signal.aborted && ocrProgress.think(text);
    const onOcrFallback = (fromModel, toModel) => {
      showSwitch(fromModel, toModel);
      // Drop what the failed model had already written
      typer.cancel();
      typer.push("");
      ocrPreview.classList.add("hidden");
      ocrProgress.start("Reading the image");
    };

    try {
      const imgData = exportImage(chkEnhance.checked);
      const original = chkEnhance.checked ? exportImage(false) : imgData;
      const res = await executeWithProfileFallback(
        "ocr",
        profile,
        (p) =>
          API.runOcr(p, imgData.base64, imgData.mimeType, controller.signal, {
            onChunk,
            onThought,
            onFallback: onOcrFallback,
          }),
        controller.signal
      );

      await typer.finish();
      if (controller.signal.aborted) return;
      ocrPreview.classList.remove("streaming");
      ocrProgress.stop();
      const nextText = res.text || "";
      unsureParts = res.unsure || [];
      recordTextChange(nextText);
      applyTextValue(nextText, nextText ? "preview" : "edit");

      const usedModel = answeredBy(res, profile);
      if (!nextText) {
        currentHistoryId = null;
        setProcessStatus("error", `No text detected (${usedModel}). Try cropping a clearer region.`);
      } else {
        currentHistoryId = createHistoryEntry({
          imageDataUrl: loadedImageDataUrl,
          ocrText: nextText,
          unsure: unsureParts,
          keywords: "",
          solution: "",
          truncated: false,
          modelLabel: usedModel,
        });
        saveCapture(currentHistoryId, original);
        if (res.truncated) {
          setProcessStatus("idle", `Extracted text reached limit (${usedModel}). Crop smaller parts for remaining questions.`);
        } else {
          setProcessStatus("done", `Text extracted (${usedModel}). Click Edit to modify, or click Solve.${fallbackNote(profile.model, res)}`);
        }
      }
    } catch (err) {
      typer.cancel();
      ocrPreview.classList.remove("streaming");
      if (ocrAbortController !== controller) return;
      ocrProgress.stop();
      setOcrViewMode(ocrTextEditor.value.trim() ? "preview" : "edit");
      if (err.name === "AbortError" || controller.signal.aborted) {
        setProcessStatus("idle", "Extraction stopped.");
      } else {
        setProcessStatus("error", `OCR error: ${err.message}`);
      }
    } finally {
      if (ocrAbortController === controller) {
        ocrAbortController = null;
        isExtracting = false;
        syncActionButtons();
      }
    }
  }

  async function runKeywordExtraction(profile, text, signal) {
    setProcessStatus("working", "Extracting keywords from long prompt...");
    const res = await API.extractKeywords(profile, text, signal);
    extractedKeywords = res.keywords || "";
    if (extractedKeywords) {
      renderRich(keywordsContent, extractedKeywords);
      keywordsBox.classList.remove("hidden");
    }
    return extractedKeywords;
  }

  async function handleSolve() {
    const profile = getSelectedProfile("solver");
    const text = ocrTextEditor.value.trim();
    if (!profile || !text || isExtracting || isSolving) {
      if (!profile) setProcessStatus("error", "Please add a Solver API key in API Keys.");
      return;
    }
    const count = estimateTokens(text);
    if (count > HARD_TOKEN_LIMIT) {
      setProcessStatus("error", "Text limit exceeded (> 1,000). Please trim extra questions.");
      return;
    }

    const controller = new AbortController();
    solveAbortController = controller;
    isSolving = true;
    syncActionButtons();
    solutionSection.classList.add("hidden");
    solutionEmptyState.classList.add("hidden");
    solutionTruncatedNotice.classList.add("hidden");
    btnStopStream.classList.add("hidden");
    solveProgress.start("Solving");

    let streamStarted = false;
    const typer = createTyper((text) => {
      solutionOutput.classList.add("streaming");
      renderSolution(text);
    });
    controller.signal.addEventListener("abort", () => {
      typer.cancel();
      solutionOutput.classList.remove("streaming");
    });

    const onChunk = (partialText) => {
      if (controller.signal.aborted) return;
      if (!streamStarted) {
        streamStarted = true;
        solveProgress.stop();
        solutionSection.classList.remove("hidden");
        btnStopStream.classList.remove("hidden");
      }
      typer.push(partialText);
    };
    const onThought = (text) => !controller.signal.aborted && !streamStarted && solveProgress.think(text);

    try {
      let kw = extractedKeywords;
      // Always the original picture: enhancing removes colours that figures may rely on
      const image = chkSendImage.checked ? exportImage(false) : null;
      if (count > SOFT_TOKEN_LIMIT && chkAutoKeywords.checked && !kw) {
        kw = await runKeywordExtraction(profile, text, controller.signal);
      }

      if (controller.signal.aborted) return;
      const onSolveFallback = (fromModel, toModel) => {
        showSwitch(fromModel, toModel);
      };
      setProcessStatus("working", `Solving (${formatModelDisplayName(profile.model)})...`);
      const res = await executeWithProfileFallback(
        "solver",
        profile,
        (p) =>
          API.solveProblem(p, text, kw, controller.signal, {
            onChunk,
            onThought,
            onFallback: onSolveFallback,
            image,
          }),
        controller.signal
      );

      await typer.finish();
      if (controller.signal.aborted) return;
      solutionOutput.classList.remove("streaming");
      btnStopStream.classList.add("hidden");
      lastSolutionTruncated = Boolean(res.truncated);
      renderSolution(res.solution || "No solution returned.");
      solveProgress.stop();
      solutionSection.classList.remove("hidden");
      const usedModel = answeredBy(res, profile);
      const imageNote = image && !res.usedImage ? "\nThis model can't read images, so it only saw the text." : "";
      if (res.truncated) {
        solutionTruncatedNotice.classList.remove("hidden");
        setProcessStatus("idle", `Reached output limit (${usedModel}). Solve remaining questions separately.`);
      } else {
        setProcessStatus("done", `Solved (${usedModel})!${imageNote}${fallbackNote(profile.model, res)}`);
      }
      if (res.solution) {
        currentHistoryId = updateHistoryEntry(currentHistoryId, {
          imageDataUrl: loadedImageDataUrl,
          ocrText: text,
          unsure: currentUnsure(),
          keywords: kw,
          solution: res.solution,
          truncated: Boolean(res.truncated),
          modelLabel: usedModel,
        });
      }
    } catch (err) {
      typer.cancel();
      solutionOutput.classList.remove("streaming");
      if (solveAbortController !== controller) return;
      btnStopStream.classList.add("hidden");
      solveProgress.stop();
      if (!streamStarted) solutionEmptyState.classList.remove("hidden");
      if (err.name === "AbortError" || controller.signal.aborted) {
        setProcessStatus("idle", "Solving stopped.");
      } else {
        setProcessStatus("error", `Solve error: ${err.message}`);
      }
    } finally {
      if (solveAbortController === controller) {
        solveAbortController = null;
        isSolving = false;
        updateTokenGuard();
      }
    }
  }

  // ========================
  // Boot
  // ========================
  function init() {
    API.initTheme(btnThemeToggle);
    populateModelPickers();
    // Prices and image support decide which models may stand in for a failed one
    if (API.loadStore().ocr.concat(API.loadStore().solver).some((p) => p.provider === "openrouter") && API.isLiveListStale("openrouter")) {
      API.refreshLiveModels("openrouter").catch(() => {});
    }
    initCropperEvents();
    initImageInputs();

    chkEnhance.checked = localStorage.getItem(ENHANCE_KEY) === "1";
    chkEnhance.addEventListener("change", () => {
      localStorage.setItem(ENHANCE_KEY, chkEnhance.checked ? "1" : "0");
      renderCanvasImage(false);
    });
    chkSendImage.checked = localStorage.getItem(SEND_IMAGE_KEY) !== "0";
    chkSendImage.addEventListener("change", () => {
      localStorage.setItem(SEND_IMAGE_KEY, chkSendImage.checked ? "1" : "0");
    });

    ocrModelPicker.addEventListener("change", () => {
      const store = API.loadStore();
      store.selectedOcrId = ocrModelPicker.value;
      API.saveStore(store);
      syncActionButtons();
    });

    solverModelPicker.addEventListener("change", () => {
      const store = API.loadStore();
      store.selectedSolverId = solverModelPicker.value;
      API.saveStore(store);
      syncActionButtons();
    });

    ocrTextEditor.addEventListener("input", () => {
      recordTextChange(ocrTextEditor.value);
      extractedKeywords = "";
      updateTokenGuard();
      if (ocrTextEditor.value.trim()) {
        btnToggleEdit.classList.remove("hidden");
        btnToggleEdit.textContent = "Preview";
      } else {
        btnToggleEdit.classList.add("hidden");
      }
    });

    btnUndoText.addEventListener("click", () => {
      if (!undoStack.length) return;
      const prev = undoStack.pop();
      redoStack.push(lastCommittedText);
      applyTextValue(prev);
    });

    btnRedoText.addEventListener("click", () => {
      if (!redoStack.length) return;
      const next = redoStack.pop();
      undoStack.push(lastCommittedText);
      applyTextValue(next);
    });

    btnToggleEdit.addEventListener("click", () => {
      const isEditing = !ocrTextEditor.classList.contains("hidden");
      setOcrViewMode(isEditing ? "preview" : "edit");
    });

    btnClearText.addEventListener("click", () => {
      if (!ocrTextEditor.value) return;
      recordTextChange("");
      applyTextValue("", "edit");
    });

    btnClearKeywords.addEventListener("click", () => {
      keywordsBox.classList.add("hidden");
    });

    btnExtractKeywords.addEventListener("click", async () => {
      const profile = getSelectedProfile("solver");
      const text = ocrTextEditor.value.trim();
      if (!profile || !text) return;
      try {
        await runKeywordExtraction(profile, text);
        setProcessStatus("done", "Keywords extracted. Click Solve to continue.");
      } catch (err) {
        setProcessStatus("error", `Keyword error: ${err.message}`);
      }
    });

    btnRunOcr.addEventListener("click", handleRunOcr);
    btnSolve.addEventListener("click", handleSolve);
    btnStopOcr.addEventListener("click", () => {
      const ctrl = ocrAbortController;
      ocrAbortController = null;
      isExtracting = false;
      ocrProgress.stop();
      setOcrViewMode(ocrTextEditor.value.trim() ? "preview" : "edit");
      syncActionButtons();
      setProcessStatus("idle", "Extraction stopped.");
      try {
        if (ctrl) ctrl.abort();
      } catch {}
    });
    btnStopSolve.addEventListener("click", () => {
      const ctrl = solveAbortController;
      solveAbortController = null;
      isSolving = false;
      btnStopStream.classList.add("hidden");
      solveProgress.stop();
      if (solutionSection.classList.contains("hidden")) {
        solutionEmptyState.classList.remove("hidden");
      }
      updateTokenGuard();
      setProcessStatus("idle", "Solving stopped.");
      try {
        if (ctrl) ctrl.abort();
      } catch {}
    });
    btnStopStream.addEventListener("click", () => {
      const ctrl = solveAbortController;
      solveAbortController = null;
      isSolving = false;
      btnStopStream.classList.add("hidden");
      solveProgress.stop();
      updateTokenGuard();
      setProcessStatus("idle", "Solving stopped.");
      try {
        if (ctrl) ctrl.abort();
      } catch {}
    });

    btnOpenHistory.addEventListener("click", () => {
      renderHistoryList();
      historyModal.classList.remove("hidden");
    });
    btnCloseHistory.addEventListener("click", () => {
      historyModal.classList.add("hidden");
    });
    historyModal.addEventListener("click", (e) => {
      if (e.target === historyModal) historyModal.classList.add("hidden");
    });
    btnClearHistory.addEventListener("click", () => {
      currentHistoryId = null;
      saveHistory([]);
      renderHistoryList();
    });

    // Save workspace ONLY when navigating to another page of the app
    document.querySelectorAll('a[href="./settings.html"], a[href="./bench.html"]').forEach((link) => {
      link.addEventListener("click", () => {
        saveSessionForSettingsReturn();
      });
    });

    syncUndoRedoButtons();
    updateTokenGuard();
    updateHistoryBadge(loadHistory().length);
    restoreFromSettingsIfNeeded();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
