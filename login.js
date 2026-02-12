const STORAGE_KEYS = {
  users: "subway-users",
  session: "subway-session",
};

const ui = {
  loginForm: document.getElementById("login-form"),
  registerBtn: document.getElementById("register-btn"),
  username: document.getElementById("username"),
  password: document.getElementById("password"),
  message: document.getElementById("auth-message"),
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

  localStorage.setItem(STORAGE_KEYS.session, username);
  return true;
}

ui.loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const username = ui.username.value.trim();
  const password = ui.password.value;

  if (loginUser(username, password)) {
    window.location.href = "index.html";
    return;
  }

  ui.message.textContent = "Invalid username or password.";
});

ui.registerBtn.addEventListener("click", () => {
  const username = ui.username.value.trim();
  const password = ui.password.value;

  if (!username || !password) {
    ui.message.textContent = "Enter username and password first.";
    return;
  }

  const result = registerUser(username, password);
  ui.message.textContent = result.message;
});

const sessionUser = localStorage.getItem(STORAGE_KEYS.session);
if (sessionUser && findUser(sessionUser)) {
  window.location.href = "index.html";
}
