const MAP_SIZE = { width: 1400, height: 1000 };

const STORAGE_KEYS = {
  users: "subway-users",
  session: "subway-session",
  stationData: "subway-station-data",
  manualDots: "subway-manual-dots-v2",
  legacyManualDots: "subway-manual-dots",
};

const state = {
  activeUser: null,
  activeStation: null,
  zoom: 0.8,
  panX: 0,
  panY: 0,
  addDotMode: false,
  dots: [],
};

const ui = {
  authScreen: document.getElementById("auth-screen"),
  authMessage: document.getElementById("auth-message"),
  loginForm: document.getElementById("login-form"),
  registerBtn: document.getElementById("register-btn"),
  username: document.getElementById("username"),
  password: document.getElementById("password"),
  welcome: document.getElementById("welcome"),
  logout: document.getElementById("logout"),
  map: document.getElementById("subway-map"),
  mapFrame: document.getElementById("map-frame"),
  mapCanvas: document.getElementById("map-canvas"),
  stationTitle: document.getElementById("station-title"),
  stationSubtitle: document.getElementById("station-subtitle"),
  stationCount: document.getElementById("station-count"),
  renameForm: document.getElementById("rename-form"),
  dotName: document.getElementById("dot-name"),
  deleteDot: document.getElementById("delete-dot"),
  noteForm: document.getElementById("note-form"),
  noteText: document.getElementById("note-text"),
  noteList: document.getElementById("note-list"),
  noteTemplate: document.getElementById("note-template"),
  photoForm: document.getElementById("photo-form"),
  photoInput: document.getElementById("photo-input"),
  photoGrid: document.getElementById("photo-grid"),
  zoomIn: document.getElementById("zoom-in"),
  zoomOut: document.getElementById("zoom-out"),
  resetView: document.getElementById("reset-view"),
  toggleAddDot: document.getElementById("toggle-add-dot"),
  clearDots: document.getElementById("clear-dots"),
};

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function findUser(username) {
  return readJson(STORAGE_KEYS.users, []).find((user) => user.username === username);
}

function registerUser(username, password) {
  const users = readJson(STORAGE_KEYS.users, []);
  if (users.some((u) => u.username === username)) {
    return { ok: false, message: "That username already exists." };
  }

  users.push({ username, password });
  writeJson(STORAGE_KEYS.users, users);
  return { ok: true, message: "Account created. You can now log in." };
}

function loginUser(username, password) {
  const user = findUser(username);
  if (!user || user.password !== password) {
    return false;
  }

  state.activeUser = username;
  localStorage.setItem(STORAGE_KEYS.session, username);
  return true;
}

function resetSelectionUi() {
  state.activeStation = null;
  ui.stationTitle.textContent = "Select a dot";
  ui.stationSubtitle.textContent = "Turn on Add Dot mode and click anywhere on the map.";
  ui.noteForm.classList.add("hidden");
  ui.photoForm.classList.add("hidden");
  ui.renameForm.classList.add("hidden");
  ui.deleteDot.classList.add("hidden");
  ui.noteList.innerHTML = "";
  ui.photoGrid.innerHTML = "";
  ui.dotName.value = "";
}

function logoutUser() {
  state.activeUser = null;
  localStorage.removeItem(STORAGE_KEYS.session);
  ui.authScreen.classList.remove("hidden");
  resetSelectionUi();
}

function currentStationState() {
  const allData = readJson(STORAGE_KEYS.stationData, {});
  const userData = allData[state.activeUser] ?? {};
  return userData[state.activeStation] ?? { notes: [], photos: [] };
}

function setStationState(stationId, stationState) {
  const allData = readJson(STORAGE_KEYS.stationData, {});
  allData[state.activeUser] = allData[state.activeUser] ?? {};
  allData[state.activeUser][stationId] = stationState;
  writeJson(STORAGE_KEYS.stationData, allData);
}

function clearLegacyDotsIfNeeded() {
  if (localStorage.getItem(STORAGE_KEYS.legacyManualDots)) {
    localStorage.removeItem(STORAGE_KEYS.legacyManualDots);
  }
}

function saveDots() {
  writeJson(STORAGE_KEYS.manualDots, state.dots);
}

function loadDots() {
  const persisted = readJson(STORAGE_KEYS.manualDots, []);
  state.dots = Array.isArray(persisted) ? persisted : [];
}

function drawDots() {
  ui.map.innerHTML = "";

  state.dots.forEach((dot) => {
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.classList.add("station");
    group.dataset.station = dot.id;

    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", String(dot.x));
    circle.setAttribute("cy", String(dot.y));
    circle.setAttribute("r", "7");

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.classList.add("station-label");
    label.textContent = dot.name || `Dot ${dot.id.slice(-4)}`;
    label.setAttribute("x", String(dot.x + 10));
    label.setAttribute("y", String(dot.y + 4));

    group.append(circle, label);
    group.addEventListener("click", (event) => {
      event.stopPropagation();
      selectDot(dot.id);
    });
    ui.map.append(group);
  });

  ui.stationCount.textContent = `Manual dots: ${state.dots.length}`;
}

function refreshStationDisplay() {
  if (!state.activeStation) {
    return;
  }

  const dot = state.dots.find((d) => d.id === state.activeStation);
  if (!dot) {
    resetSelectionUi();
    return;
  }

  const stationState = currentStationState();
  ui.stationTitle.textContent = dot.name || "Untitled dot";
  ui.stationSubtitle.textContent = `${stationState.notes.length} notes • ${stationState.photos.length} photos`;
  ui.dotName.value = dot.name || "";

  ui.noteList.innerHTML = "";
  stationState.notes.forEach((note, index) => {
    const clone = ui.noteTemplate.content.cloneNode(true);
    clone.querySelector(".note-content").textContent = note.text;
    clone.querySelector(".note-meta").textContent = new Date(note.createdAt).toLocaleString();
    clone.querySelector("button").addEventListener("click", () => {
      const updated = currentStationState();
      updated.notes.splice(index, 1);
      setStationState(state.activeStation, updated);
      refreshStationDisplay();
    });
    ui.noteList.append(clone);
  });

  ui.photoGrid.innerHTML = "";
  stationState.photos.forEach((photo, index) => {
    const figure = document.createElement("figure");
    const img = document.createElement("img");
    img.src = photo.data;
    img.alt = photo.name;

    const button = document.createElement("button");
    button.className = "danger";
    button.textContent = "×";
    button.title = "Delete photo";
    button.addEventListener("click", () => {
      const updated = currentStationState();
      updated.photos.splice(index, 1);
      setStationState(state.activeStation, updated);
      refreshStationDisplay();
    });

    figure.append(img, button);
    ui.photoGrid.append(figure);
  });
}

function selectDot(dotId) {
  state.activeStation = dotId;
  document.querySelectorAll(".station").forEach((node) => {
    node.classList.toggle("active", node.dataset.station === dotId);
  });

  ui.noteForm.classList.remove("hidden");
  ui.photoForm.classList.remove("hidden");
  ui.renameForm.classList.remove("hidden");
  ui.deleteDot.classList.remove("hidden");
  refreshStationDisplay();
}

function addDotAtClientPosition(clientX, clientY) {
  const frameRect = ui.mapFrame.getBoundingClientRect();
  const canvasX = (clientX - frameRect.left - state.panX) / state.zoom;
  const canvasY = (clientY - frameRect.top - state.panY) / state.zoom;

  if (canvasX < 0 || canvasX > MAP_SIZE.width || canvasY < 0 || canvasY > MAP_SIZE.height) {
    return;
  }

  const id = `dot-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  const dot = {
    id,
    x: Math.round(canvasX),
    y: Math.round(canvasY),
    name: `Dot ${state.dots.length + 1}`,
    createdAt: Date.now(),
  };

  state.dots.push(dot);
  saveDots();
  drawDots();
  selectDot(id);
}

function handleAuth() {
  ui.loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const username = ui.username.value.trim();
    const password = ui.password.value;

    if (loginUser(username, password)) {
      startSession(username);
      return;
    }

    ui.authMessage.textContent = "Invalid username or password.";
  });

  ui.registerBtn.addEventListener("click", () => {
    const username = ui.username.value.trim();
    const password = ui.password.value;

    if (!username || !password) {
      ui.authMessage.textContent = "Enter username and password first.";
      return;
    }

    const result = registerUser(username, password);
    ui.authMessage.textContent = result.message;
  });

  ui.logout.addEventListener("click", logoutUser);
}

function startSession(username) {
  state.activeUser = username;
  ui.authScreen.classList.add("hidden");
  ui.welcome.textContent = `Welcome, ${username}`;
  ui.authMessage.textContent = "";
  ui.password.value = "";
}

function setupDotTools() {
  ui.toggleAddDot.addEventListener("click", () => {
    state.addDotMode = !state.addDotMode;
    ui.toggleAddDot.textContent = `Add Dot: ${state.addDotMode ? "On" : "Off"}`;
    ui.toggleAddDot.classList.toggle("active-toggle", state.addDotMode);
  });

  ui.clearDots.addEventListener("click", () => {
    if (state.dots.length === 0) {
      return;
    }

    state.dots = [];
    saveDots();
    drawDots();
    resetSelectionUi();
  });

  ui.mapFrame.addEventListener("click", (event) => {
    if (!state.addDotMode) {
      return;
    }

    addDotAtClientPosition(event.clientX, event.clientY);
  });

  ui.renameForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!state.activeStation) {
      return;
    }

    const dot = state.dots.find((d) => d.id === state.activeStation);
    if (!dot) {
      return;
    }

    dot.name = ui.dotName.value.trim() || "Untitled dot";
    saveDots();
    drawDots();
    selectDot(dot.id);
  });

  ui.deleteDot.addEventListener("click", () => {
    if (!state.activeStation) {
      return;
    }

    state.dots = state.dots.filter((d) => d.id !== state.activeStation);
    saveDots();
    drawDots();
    resetSelectionUi();
  });
}

function setupNotesAndPhotos() {
  ui.noteForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const text = ui.noteText.value.trim();
    if (!text || !state.activeStation) {
      return;
    }

    const stationState = currentStationState();
    stationState.notes.unshift({ text, createdAt: Date.now() });
    setStationState(state.activeStation, stationState);
    ui.noteText.value = "";
    refreshStationDisplay();
  });

  ui.photoInput.addEventListener("change", async () => {
    if (!state.activeStation || ui.photoInput.files.length === 0) {
      return;
    }

    const files = [...ui.photoInput.files];
    const stationState = currentStationState();

    for (const file of files) {
      const data = await toDataUrl(file);
      stationState.photos.unshift({ name: file.name, createdAt: Date.now(), data });
    }

    setStationState(state.activeStation, stationState);
    ui.photoInput.value = "";
    refreshStationDisplay();
  });
}

function toDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function setCanvasTransform() {
  ui.mapCanvas.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
}

function setupPanAndZoom() {
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  ui.zoomIn.addEventListener("click", () => {
    state.zoom = Math.min(2.4, state.zoom + 0.15);
    setCanvasTransform();
  });

  ui.zoomOut.addEventListener("click", () => {
    state.zoom = Math.max(0.35, state.zoom - 0.15);
    setCanvasTransform();
  });

  ui.resetView.addEventListener("click", () => {
    state.zoom = 0.8;
    state.panX = 0;
    state.panY = 0;
    setCanvasTransform();
  });

  ui.mapFrame.addEventListener("mousedown", (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    ui.mapFrame.classList.add("grabbing");
  });

  window.addEventListener("mouseup", () => {
    dragging = false;
    ui.mapFrame.classList.remove("grabbing");
  });

  window.addEventListener("mousemove", (event) => {
    if (!dragging) {
      return;
    }

    state.panX += event.clientX - lastX;
    state.panY += event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    setCanvasTransform();
  });
}

function initialize() {
  handleAuth();
  setupDotTools();
  setupNotesAndPhotos();
  setupPanAndZoom();
  clearLegacyDotsIfNeeded();
  loadDots();
  drawDots();
  setCanvasTransform();

  const sessionUser = localStorage.getItem(STORAGE_KEYS.session);
  if (sessionUser && findUser(sessionUser)) {
    startSession(sessionUser);
  }
}

initialize();
