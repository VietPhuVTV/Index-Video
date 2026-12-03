(() => {
  "use strict";

  const STORAGE_KEY = "noi-lai-words-v1";
  const SETTINGS_KEY = "noi-lai-settings-v1";

  const els = {
    word: document.getElementById("word"),
    intensity: document.getElementById("intensity"),
    note: document.getElementById("note"),
    playChip: document.getElementById("playChip"),
    modeChip: document.getElementById("modeChip"),
    musicChip: document.getElementById("musicChip"),
    panel: document.getElementById("hostPanel"),
    backdrop: document.getElementById("panelBackdrop"),
    help: document.getElementById("helpOverlay"),
    wordList: document.getElementById("wordList"),
    modeSelect: document.getElementById("modeSelect"),
    tempoRange: document.getElementById("tempoRange"),
    tempoValue: document.getElementById("tempoValue"),
    musicToggle: document.getElementById("musicToggle"),
    newWord: document.getElementById("newWord"),
    newIntensity: document.getElementById("newIntensity"),
    newNote: document.getElementById("newNote"),
    pickSelect: document.getElementById("pickSelect"),
    btnPlay: document.getElementById("btnPlay"),
    btnStop: document.getElementById("btnStop"),
    btnPrev: document.getElementById("btnPrev"),
    btnNext: document.getElementById("btnNext"),
    btnRandom: document.getElementById("btnRandom"),
    btnAdd: document.getElementById("btnAdd"),
    btnReset: document.getElementById("btnReset"),
    btnExport: document.getElementById("btnExport"),
    btnImport: document.getElementById("btnImport"),
    importFile: document.getElementById("importFile"),
    btnTogglePanel: document.getElementById("btnTogglePanel"),
    btnHelp: document.getElementById("btnHelp"),
    btnHelpFromPanel: document.getElementById("btnHelpFromPanel"),
    btnClosePanel: document.getElementById("btnClosePanel"),
    btnCloseHelp: document.getElementById("btnCloseHelp"),
    btnFullscreen: document.getElementById("btnFullscreen"),
  };

  /** @type {{id:string,text:string,intensity:string,note?:string}[]} */
  let words = [];
  let currentIndex = 0;
  let playing = false;
  let musicOn = true;
  let mode = "random"; // random | manual
  let bpm = 140; // maps to flash tempo
  let flashTimer = null;
  let recentIds = [];

  // ---- Web Audio drum machine ----
  let audioCtx = null;
  let nextNoteTime = 0;
  let scheduleTimer = null;
  let beatCount = 0;
  const LOOKAHEAD = 25;
  const SCHEDULE_AHEAD = 0.12;

  function bpmToMs(value) {
    return Math.round(60000 / value);
  }

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playKick(time) {
    const ctx = audioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    gain.gain.setValueAtTime(0.9, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  function playSnare(time) {
    const ctx = audioCtx;
    const bufferSize = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.35, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(time);
    noise.stop(time + 0.12);
  }

  function playHat(time) {
    const ctx = audioCtx;
    const bufferSize = Math.floor(ctx.sampleRate * 0.03);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.03);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(time);
    noise.stop(time + 0.04);
  }

  function scheduleNote(beatNumber, time) {
    const step = beatNumber % 4;
    if (step === 0) playKick(time);
    if (step === 2) playSnare(time);
    if (step === 1 || step === 3) playHat(time);
  }

  function scheduler() {
    if (!audioCtx || !playing || !musicOn) return;
    const secondsPerBeat = 60.0 / bpm;
    while (nextNoteTime < audioCtx.currentTime + SCHEDULE_AHEAD) {
      scheduleNote(beatCount, nextNoteTime);
      nextNoteTime += secondsPerBeat / 2; // 8th notes
      beatCount += 1;
    }
  }

  function startMusic() {
    if (!musicOn) return;
    ensureAudio();
    beatCount = 0;
    nextNoteTime = audioCtx.currentTime + 0.05;
    if (scheduleTimer) clearInterval(scheduleTimer);
    scheduleTimer = setInterval(scheduler, LOOKAHEAD);
  }

  function stopMusic() {
    if (scheduleTimer) {
      clearInterval(scheduleTimer);
      scheduleTimer = null;
    }
  }

  // ---- Persistence ----
  function uid() {
    return "w" + Math.random().toString(36).slice(2, 10);
  }

  function loadWords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) {
          words = parsed.map((w) => ({
            id: w.id || uid(),
            text: String(w.text || "").trim(),
            intensity: ["mild", "spicy", "hot"].includes(w.intensity)
              ? w.intensity
              : "mild",
            note: w.note || "",
          })).filter((w) => w.text);
          if (words.length) return;
        }
      }
    } catch (_) {
      /* fall through */
    }
    words = (window.DEFAULT_WORDS || []).map((w) => ({ ...w }));
  }

  function saveWords() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(words));
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.bpm === "number") bpm = Math.min(220, Math.max(60, s.bpm));
      if (s.mode === "random" || s.mode === "manual") mode = s.mode;
      if (typeof s.musicOn === "boolean") musicOn = s.musicOn;
    } catch (_) {
      /* ignore */
    }
  }

  function saveSettings() {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ bpm, mode, musicOn })
    );
  }

  // ---- Word selection ----
  function setCurrent(index, { announce = true, hold = false } = {}) {
    if (!words.length) {
      currentIndex = 0;
      els.word.textContent = "— thêm từ —";
      els.word.classList.add("is-blank");
      els.intensity.textContent = "";
      els.intensity.className = "intensity";
      els.note.textContent = "";
      renderList();
      syncPickSelect();
      return;
    }
    currentIndex = ((index % words.length) + words.length) % words.length;
    const w = words[currentIndex];
    els.word.textContent = w.text;
    els.word.classList.remove("is-blank");
    els.intensity.textContent = intensityLabel(w.intensity);
    els.intensity.className = "intensity " + w.intensity;
    els.note.textContent = w.note || "";
    if (announce) {
      recentIds.push(w.id);
      if (recentIds.length > 8) recentIds.shift();
    }
    renderList();
    syncPickSelect();
    // Host pick should stay on screen for a full bar even in random play
    if (hold && playing) restartAdvanceTimer();
  }

  function barMs() {
    return bpmToMs(bpm) * 4;
  }

  function restartAdvanceTimer() {
    if (flashTimer) clearInterval(flashTimer);
    flashTimer = setInterval(() => {
      if (mode === "random") nextRandom();
    }, barMs());
  }

  function intensityLabel(v) {
    return { mild: "nhẹ", spicy: "cay", hot: "nóng" }[v] || v;
  }

  function nextRandom() {
    if (words.length <= 1) {
      setCurrent(0);
      return;
    }
    const pool = words
      .map((w, i) => ({ w, i }))
      .filter(({ w }) => !recentIds.includes(w.id));
    const choices = pool.length ? pool : words.map((w, i) => ({ w, i }));
    const pick = choices[Math.floor(Math.random() * choices.length)];
    setCurrent(pick.i);
  }

  function nextWord() {
    if (mode === "random") {
      nextRandom();
      if (playing) restartAdvanceTimer();
    } else {
      setCurrent(currentIndex + 1, { hold: true });
    }
  }

  function prevWord() {
    if (mode === "random") {
      nextRandom();
      if (playing) restartAdvanceTimer();
    } else {
      setCurrent(currentIndex - 1, { hold: true });
    }
  }

  // ---- Play / stop ----
  function applyTempoCss() {
    const ms = bpmToMs(bpm);
    document.documentElement.style.setProperty("--tempo-ms", ms + "ms");
    els.tempoRange.value = String(bpm);
    els.tempoValue.textContent = bpm + " BPM · " + ms + "ms";
  }

  function startPlay() {
    if (!words.length) return;
    playing = true;
    ensureAudio();
    els.word.classList.add("is-playing");
    document.body.classList.add("is-playing");
    els.playChip.textContent = "Đang chạy";
    els.playChip.classList.add("on");
    els.btnPlay.disabled = true;
    els.btnStop.disabled = false;
    startMusic();
    // Advance word on every 4 beats (one bar) in random; manual stays on pick
    restartAdvanceTimer();
    updateMusicChip();
  }

  function stopPlay() {
    playing = false;
    els.word.classList.remove("is-playing");
    document.body.classList.remove("is-playing");
    els.playChip.textContent = "Dừng";
    els.playChip.classList.remove("on");
    els.btnPlay.disabled = false;
    els.btnStop.disabled = true;
    stopMusic();
    if (flashTimer) {
      clearInterval(flashTimer);
      flashTimer = null;
    }
    updateMusicChip();
  }

  function togglePlay() {
    if (playing) stopPlay();
    else startPlay();
  }

  function setMode(next) {
    mode = next;
    els.modeSelect.value = mode;
    els.modeChip.textContent = mode === "random" ? "Ngẫu nhiên" : "Chọn tay";
    els.modeChip.classList.toggle("cool", mode === "manual");
    saveSettings();
    // Restart interval with same play state so bar timing stays consistent
    if (playing) {
      stopPlay();
      startPlay();
    }
  }

  function setBpm(next) {
    bpm = next;
    applyTempoCss();
    saveSettings();
    if (playing) restartAdvanceTimer();
  }

  function setMusic(on) {
    musicOn = on;
    els.musicToggle.checked = on;
    updateMusicChip();
    saveSettings();
    if (playing) {
      if (musicOn) startMusic();
      else stopMusic();
    }
  }

  function updateMusicChip() {
    els.musicChip.textContent = musicOn ? "Nhạc bật" : "Nhạc tắt";
    els.musicChip.classList.toggle("on", musicOn && playing);
  }

  // ---- Panel / help / fullscreen ----
  function openPanel(open) {
    els.panel.classList.toggle("open", open);
    els.backdrop.classList.toggle("open", open);
    document.body.classList.toggle("panel-open", open);
    document.body.classList.toggle("audience-clean", !open);
  }

  function togglePanel() {
    openPanel(!els.panel.classList.contains("open"));
  }

  function openHelp(open) {
    els.help.classList.toggle("open", open);
  }

  function toggleHelp() {
    openHelp(!els.help.classList.contains("open"));
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (_) {
      /* browser may block */
    }
  }

  // ---- List UI ----
  function renderList() {
    els.wordList.innerHTML = "";
    if (!words.length) {
      els.wordList.innerHTML =
        '<p class="meta">Chưa có từ. Thêm bên dưới hoặc khôi phục mặc định.</p>';
      return;
    }
    words.forEach((w, i) => {
      const item = document.createElement("div");
      item.className = "word-item" + (i === currentIndex ? " active" : "");
      item.dataset.id = w.id;

      const main = document.createElement("div");
      main.className = "word-item-main";
      main.innerHTML = `
        <div class="word-item-text" title="${escapeAttr(w.text)}">${escapeHtml(w.text)}</div>
        <div>
          <span class="intensity ${w.intensity}">${intensityLabel(w.intensity)}</span>
          ${w.note ? `<span class="meta"> · ${escapeHtml(w.note)}</span>` : ""}
        </div>
      `;

      const actions = document.createElement("div");
      actions.className = "word-item-actions";

      const useBtn = document.createElement("button");
      useBtn.type = "button";
      useBtn.textContent = "Dùng";
      useBtn.addEventListener("click", () => {
        setCurrent(i, { hold: true });
      });

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.textContent = "Sửa";
      editBtn.addEventListener("click", () => editWord(i));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "danger";
      delBtn.textContent = "Xóa";
      delBtn.addEventListener("click", () => removeWord(i));

      actions.append(useBtn, editBtn, delBtn);
      item.append(main, actions);
      els.wordList.appendChild(item);
    });
  }

  function syncPickSelect() {
    els.pickSelect.innerHTML = "";
    words.forEach((w, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = w.text;
      if (i === currentIndex) opt.selected = true;
      els.pickSelect.appendChild(opt);
    });
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, "&#39;");
  }

  function addWord() {
    const text = els.newWord.value.trim();
    if (!text) {
      els.newWord.focus();
      return;
    }
    words.push({
      id: uid(),
      text,
      intensity: els.newIntensity.value,
      note: els.newNote.value.trim(),
    });
    els.newWord.value = "";
    els.newNote.value = "";
    saveWords();
    setCurrent(words.length - 1, { hold: true });
  }

  function editWord(i) {
    const w = words[i];
    const text = prompt("Sửa cụm từ:", w.text);
    if (text === null) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    const intensity = prompt(
      "Cường độ (mild / spicy / hot):",
      w.intensity
    );
    const note = prompt("Ghi chú (tuỳ chọn):", w.note || "");
    w.text = trimmed;
    if (intensity && ["mild", "spicy", "hot"].includes(intensity.trim())) {
      w.intensity = intensity.trim();
    }
    if (note !== null) w.note = note.trim();
    saveWords();
    setCurrent(i);
  }

  function removeWord(i) {
    const w = words[i];
    if (!confirm(`Xóa “${w.text}”?`)) return;
    words.splice(i, 1);
    saveWords();
    setCurrent(Math.min(i, Math.max(0, words.length - 1)));
  }

  function resetWords() {
    if (!confirm("Khôi phục danh sách mặc định? (xóa chỉnh sửa đã lưu)")) return;
    words = (window.DEFAULT_WORDS || []).map((w) => ({ ...w }));
    saveWords();
    recentIds = [];
    setCurrent(0);
  }

  function exportWords() {
    const blob = new Blob([JSON.stringify(words, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "noi-lai-words.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function importWords(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error("not array");
        const next = parsed
          .map((w) => ({
            id: w.id || uid(),
            text: String(w.text || "").trim(),
            intensity: ["mild", "spicy", "hot"].includes(w.intensity)
              ? w.intensity
              : "mild",
            note: w.note || "",
          }))
          .filter((w) => w.text);
        if (!next.length) throw new Error("empty");
        words = next;
        saveWords();
        recentIds = [];
        setCurrent(0);
      } catch (_) {
        alert("File JSON không hợp lệ.");
      }
    };
    reader.readAsText(file);
  }

  // ---- Events ----
  function bind() {
    els.btnPlay.addEventListener("click", () => startPlay());
    els.btnStop.addEventListener("click", () => stopPlay());
    els.btnPrev.addEventListener("click", () => prevWord());
    els.btnNext.addEventListener("click", () => nextWord());
    els.btnRandom.addEventListener("click", () => {
      nextRandom();
      if (playing) restartAdvanceTimer();
    });
    els.btnAdd.addEventListener("click", () => addWord());
    els.btnReset.addEventListener("click", () => resetWords());
    els.btnExport.addEventListener("click", () => exportWords());
    els.btnImport.addEventListener("click", () => els.importFile.click());
    els.importFile.addEventListener("change", () => {
      const file = els.importFile.files && els.importFile.files[0];
      if (file) importWords(file);
      els.importFile.value = "";
    });
    els.btnTogglePanel.addEventListener("click", () => togglePanel());
    els.btnClosePanel.addEventListener("click", () => openPanel(false));
    els.backdrop.addEventListener("click", () => openPanel(false));
    els.btnHelp.addEventListener("click", () => toggleHelp());
    if (els.btnHelpFromPanel) {
      els.btnHelpFromPanel.addEventListener("click", () => openHelp(true));
    }
    els.btnCloseHelp.addEventListener("click", () => openHelp(false));
    els.btnFullscreen.addEventListener("click", () => toggleFullscreen());
    els.modeSelect.addEventListener("change", () => setMode(els.modeSelect.value));
    els.tempoRange.addEventListener("input", () =>
      setBpm(Number(els.tempoRange.value))
    );
    els.musicToggle.addEventListener("change", () =>
      setMusic(els.musicToggle.checked)
    );
    els.pickSelect.addEventListener("change", () => {
      setCurrent(Number(els.pickSelect.value), { hold: true });
    });
    els.newWord.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addWord();
      }
    });

    document.addEventListener("keydown", onKey);
  }

  function onKey(e) {
    const tag = (e.target && e.target.tagName) || "";
    const typing =
      tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target.isContentEditable;

    if (e.key === "Escape") {
      if (els.help.classList.contains("open")) {
        openHelp(false);
        return;
      }
      if (els.panel.classList.contains("open")) {
        openPanel(false);
        return;
      }
      if (playing) stopPlay();
      return;
    }

    if (e.key === "?" || (e.key === "h" && !typing) || (e.key === "H" && !typing)) {
      if (!typing) {
        e.preventDefault();
        toggleHelp();
      }
      return;
    }

    if (typing) return;

    switch (e.key) {
      case " ":
        e.preventDefault();
        togglePlay();
        break;
      case "ArrowRight":
        e.preventDefault();
        if (mode === "random") {
          nextRandom();
          if (playing) restartAdvanceTimer();
        } else {
          setCurrent(currentIndex + 1, { hold: true });
        }
        break;
      case "ArrowLeft":
        e.preventDefault();
        if (mode === "random") {
          nextRandom();
          if (playing) restartAdvanceTimer();
        } else {
          setCurrent(currentIndex - 1, { hold: true });
        }
        break;
      case "r":
      case "R":
        nextRandom();
        if (playing) restartAdvanceTimer();
        break;
      case "ArrowUp":
        e.preventDefault();
        setBpm(Math.min(220, bpm + 5));
        break;
      case "ArrowDown":
        e.preventDefault();
        setBpm(Math.max(60, bpm - 5));
        break;
      case "m":
      case "M":
        setMusic(!musicOn);
        break;
      case "f":
      case "F":
        toggleFullscreen();
        break;
      case "p":
      case "P":
      case "Tab":
        e.preventDefault();
        togglePanel();
        break;
      case "[":
        setBpm(Math.max(60, bpm - 5));
        break;
      case "]":
        setBpm(Math.min(220, bpm + 5));
        break;
      case "1":
        setMode("random");
        break;
      case "2":
        setMode("manual");
        break;
      default:
        break;
    }
  }

  // ---- Init ----
  function init() {
    loadSettings();
    loadWords();
    applyTempoCss();
    els.modeSelect.value = mode;
    els.musicToggle.checked = musicOn;
    els.modeChip.textContent = mode === "random" ? "Ngẫu nhiên" : "Chọn tay";
    els.modeChip.classList.toggle("cool", mode === "manual");
    updateMusicChip();
    els.btnStop.disabled = true;
    bind();
    setCurrent(0, { announce: false });
    openPanel(false);
    document.body.classList.add("audience-clean");
  }

  init();
})();
