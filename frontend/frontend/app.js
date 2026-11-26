/* ===================================================
   SISTEMA DE FRONTEND PARA BACKEND SPRING BOOT
   Modo Simulador (localStorage) + Modo API Real (fetch)
   =================================================== */
"use strict";

const DEFAULT_API_URL = "http://localhost:8080";
const LS = {
  token: "jwt_token",
  user: "jwt_user",
  mode: "app_mode",
  api: "api_base_url",
  productos: "mock_productos",
  ventas: "mock_ventas"
};
const MAX_LOG_CHARS = 30000;

/* ---------- Estado global ---------- */
const state = {
  demo: true,
  token: "",
  user: "",
  apiBase: DEFAULT_API_URL,
  productos: [],
  ventas: []
};

/* ---------- Datos de ejemplo del simulador ---------- */
const SEED_PRODUCTOS = [
  { id: 1, nombre: "Computadora HP", marca: "HP", stock: 15, precioCompra: 800000, precioVenta: 1200000 },
  { id: 2, nombre: "Monitor Samsung 24", marca: "Samsung", stock: 8, precioCompra: 400000, precioVenta: 650000 }
];
const SEED_VENTAS = [
  { id: 1, documentoCliente: 1097105988, nombreCompleto: "Joaquín Pérez", total: 1200000 }
];

/* ---------- Utilidades ---------- */
const $ = (id) => document.getElementById(id);

const store = {
  get(key, fallback = "") {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* almacenamiento no disponible */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch { /* noop */ }
  },
  getJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  },
  setJSON(key, value) {
    this.set(key, JSON.stringify(value));
  }
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

const moneyFmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
function money(n) {
  const num = Number(n);
  return "$" + moneyFmt.format(Number.isFinite(num) ? num : 0);
}

function normalizeUrl(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function toList(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.content)) return data.content;
  if (data && Array.isArray(data.data)) return data.data;
  return [];
}

function toast(message, type = "info", ms = 3800) {
  const box = $("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function setBusy(button, busy, busyText) {
  if (!button) return;
  if (busy) {
    button.dataset.label = button.textContent;
    button.disabled = true;
    if (busyText) button.textContent = busyText;
  } else {
    button.disabled = false;
    if (button.dataset.label) button.textContent = button.dataset.label;
  }
}

/* Validación manual: marca el campo y avisa */
function requireField(input, ok, message) {
  input.classList.toggle("invalid", !ok);
  if (!ok) {
    toast(message, "warning");
    input.focus();
  }
  return ok;
}

/* ---------- Consola HTTP ---------- */
function logConsole(msg, data) {
  const el = $("consoleLog");
  const time = new Date().toLocaleTimeString();
  let text = `[${time}] ${msg}`;
  if (data !== undefined && data !== null) {
    try { text += "\n" + JSON.stringify(data, null, 2); } catch { text += "\n" + String(data); }
  }
  const next = text + "\n\n" + el.textContent;
  el.textContent = next.length > MAX_LOG_CHARS ? next.slice(0, MAX_LOG_CHARS) + "\n…" : next;
}

/* ---------- Cliente HTTP (modo API real) ---------- */
class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, { body, auth = true } = {}) {
  const url = `${state.apiBase}${path}`;
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && state.token) headers.Authorization = `Bearer ${state.token}`;

  logConsole(`${method} ${url} (REAL)`, body);

  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    logConsole("ERROR DE RED: no hubo respuesta del servidor");
    throw new ApiError("No se pudo conectar con el servidor. Verifique que esté encendido, la URL y que CORS esté habilitado.", 0);
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  logConsole(`← ${res.status} ${res.statusText}`.trim(), data);

  if (!res.ok) {
    if (res.status === 401) handleUnauthorized();
    const detail = data && typeof data === "object" ? (data.message || data.error) : (typeof data === "string" ? data : "");
    const base = {
      400: "Solicitud inválida",
      401: "Sesión no válida o expirada",
      403: "No tiene permisos para esta operación",
      404: "Recurso no encontrado",
      500: "Error interno del servidor"
    }[res.status] || `Error ${res.status}`;
    throw new ApiError(detail ? `${base}: ${detail}` : base, res.status);
  }
  return data;
}

function handleUnauthorized() {
  clearSession();
  goToTab("tab-auth");
}

/* Exige token solo en modo API real */
function ensureAuth() {
  if (state.demo || state.token) return true;
  toast("Inicie sesión primero para usar la API real.", "warning");
  goToTab("tab-auth");
  return false;
}

/* ---------- Capa de datos (simulador / real) ---------- */
function persistMock() {
  store.setJSON(LS.productos, state.productos);
  store.setJSON(LS.ventas, state.ventas);
}

function nextId(list) {
  return list.length ? Math.max(...list.map((x) => Number(x.id) || 0)) + 1 : 1;
}

const Productos = {
  async list() {
    if (state.demo) {
      logConsole("GET /api/producto (SIMULADO)", state.productos);
      return state.productos;
    }
    return toList(await request("GET", "/api/producto"));
  },
  async save(id, payload) {
    if (state.demo) {
      if (id) {
        const idx = state.productos.findIndex((p) => String(p.id) === String(id));
        if (idx === -1) throw new ApiError("El producto ya no existe.", 404);
        state.productos[idx] = { id: Number(id), ...payload };
        logConsole(`PUT /api/producto/${id} (SIMULADO)`, payload);
      } else {
        state.productos.push({ id: nextId(state.productos), ...payload });
        logConsole("POST /api/producto (SIMULADO)", payload);
      }
      persistMock();
      return;
    }
    if (id) await request("PUT", `/api/producto/${encodeURIComponent(id)}`, { body: payload });
    else await request("POST", "/api/producto", { body: payload });
  },
  async remove(id) {
    if (state.demo) {
      state.productos = state.productos.filter((p) => String(p.id) !== String(id));
      persistMock();
      logConsole(`DELETE /api/producto/${id} (SIMULADO)`);
      return;
    }
    await request("DELETE", `/api/producto/${encodeURIComponent(id)}`);
  }
};

const Ventas = {
  async list() {
    if (state.demo) {
      logConsole("GET /api/venta (SIMULADO)", state.ventas);
      return state.ventas;
    }
    return toList(await request("GET", "/api/venta"));
  },
  async create(payload) {
    if (state.demo) {
      state.ventas.push({ id: nextId(state.ventas), ...payload });
      persistMock();
      logConsole("POST /api/venta (SIMULADO)", payload);
      return;
    }
    await request("POST", "/api/venta", { body: payload });
  }
};

/* ---------- Inicio ---------- */
document.addEventListener("DOMContentLoaded", () => {
  state.token = store.get(LS.token, "");
  state.user = store.get(LS.user, "");
  state.apiBase = normalizeUrl(store.get(LS.api, DEFAULT_API_URL)) || DEFAULT_API_URL;
  state.demo = store.get(LS.mode, "demo") !== "real";
  state.productos = store.getJSON(LS.productos, null) || structuredCloneSafe(SEED_PRODUCTOS);
  state.ventas = store.getJSON(LS.ventas, null) || structuredCloneSafe(SEED_VENTAS);

  $("apiUrlInput").value = state.apiBase;

  initTabs();
  initModeSwitch();
  initAuthEvents();
  initServerConfig();
  initProductoEvents();
  initVentaEvents();
  $("btnClearConsole").addEventListener("click", () => {
    $("consoleLog").textContent = "// Consola limpia.";
  });

  updateModeUI();
  updateSessionUI();
  loadAll();
});

function structuredCloneSafe(obj) {
  return JSON.parse(JSON.stringify(obj));
}

async function loadAll() {
  await Promise.all([renderProductos(), renderVentas()]);
}

/* ---------- Navegación por tabs ---------- */
function goToTab(tabId) {
  document.querySelectorAll(".nav-item").forEach((i) => {
    i.classList.toggle("active", i.dataset.tab === tabId);
  });
  document.querySelectorAll(".tab-content").forEach((c) => {
    c.classList.toggle("active", c.id === tabId);
  });
}

function initTabs() {
  document.querySelectorAll(".nav-item").forEach((item) => {
    item.addEventListener("click", () => goToTab(item.dataset.tab));
  });
}

/* ---------- Modo simulador / API real ---------- */
function updateModeUI() {
  const status = $("modeStatus");
  const btn = $("btnToggleMode");
  if (state.demo) {
    status.textContent = "Modo Simulador";
    status.className = "badge badge-demo";
    btn.textContent = "Cambiar a API Real";
  } else {
    status.textContent = `API Real (${state.apiBase.replace(/^https?:\/\//, "")})`;
    status.className = "badge badge-real";
    btn.textContent = "Cambiar a Simulador";
  }
}

function initModeSwitch() {
  $("btnToggleMode").addEventListener("click", async () => {
    state.demo = !state.demo;
    store.set(LS.mode, state.demo ? "demo" : "real");
    updateModeUI();
    resetProductoForm();
    logConsole(state.demo
      ? "SYSTEM: modo SIMULADOR activado."
      : `SYSTEM: modo API REAL activado -> ${state.apiBase}`);
    toast(state.demo ? "Modo simulador activado" : "Modo API real activado", "info");
    if (!state.demo && !state.token) goToTab("tab-auth");
    await loadAll();
  });
}

function initServerConfig() {
  $("btnSaveApiUrl").addEventListener("click", () => {
    const input = $("apiUrlInput");
    const value = normalizeUrl(input.value);
    let valid = false;
    try { valid = /^https?:$/.test(new URL(value).protocol); } catch { valid = false; }
    if (!requireField(input, valid, "Ingrese una URL válida (ej: http://localhost:8080).")) return;
    state.apiBase = value;
    input.value = value;
    store.set(LS.api, value);
    updateModeUI();
    logConsole(`SYSTEM: URL base actualizada -> ${value}`);
    toast("URL de la API guardada", "success");
  });

  $("btnPing").addEventListener("click", async () => {
    const btn = $("btnPing");
    const base = normalizeUrl($("apiUrlInput").value) || state.apiBase;
    setBusy(btn, true, "Probando...");
    logConsole(`PING ${base}`);
    try {
      const res = await fetch(base, { method: "GET" });
      logConsole(`PING OK: el servidor respondió HTTP ${res.status}`);
      toast(`Servidor accesible (HTTP ${res.status})`, "success");
    } catch {
      logConsole("PING FALLÓ: sin respuesta (apagado, URL incorrecta o CORS)");
      toast("No se pudo contactar al servidor.", "error");
    } finally {
      setBusy(btn, false);
    }
  });
}

/* ---------- Autenticación JWT ---------- */
function updateSessionUI() {
  $("tokenDisplay").value = state.token || "";
  const pill = $("userPill");
  const text = $("userStatusText");
  if (state.token) {
    pill.classList.add("authenticated");
    text.textContent = state.user ? `${state.user} (JWT OK)` : "Autenticado (JWT OK)";
  } else {
    pill.classList.remove("authenticated");
    text.textContent = "No autenticado";
  }
}

function setSession(token, user) {
  state.token = token;
  state.user = user || "";
  store.set(LS.token, token);
  store.set(LS.user, state.user);
  updateSessionUI();
}

function clearSession() {
  state.token = "";
  state.user = "";
  store.remove(LS.token);
  store.remove(LS.user);
  updateSessionUI();
}

function extractToken(data) {
  if (typeof data === "string") return data.trim();
  if (data && typeof data === "object") {
    return data.token || data.jwt || data.accessToken || data.access_token || "";
  }
  return "";
}

function initAuthEvents() {
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const userEl = $("loginUser");
    const passEl = $("loginPass");
    const user = userEl.value.trim();
    const pass = passEl.value;
    if (!requireField(userEl, !!user, "Ingrese el usuario.")) return;
    if (!requireField(passEl, !!pass, "Ingrese la contraseña.")) return;

    const submitBtn = e.submitter || $("loginForm").querySelector("button[type=submit]");
    const payload = { username: user, password: pass };
    setBusy(submitBtn, true, "Ingresando...");

    try {
      if (state.demo) {
        logConsole("POST /auth/login (SIMULADO)", { username: user, password: "****" });
        if (user === "admin" && pass === "1234") {
          const token = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZG1pbiJ9.FAKE_SPRING_BOOT_JWT_TOKEN";
          setSession(token, user);
          logConsole("LOGIN EXITOSO (SIMULADO)", { token });
          toast("Sesión iniciada (simulador)", "success");
        } else {
          logConsole("ERROR 400: credenciales inválidas (SIMULADO)");
          toast("Credenciales inválidas. Por defecto: admin / 1234", "error");
        }
      } else {
        const data = await request("POST", "/auth/login", { body: payload, auth: false });
        const token = extractToken(data);
        if (!token) throw new ApiError("El servidor respondió sin token JWT.", 200);
        setSession(token, user);
        toast("Sesión iniciada", "success");
        await loadAll();
      }
    } catch (err) {
      if (err.status === 400 || err.status === 401 || err.status === 403) {
        toast("Credenciales inválidas.", "error");
      } else {
        toast(err.message, "error");
      }
    } finally {
      setBusy(submitBtn, false);
    }
  });

  $("btnClearToken").addEventListener("click", async () => {
    clearSession();
    logConsole("Sesión cerrada, token eliminado.");
    toast("Sesión cerrada", "info");
    if (!state.demo) await loadAll();
  });

  $("btnCopyToken").addEventListener("click", async () => {
    if (!state.token) { toast("No hay token para copiar.", "warning"); return; }
    try {
      await navigator.clipboard.writeText(state.token);
      toast("Token copiado al portapapeles", "success");
    } catch {
      $("tokenDisplay").select();
      toast("Seleccionado; presione Ctrl+C para copiar.", "info");
    }
  });
}

/* ---------- Productos ---------- */
function initProductoEvents() {
  $("productoForm").addEventListener("submit", onSubmitProducto);
  $("btnResetProducto").addEventListener("click", resetProductoForm);
  $("btnRefreshProductos").addEventListener("click", renderProductos);
  $("prodSearch").addEventListener("input", drawProductos);

  $("productosTableBody").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.action === "edit") editProducto(id);
    if (btn.dataset.action === "delete") deleteProducto(id);
  });

  ["prodNombre", "prodMarca", "prodStock", "prodPrecioCompra", "prodPrecioVenta"].forEach((id) => {
    $(id).addEventListener("input", (ev) => ev.target.classList.remove("invalid"));
  });
}

async function onSubmitProducto(e) {
  e.preventDefault();
  if (!ensureAuth()) return;

  const nombreEl = $("prodNombre");
  const marcaEl = $("prodMarca");
  const stockEl = $("prodStock");
  const compraEl = $("prodPrecioCompra");
  const ventaEl = $("prodPrecioVenta");

  const nombre = nombreEl.value.trim();
  const marca = marcaEl.value.trim();
  const stock = Number(stockEl.value);
  const precioCompra = Number(compraEl.value);
  const precioVenta = Number(ventaEl.value);

  if (!requireField(nombreEl, !!nombre, "El nombre es obligatorio.")) return;
  if (!requireField(marcaEl, !!marca, "La marca es obligatoria.")) return;
  if (!requireField(stockEl, stockEl.value !== "" && Number.isInteger(stock) && stock >= 0, "El stock debe ser un entero mayor o igual a 0.")) return;
  if (!requireField(compraEl, compraEl.value !== "" && precioCompra >= 0, "El precio de compra debe ser mayor o igual a 0.")) return;
  if (!requireField(ventaEl, ventaEl.value !== "" && precioVenta >= 0, "El precio de venta debe ser mayor o igual a 0.")) return;

  if (precioVenta < precioCompra && !confirm("El precio de venta es menor al de compra (pérdida por unidad). ¿Guardar de todas formas?")) {
    return;
  }

  const id = $("prodId").value;
  const payload = { nombre, marca, stock, precioCompra, precioVenta };
  const btn = $("btnGuardarProducto");
  setBusy(btn, true, "Guardando...");
  try {
    await Productos.save(id, payload);
    toast(id ? "Producto actualizado" : "Producto creado", "success");
    resetProductoForm();
    await renderProductos();
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setBusy(btn, false);
  }
}

function resetProductoForm() {
  $("productoForm").reset();
  $("prodId").value = "";
  $("prodFormTitle").textContent = "Nuevo Producto";
  document.querySelectorAll("#productoForm .invalid").forEach((el) => el.classList.remove("invalid"));
}

function editProducto(id) {
  const p = state.productos.find((item) => String(item.id) === String(id));
  if (!p) { toast("No se encontró el producto. Actualice la lista.", "warning"); return; }
  $("prodId").value = p.id;
  $("prodNombre").value = p.nombre ?? "";
  $("prodMarca").value = p.marca ?? "";
  $("prodStock").value = p.stock ?? 0;
  $("prodPrecioCompra").value = p.precioCompra ?? 0;
  $("prodPrecioVenta").value = p.precioVenta ?? 0;
  $("prodFormTitle").textContent = `Editar Producto #${p.id}`;
  $("prodNombre").focus();
}

async function deleteProducto(id) {
  if (!ensureAuth()) return;
  const p = state.productos.find((item) => String(item.id) === String(id));
  const label = p ? `"${p.nombre}" (ID ${id})` : `ID ${id}`;
  if (!confirm(`¿Eliminar el producto ${label}?`)) return;
  try {
    await Productos.remove(id);
    if (String($("prodId").value) === String(id)) resetProductoForm();
    toast("Producto eliminado", "success");
    await renderProductos();
  } catch (err) {
    toast(err.message, "error");
  }
}

/* Carga datos y dibuja */
async function renderProductos() {
  const tbody = $("productosTableBody");
  if (!state.demo && !state.token) {
    state.productos = [];
    drawProductos("Inicie sesión para consultar los productos de la API.");
    return;
  }
  tbody.innerHTML = `<tr class="empty-row"><td colspan="7">Cargando…</td></tr>`;
  try {
    state.productos = await Productos.list();
  } catch (err) {
    state.productos = [];
    toast(err.message, "error");
    drawProductos("No se pudo cargar la lista de productos.");
    return;
  }
  drawProductos();
}

/* Solo dibuja (aplica búsqueda); el argumento string es un mensaje de vacío */
function drawProductos(emptyMessage) {
  const tbody = $("productosTableBody");
  const term = $("prodSearch").value.trim().toLowerCase();
  const customMsg = typeof emptyMessage === "string" ? emptyMessage : "";

  const list = state.productos.filter((p) =>
    !term || `${p.nombre} ${p.marca}`.toLowerCase().includes(term)
  );

  if (!list.length) {
    const msg = customMsg || (term ? "Sin resultados para la búsqueda." : "No hay productos registrados.");
    tbody.innerHTML = `<tr class="empty-row"><td colspan="7">${escapeHtml(msg)}</td></tr>`;
  } else {
    tbody.innerHTML = list.map((p) => {
      const stock = Number(p.stock) || 0;
      const cls = stock === 0 ? "stock-zero" : stock <= 5 ? "stock-low" : "";
      return `
        <tr>
          <td>${escapeHtml(p.id)}</td>
          <td><strong>${escapeHtml(p.nombre)}</strong></td>
          <td>${escapeHtml(p.marca)}</td>
          <td>${money(p.precioCompra)}</td>
          <td>${money(p.precioVenta)}</td>
          <td class="${cls}">${stock}</td>
          <td class="text-right">
            <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${escapeHtml(p.id)}">Editar</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(p.id)}">Borrar</button>
          </td>
        </tr>`;
    }).join("");
  }

  // Estadísticas (sobre todo el inventario, no solo el filtro)
  const units = state.productos.reduce((s, p) => s + (Number(p.stock) || 0), 0);
  const value = state.productos.reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.precioVenta) || 0), 0);
  $("statProductos").textContent = state.productos.length;
  $("statStock").textContent = moneyFmt.format(units);
  $("statValor").textContent = money(value);
}

/* ---------- Ventas ---------- */
function initVentaEvents() {
  $("ventaForm").addEventListener("submit", onSubmitVenta);
  $("btnRefreshVentas").addEventListener("click", renderVentas);

  ["ventaDoc", "ventaCliente", "ventaTotal"].forEach((id) => {
    $(id).addEventListener("input", (ev) => ev.target.classList.remove("invalid"));
  });
}

async function onSubmitVenta(e) {
  e.preventDefault();
  if (!ensureAuth()) return;

  const docEl = $("ventaDoc");
  const nameEl = $("ventaCliente");
  const totalEl = $("ventaTotal");

  const documentoCliente = Number(docEl.value);
  const nombreCompleto = nameEl.value.trim();
  const total = Number(totalEl.value);

  if (!requireField(docEl, docEl.value !== "" && Number.isSafeInteger(documentoCliente) && documentoCliente > 0, "Ingrese un documento válido (solo números enteros positivos).")) return;
  if (!requireField(nameEl, !!nombreCompleto, "Ingrese el nombre del cliente.")) return;
  if (!requireField(totalEl, totalEl.value !== "" && total > 0, "El total debe ser mayor a 0.")) return;

  const btn = $("btnGuardarVenta");
  setBusy(btn, true, "Registrando...");
  try {
    await Ventas.create({ documentoCliente, nombreCompleto, total });
    toast("Venta registrada", "success");
    $("ventaForm").reset();
    await renderVentas();
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setBusy(btn, false);
  }
}

async function renderVentas() {
  const tbody = $("ventasTableBody");
  if (!state.demo && !state.token) {
    state.ventas = [];
    drawVentas("Inicie sesión para consultar las ventas de la API.");
    return;
  }
  tbody.innerHTML = `<tr class="empty-row"><td colspan="4">Cargando…</td></tr>`;
  try {
    state.ventas = await Ventas.list();
  } catch (err) {
    state.ventas = [];
    toast(err.message, "error");
    drawVentas("No se pudo cargar el historial de ventas.");
    return;
  }
  drawVentas();
}

function drawVentas(emptyMessage) {
  const tbody = $("ventasTableBody");
  const sorted = [...state.ventas].sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));

  if (!sorted.length) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="4">${escapeHtml(emptyMessage || "Aún no hay ventas registradas.")}</td></tr>`;
  } else {
    tbody.innerHTML = sorted.map((v) => `
      <tr>
        <td>${escapeHtml(v.id)}</td>
        <td>${escapeHtml(v.documentoCliente)}</td>
        <td><strong>${escapeHtml(v.nombreCompleto)}</strong></td>
        <td class="text-right">${money(v.total)}</td>
      </tr>`).join("");
  }

  const count = state.ventas.length;
  const sum = state.ventas.reduce((s, v) => s + (Number(v.total) || 0), 0);
  $("statVentas").textContent = count;
  $("statTotalVentas").textContent = money(sum);
  $("statPromedio").textContent = money(count ? sum / count : 0);
}
