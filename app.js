const NYC_BOUNDS = {
  minLat: 40.49,
  maxLat: 40.93,
  minLon: -74.28,
  maxLon: -73.68,
};

const MAP_SIZE = { width: 1400, height: 1000 };

const DEFAULT_STOPS = [
  { id: "A12", name: "Inwood-207 St", lat: 40.868072, lon: -73.919899 },
  { id: "R17", name: "Times Sq-42 St", lat: 40.755983, lon: -73.986229 },
  { id: "D17", name: "34 St-Herald Sq", lat: 40.749567, lon: -73.98795 },
  { id: "631", name: "Grand Central-42 St", lat: 40.751776, lon: -73.976848 },
  { id: "A31", name: "Fulton St", lat: 40.710374, lon: -74.007582 },
  { id: "R24", name: "Atlantic Av-Barclays Ctr", lat: 40.683666, lon: -73.97881 },
  { id: "S31", name: "St George", lat: 40.643748, lon: -74.073643 },
  { id: "Q05", name: "Coney Island-Stillwell Av", lat: 40.577422, lon: -73.981233 },
  { id: "L24", name: "8 Av", lat: 40.739777, lon: -74.002578 },
  { id: "G22", name: "Court Sq", lat: 40.746554, lon: -73.943832 },
  { id: "F09", name: "Jackson Hts-Roosevelt Av", lat: 40.746644, lon: -73.891338 },
  { id: "M01", name: "Middle Village-Metropolitan Av", lat: 40.711396, lon: -73.889601 },
  { id: "253", name: "Flushing-Main St", lat: 40.7596, lon: -73.83003 },
  { id: "N10", name: "Jamaica Center-Parsons/Archer", lat: 40.702147, lon: -73.801109 },
  { id: "H15", name: "Far Rockaway-Mott Av", lat: 40.603995, lon: -73.755405 },
];

const STORAGE_KEYS = {
  users: "subway-users",
  session: "subway-session",
  stationData: "subway-station-data",
  customStops: "subway-nyc-gtfs-stops",
};

const state = {
  activeUser: null,
  activeStation: null,
  zoom: 0.8,
  panX: 0,
  panY: 0,
  stops: [],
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
  stopsFile: document.getElementById("stops-file"),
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

function logoutUser() {
  state.activeUser = null;
  state.activeStation = null;
  localStorage.removeItem(STORAGE_KEYS.session);
  ui.authScreen.classList.remove("hidden");
  ui.noteForm.classList.add("hidden");
  ui.photoForm.classList.add("hidden");
  ui.noteList.innerHTML = "";
  ui.photoGrid.innerHTML = "";
  ui.stationTitle.textContent = "Select a station";
  ui.stationSubtitle.textContent = "Click a stop marker to view and save notes.";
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

function projectToMap(lat, lon) {
  const x = ((lon - NYC_BOUNDS.minLon) / (NYC_BOUNDS.maxLon - NYC_BOUNDS.minLon)) * MAP_SIZE.width;
  const y = ((NYC_BOUNDS.maxLat - lat) / (NYC_BOUNDS.maxLat - NYC_BOUNDS.minLat)) * MAP_SIZE.height;
  return { x, y };
}

function parseStopsTxt(content) {
  const rows = content.split(/\r?\n/).filter(Boolean);
  if (rows.length < 2) {
    return [];
  }

  const headers = rows[0].split(",").map((v) => v.trim());
  const getIndex = (name) => headers.findIndex((h) => h === name);

  const stopIdIdx = getIndex("stop_id");
  const stopNameIdx = getIndex("stop_name");
  const latIdx = getIndex("stop_lat");
  const lonIdx = getIndex("stop_lon");
  const locationTypeIdx = getIndex("location_type");

  if ([stopIdIdx, stopNameIdx, latIdx, lonIdx].some((idx) => idx < 0)) {
    return [];
  }

  const stops = [];
  const seenIds = new Set();

  for (let i = 1; i < rows.length; i += 1) {
    const cols = rows[i].match(/(".*?"|[^",\s]+|(?<=,)(?=,))/g);
    if (!cols || cols.length < headers.length) {
      continue;
    }

    const stopId = cols[stopIdIdx]?.replaceAll('"', "");
    const stopName = cols[stopNameIdx]?.replaceAll('"', "");
    const lat = Number(cols[latIdx]);
    const lon = Number(cols[lonIdx]);
    const locationType = Number(cols[locationTypeIdx] ?? 0);

    if (!stopId || !stopName || Number.isNaN(lat) || Number.isNaN(lon)) {
      continue;
    }

    if (locationType === 1) {
      continue;
    }

    if (seenIds.has(stopId)) {
      continue;
    }

    seenIds.add(stopId);
    stops.push({ id: stopId, name: stopName, lat, lon });
  }

  return stops;
}

function drawStops() {
  ui.map.innerHTML = "";

  state.stops.forEach((stop) => {
    const { x, y } = projectToMap(stop.lat, stop.lon);

    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.classList.add("station");
    group.dataset.station = stop.id;

    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", String(x));
    circle.setAttribute("cy", String(y));
    circle.setAttribute("r", "6");

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.classList.add("station-label");
    label.textContent = stop.name;
    label.setAttribute("x", String(x + 8));
    label.setAttribute("y", String(y + 4));

    group.append(circle, label);
    group.addEventListener("click", () => selectStation(stop.id));
    ui.map.append(group);
  });

  ui.stationCount.textContent = `Loaded stations: ${state.stops.length}`;
}

function refreshStationDisplay() {
  if (!state.activeStation) {
    return;
  }

  const station = state.stops.find((s) => s.id === state.activeStation);
  const stationState = currentStationState();

  ui.stationTitle.textContent = station?.name ?? state.activeStation;
  ui.stationSubtitle.textContent = `${stationState.notes.length} notes • ${stationState.photos.length} photos`;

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

function selectStation(stationId) {
  state.activeStation = stationId;

  document.querySelectorAll(".station").forEach((node) => {
    node.classList.toggle("active", node.dataset.station === stationId);
  });

  ui.noteForm.classList.remove("hidden");
  ui.photoForm.classList.remove("hidden");
  refreshStationDisplay();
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

function setupStopsUpload() {
  ui.stopsFile.addEventListener("change", async () => {
    const file = ui.stopsFile.files[0];
    if (!file) {
      return;
    }

    const content = await file.text();
    const parsed = parseStopsTxt(content);

    if (parsed.length === 0) {
      ui.stationCount.textContent = "Could not parse stops.txt. Make sure GTFS columns are present.";
      return;
    }

    state.stops = parsed;
    writeJson(STORAGE_KEYS.customStops, parsed);
    drawStops();

    ui.stationTitle.textContent = "Select a station";
    ui.stationSubtitle.textContent = "All uploaded stops are interactive.";
    ui.noteForm.classList.add("hidden");
    ui.photoForm.classList.add("hidden");
  });
}

function initializeStops() {
  const persisted = readJson(STORAGE_KEYS.customStops, null);
  state.stops = Array.isArray(persisted) && persisted.length > 0 ? persisted : DEFAULT_STOPS;
  drawStops();
}

function initialize() {
  handleAuth();
  setupNotesAndPhotos();
  setupPanAndZoom();
  setupStopsUpload();
  initializeStops();
  setCanvasTransform();

  const sessionUser = localStorage.getItem(STORAGE_KEYS.session);
  if (sessionUser && findUser(sessionUser)) {
    startSession(sessionUser);
  }
}

initialize();
