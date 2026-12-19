(() => {
  "use strict";

  const API = window.ImageSearchAPI;
  const SOFT_TOKEN_LIMIT = 600;
  const HARD_TOKEN_LIMIT = 1000;

  const $ = (id) => document.getElementById(id);

  // State
  let loadedImage = null;
  let imageScale = 1;
  let cropRect = null;
  let dragState = null;
  let webcamStream = null;
  let extractedKeywords = "";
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
  const cropInfo = $("cropInfo");
  const btnSelectAll = $("btnSelectAll");
  const btnClearCrop = $("btnClearCrop");
  const btnChangeImage = $("btnChangeImage");
  const btnRunOcr = $("btnRunOcr");

  const processBanner = $("processBanner");
  const processText = $("processText");

  const ocrLoading = $("ocrLoading");
  const btnStopOcr = $("btnStopOcr");
  const ocrPreview = $("ocrPreview");
  const btnUndoText = $("btnUndoText");
  const btnRedoText = $("btnRedoText");
  const btnToggleEdit = $("btnToggleEdit");
  const ocrTextEditor = $("ocrTextEditor");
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

  const webcamModal = $("webcamModal");
  const webcamVideo = $("webcamVideo");
  const btnCloseWebcam = $("btnCloseWebcam");
  const btnCaptureWebcam = $("btnCaptureWebcam");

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

  function formatModelDisplayName(modelId) {
    if (!modelId) return "";
    const raw = String(modelId).split("/").pop();
    const brandMap = {
      gpt: "GPT",
      deepseek: "DeepSeek",
      openai: "OpenAI",
      o1: "O1",
      o3: "O3",
      o4: "O4",
    };
    return raw
      .replace(/[-_]+/g, " ")
      .trim()
      .split(/\s+/)
      .map((word) => {
        const lower = word.toLowerCase();
        if (brandMap[lower]) return brandMap[lower];
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(" ");
  }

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
      items.forEach((item) => {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = formatModelDisplayName(item.model);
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
  }

  function loadImageFromDataUrl(dataUrl) {
    const img = new Image();
    img.onload = () => {
      cancelActiveRequests();
      loadedImage = img;
      dropZone.classList.add("hidden");
      cropperWrapper.classList.remove("hidden");
      // Clear previous question & solution when a new image arrives
      if (ocrTextEditor.value) recordTextChange("");
      applyTextValue("", "edit");
      ocrLoading.classList.add("hidden");
      solutionSection.classList.add("hidden");
      solutionLoading.classList.add("hidden");
      solutionTruncatedNotice.classList.add("hidden");
      btnStopStream.classList.add("hidden");
      solutionEmptyState.classList.remove("hidden");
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

    if (resetCrop) cropRect = null;
    drawCropOverlay();
  }

  function drawCropOverlay() {
    if (!loadedImage) return;
    const cw = cropCanvas.width;
    const ch = cropCanvas.height;

    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(loadedImage, 0, 0, cw, ch);

    if (!cropRect || cropRect.w < 8 || cropRect.h < 8) {
      cropInfo.textContent = `Full image (${loadedImage.naturalWidth}×${loadedImage.naturalHeight}px) — Drag to crop`;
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

    const realW = Math.round(w / imageScale);
    const realH = Math.round(h / imageScale);
    cropInfo.textContent = `Cropped: ${realW}×${realH}px`;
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

    btnSelectAll.addEventListener("click", () => {
      if (!loadedImage) return;
      cropRect = { x: 0, y: 0, w: cropCanvas.width, h: cropCanvas.height };
      drawCropOverlay();
    });

    btnClearCrop.addEventListener("click", () => {
      cropRect = null;
      drawCropOverlay();
    });

    btnChangeImage.addEventListener("click", () => {
      cancelActiveRequests();
      loadedImage = null;
      cropRect = null;
      ocrLoading.classList.add("hidden");
      solutionLoading.classList.add("hidden");
      setOcrViewMode(ocrTextEditor.value.trim() ? "preview" : "edit");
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

  function exportCroppedBase64() {
    if (!loadedImage) return null;
    let sx = 0;
    let sy = 0;
    let sw = loadedImage.naturalWidth;
    let sh = loadedImage.naturalHeight;

    if (cropRect && cropRect.w >= 10 && cropRect.h >= 10) {
      sx = Math.max(0, Math.round(cropRect.x / imageScale));
      sy = Math.max(0, Math.round(cropRect.y / imageScale));
      sw = Math.min(loadedImage.naturalWidth - sx, Math.round(cropRect.w / imageScale));
      sh = Math.min(loadedImage.naturalHeight - sy, Math.round(cropRect.h / imageScale));
    }

    const offscreen = document.createElement("canvas");
    offscreen.width = sw;
    offscreen.height = sh;
    offscreen.getContext("2d").drawImage(loadedImage, sx, sy, sw, sh, 0, 0, sw, sh);

    const dataUrl = offscreen.toDataURL("image/png");
    return { base64: dataUrl.split(",")[1], mimeType: "image/png" };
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

  // ========================
  // Markdown + KaTeX Renderer (Math-Safe)
  // ========================
  function escapeHtmlForMath(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderFormattedMath(targetEl, markdownText) {
    const mathTokens = [];
    const stash = (match) => {
      const idx = mathTokens.length;
      mathTokens.push(match);
      return `@@MATH_TOKEN_${idx}@@`;
    };

    let protectedText = String(markdownText || "");
    protectedText = protectedText.replace(/\$\$[\s\S]+?\$\$/g, stash);
    protectedText = protectedText.replace(/\\\[[\s\S]+?\\\]/g, stash);
    protectedText = protectedText.replace(/\\\([\s\S]+?\\\)/g, stash);
    protectedText = protectedText.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)\$/g, stash);

    let html = window.marked
      ? window.marked.parse(protectedText, { breaks: true })
      : escapeHtmlForMath(protectedText).replace(/\n/g, "<br>");

    html = html.replace(/@@MATH_TOKEN_(\d+)@@/g, (_, idx) => escapeHtmlForMath(mathTokens[Number(idx)] || ""));
    targetEl.innerHTML = html;

    if (window.renderMathInElement) {
      try {
        window.renderMathInElement(targetEl, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "$", right: "$", display: false },
            { left: "\\[", right: "\\]", display: true },
            { left: "\\(", right: "\\)", display: false },
          ],
          throwOnError: false,
          strict: false,
        });
      } catch { }
    }
  }

  function setOcrViewMode(mode) {
    const hasText = ocrTextEditor.value.trim().length > 0;
    if (mode === "preview" && hasText) {
      renderFormattedMath(ocrPreview, ocrTextEditor.value);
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
  }

  function renderSolution(markdownText) {
    lastSolutionMarkdown = markdownText;
    renderFormattedMath(solutionOutput, markdownText);
  }

  // ========================
  // API Pipeline
  // ========================
  async function executeWithProfileFallback(role, primaryProfile, runner, signal) {
    const store = API.loadStore();
    const others = (store[role] || []).filter((p) => p.id !== primaryProfile.id);
    const candidates = [primaryProfile, ...others];
    let lastErr;
    for (let i = 0; i < candidates.length; i++) {
      if (signal?.aborted) {
        const abortErr = new Error("Request cancelled.");
        abortErr.name = "AbortError";
        throw abortErr;
      }
      try {
        return await runner(candidates[i]);
      } catch (err) {
        if (err.name === "AbortError" || signal?.aborted) throw err;
        lastErr = err;
        const code = err.statusCode;
        if ([404, 429, 503].includes(code) && i < candidates.length - 1) {
          setProcessStatus("working", "Model busy, trying another model...");
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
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
    btnToggleEdit.classList.add("hidden");
    ocrLoading.classList.remove("hidden");
    setProcessStatus("working", "Cropping selection and extracting text...");

    try {
      const imgData = exportCroppedBase64();
      const res = await executeWithProfileFallback(
        "ocr",
        profile,
        (p) => API.runOcr(p, imgData.base64, imgData.mimeType, controller.signal),
        controller.signal
      );

      if (controller.signal.aborted) return;
      ocrLoading.classList.add("hidden");
      const nextText = res.text || "";
      recordTextChange(nextText);
      applyTextValue(nextText, nextText ? "preview" : "edit");

      if (!nextText) {
        setProcessStatus("error", "No text detected. Try cropping a clearer region.");
      } else if (res.truncated) {
        setProcessStatus("idle", "Extracted text reached length limit. Crop smaller parts for remaining questions.");
      } else {
        setProcessStatus("done", "Text extracted. Click Edit to modify, or click Solve.");
      }
    } catch (err) {
      ocrLoading.classList.add("hidden");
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
      keywordsContent.textContent = extractedKeywords;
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
    solutionLoading.classList.remove("hidden");

    let streamStarted = false;
    let pendingStreamText = "";
    let rafPending = false;
    const flushStream = () => {
      rafPending = false;
      if (!pendingStreamText) return;
      renderSolution(pendingStreamText);
    };

    const onChunk = (partialText) => {
      if (controller.signal.aborted) return;
      if (!streamStarted) {
        streamStarted = true;
        solutionLoading.classList.add("hidden");
        solutionSection.classList.remove("hidden");
        btnStopStream.classList.remove("hidden");
      }
      pendingStreamText = partialText;
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(flushStream);
      }
    };

    try {
      let kw = extractedKeywords;
      if (count > SOFT_TOKEN_LIMIT && chkAutoKeywords.checked && !kw) {
        kw = await runKeywordExtraction(profile, text, controller.signal);
      }

      if (controller.signal.aborted) return;
      setProcessStatus("working", "Solving problem...");
      const res = await executeWithProfileFallback(
        "solver",
        profile,
        (p) => API.solveProblem(p, text, kw, controller.signal, onChunk),
        controller.signal
      );

      if (controller.signal.aborted) return;
      btnStopStream.classList.add("hidden");
      renderSolution(res.solution || "No solution returned.");
      solutionLoading.classList.add("hidden");
      solutionSection.classList.remove("hidden");
      if (res.truncated) {
        solutionTruncatedNotice.classList.remove("hidden");
        setProcessStatus("idle", "Reached output limit. Solve remaining questions separately.");
      } else {
        setProcessStatus("done", "Solved!");
      }
    } catch (err) {
      btnStopStream.classList.add("hidden");
      solutionLoading.classList.add("hidden");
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
    initCropperEvents();
    initImageInputs();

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
      ocrLoading.classList.add("hidden");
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
      solutionLoading.classList.add("hidden");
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
      solutionLoading.classList.add("hidden");
      updateTokenGuard();
      setProcessStatus("idle", "Solving stopped.");
      try {
        if (ctrl) ctrl.abort();
      } catch {}
    });

    syncUndoRedoButtons();
    updateTokenGuard();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
