const API_URL = typeof CONFIG !== 'undefined' ? CONFIG.API_URL : '';
const CACHE_PREFIX = 'organizador_kanban_cache_v1_';

let currentUser = JSON.parse(sessionStorage.getItem('currentUser')) || null;
let jobs = [];
let tasks = [];
let currentFilter = 'ALL';
let highlightedTaskId = null;
let highlightedTaskIds = new Set();
let prevColumnCounts = { pendiente: 0, proceso: 0, finalizado: 0 };

// Referencias Login & Registro
const loginScreen = document.getElementById('loginScreen');
const tabLoginBtn = document.getElementById('tabLoginBtn');
const tabRegisterBtn = document.getElementById('tabRegisterBtn');

const loginForm = document.getElementById('loginForm');
const loginUser = document.getElementById('loginUser');
const loginPass = document.getElementById('loginPass');
const loginSubmitBtn = document.getElementById('loginSubmitBtn');

const registerForm = document.getElementById('registerForm');
const regName = document.getElementById('regName');
const regUser = document.getElementById('regUser');
const regPass = document.getElementById('regPass');
const registerSubmitBtn = document.getElementById('registerSubmitBtn');

// Referencias App Principal
const appContainer = document.getElementById('appContainer');
const profilePill = document.getElementById('profilePill');
const logoutBtn = document.getElementById('logoutBtn');
const syncStatusBar = document.getElementById('syncStatusBar');
const syncStatusText = document.getElementById('syncStatusText');
const clearFinishedBtn = document.getElementById('clearFinishedBtn');

// Referencias Menú, Acordeones & Controles
const menuToggleBtn = document.getElementById('menuToggleBtn');
const controlsDrawer = document.getElementById('controlsDrawer');
const activeFilterBadge = document.getElementById('activeFilterBadge');

const toggleJobsAccordion = document.getElementById('toggleJobsAccordion');
const jobsAccordionBody = document.getElementById('jobsAccordionBody');
const toggleTaskAccordion = document.getElementById('toggleTaskAccordion');
const taskAccordionBody = document.getElementById('taskAccordionBody');

const newJobInput = document.getElementById('newJobInput');
const addJobBtn = document.getElementById('addJobBtn');
const jobTabs = document.getElementById('jobTabs');
const taskJobSelect = document.getElementById('taskJobSelect');
const taskTitle = document.getElementById('taskTitle');
const taskType = document.getElementById('taskType');
const taskStars = document.getElementById('taskStars');
const taskAmount = document.getElementById('taskAmount');
const addTaskBtn = document.getElementById('addTaskBtn');

// Referencias Modal & Toasts
const customModal = document.getElementById('customModal');
const modalTitle = document.getElementById('modalTitle');
const modalMessage = document.getElementById('modalMessage');
const modalInput = document.getElementById('modalInput');
const modalCancelBtn = document.getElementById('modalCancelBtn');
const modalConfirmBtn = document.getElementById('modalConfirmBtn');
const toastContainer = document.getElementById('toastContainer');

// ================= RETROALIMENTACIÓN HÁPTICA, CARGA Y CACHÉ =================

function hapticTick(ms = 12) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch (err) {
    // Ignorar en navegadores o dispositivos sin soporte
  }
}

function setButtonBusy(btn, busy, loadingHtml = '') {
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.originalHtml) {
      btn.dataset.originalHtml = btn.innerHTML;
    }
    btn.disabled = true;
    btn.classList.add('is-busy');
    if (loadingHtml) {
      btn.innerHTML = loadingHtml;
    }
  } else {
    btn.disabled = false;
    btn.classList.remove('is-busy');
    if (btn.dataset.originalHtml) {
      btn.innerHTML = btn.dataset.originalHtml;
      delete btn.dataset.originalHtml;
    }
  }
}

function getTaskAgeBadge(task) {
  if (!task || task.status === 'finalizado') return '';
  const createdMs = Number(task.id);
  if (!Number.isFinite(createdMs) || createdMs <= 0) return '';

  const diffMs = Math.max(0, Date.now() - createdMs);
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  let label = 'Hoy';
  let toneClass = '';

  if (days === 1) {
    label = 'Ayer';
  } else if (days >= 2 && days <= 4) {
    label = `Hace ${days} días`;
    toneClass = ' is-stale';
  } else if (days >= 5) {
    label = `Hace ${days} días`;
    toneClass = ' is-old';
  }

  return `<div class="card-age${toneClass}"><i class="bi bi-clock-history"></i> <span>${label}</span></div>`;
}

function getUserCacheKey(usuario) {
  return `${CACHE_PREFIX}${String(usuario || 'default').toLowerCase()}`;
}

function saveUserCache() {
  if (!currentUser || !currentUser.usuario) return;
  try {
    localStorage.setItem(
      getUserCacheKey(currentUser.usuario),
      JSON.stringify({
        updatedAt: Date.now(),
        jobs,
        tasks
      })
    );
  } catch (err) {
    // Si localStorage está bloqueado o lleno, continuamos sin interrumpir
  }
}

function loadUserCache(usuario) {
  if (!usuario) return null;
  try {
    const raw = localStorage.getItem(getUserCacheKey(usuario));
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function setSyncStatus(state, customText) {
  if (!syncStatusBar || !syncStatusText) return;

  syncStatusBar.classList.remove('is-syncing', 'is-saved', 'is-offline');

  if (!navigator.onLine) {
    syncStatusBar.classList.add('is-offline');
    syncStatusText.textContent = customText || 'Sin conexión';
    return;
  }

  if (state === 'syncing') {
    syncStatusBar.classList.add('is-syncing');
    syncStatusText.textContent = customText || 'Sincronizando...';
  } else if (state === 'saved') {
    syncStatusBar.classList.add('is-saved');
    syncStatusText.textContent = customText || 'Guardado';
  } else if (state === 'offline') {
    syncStatusBar.classList.add('is-offline');
    syncStatusText.textContent = customText || 'Sin conexión';
  } else {
    syncStatusText.textContent = customText || 'Listo';
  }
}

window.addEventListener('online', () => {
  setSyncStatus('saved', 'Conexión restablecida');
  if (currentUser) refreshAllData();
});

window.addEventListener('offline', () => {
  setSyncStatus('offline', 'Sin conexión');
});

function renderBoardSkeletons(cardsPerColumn = 2) {
  const listIds = ['list-pendiente', 'list-proceso', 'list-finalizado'];
  listIds.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = `
      <div class="skeleton-list" aria-label="Cargando pendientes">
        ${Array.from({ length: cardsPerColumn }, () => '<div class="skeleton-card"></div>').join('')}
      </div>
    `;
  });
}

function openQuickAddTask() {
  toggleMenu(true);
  setAccordionState(toggleJobsAccordion, jobsAccordionBody, false);
  setAccordionState(toggleTaskAccordion, taskAccordionBody, true);
  setTimeout(() => {
    if (jobs.length === 0) {
      setAccordionState(toggleJobsAccordion, jobsAccordionBody, true);
      newJobInput.focus();
    } else {
      taskTitle.focus();
    }
  }, 80);
}

// ================= API GOOGLE SHEETS =================

async function apiRequest(payload) {
  if (!API_URL || API_URL.includes('TU_ID_AQUI')) {
    throw new Error('Configura primero tu URL en config.js');
  }

  if (!navigator.onLine) {
    setSyncStatus('offline', 'Sin conexión');
    throw new Error('Sin conexión a internet');
  }

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || 'Error en Google Sheets');
  }
  return data;
}

// ================= AUTENTICACIÓN (LOGIN Y REGISTRO) =================

function switchAuthMode(mode) {
  const isLogin = mode === 'login';
  tabLoginBtn.classList.toggle('active', isLogin);
  tabRegisterBtn.classList.toggle('active', !isLogin);
  loginForm.style.display = isLogin ? 'flex' : 'none';
  registerForm.style.display = isLogin ? 'none' : 'flex';
  resetPasswordVisibility();
}

tabLoginBtn.addEventListener('click', () => switchAuthMode('login'));
tabRegisterBtn.addEventListener('click', () => switchAuthMode('register'));

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const usuario = loginUser.value.trim();
  const password = loginPass.value.trim();

  if (!usuario || !password) {
    return showToast('Ingresa usuario y contraseña', 'error');
  }

  setButtonBusy(loginSubmitBtn, true, '<i class="bi bi-arrow-repeat bi-spin"></i> Validando...');

  try {
    const data = await apiRequest({
      action: 'login',
      usuario,
      password
    });

    currentUser = data.perfil;
    sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
    loginPass.value = '';
    resetPasswordVisibility();
    await showApp();
    showToast(`Bienvenido, ${currentUser.nombre}`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(loginSubmitBtn, false);
  }
});

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nombre = regName.value.trim();
  const usuario = regUser.value.trim();
  const password = regPass.value.trim();

  if (!usuario || !password) {
    return showToast('Completa usuario y contraseña', 'error');
  }

  setButtonBusy(registerSubmitBtn, true, '<i class="bi bi-arrow-repeat bi-spin"></i> Registrando...');

  try {
    const data = await apiRequest({
      action: 'register',
      nombre,
      usuario,
      password
    });

    currentUser = data.perfil;
    sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
    regName.value = '';
    regUser.value = '';
    regPass.value = '';
    switchAuthMode('login');
    await showApp();
    showToast(`¡Perfil creado! Bienvenido, ${currentUser.nombre}`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(registerSubmitBtn, false);
  }
});

logoutBtn.addEventListener('click', () => {
  currentUser = null;
  jobs = [];
  tasks = [];
  currentFilter = 'ALL';
  prevColumnCounts = { pendiente: 0, proceso: 0, finalizado: 0 };
  sessionStorage.removeItem('currentUser');
  resetPasswordVisibility();
  toggleMenu(false);
  appContainer.style.display = 'none';
  loginScreen.style.display = 'flex';
  showToast('Sesión cerrada', 'info');
});

async function showApp() {
  loginScreen.style.display = 'none';
  appContainer.style.display = 'block';
  profilePill.innerHTML = `<i class="bi bi-person-circle"></i> ${currentUser.nombre}`;
  resetAccordionsDefault();
  await refreshAllData();
}

async function refreshAllData() {
  const cached = loadUserCache(currentUser.usuario);

  if (cached) {
    jobs = Array.isArray(cached.jobs) ? cached.jobs : [];
    tasks = Array.isArray(cached.tasks) ? cached.tasks : [];
    if (currentFilter !== 'ALL' && !jobs.includes(currentFilter)) {
      currentFilter = 'ALL';
    }
    renderJobs();
    renderTasks();
  } else {
    renderBoardSkeletons(2);
  }

  setSyncStatus('syncing', 'Sincronizando...');

  try {
    const data = await apiRequest({
      action: 'getAll',
      usuario: currentUser.usuario
    });
    jobs = data.jobs || [];
    tasks = data.tasks || [];
    if (currentFilter !== 'ALL' && !jobs.includes(currentFilter)) {
      currentFilter = 'ALL';
    }
    saveUserCache();
    renderJobs();
    renderTasks();
    setSyncStatus('saved', 'Guardado');
  } catch (err) {
    if (!navigator.onLine) {
      setSyncStatus('offline', cached ? 'Sin conexión (caché)' : 'Sin conexión');
    } else {
      setSyncStatus('offline', 'Error al sincronizar');
    }
    if (!cached) {
      renderJobs();
      renderTasks();
    }
    showToast(err.message, 'error');
  }
}

document.querySelectorAll('.toggle-pass-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;

    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';

    const icon = btn.querySelector('i');
    if (icon) {
      icon.className = show ? 'bi bi-eye-slash' : 'bi bi-eye';
    }
    btn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
  });
});

function resetPasswordVisibility() {
  document.querySelectorAll('.toggle-pass-btn').forEach((btn) => {
    const input = document.getElementById(btn.dataset.target);
    if (input) input.type = 'password';
    const icon = btn.querySelector('i');
    if (icon) icon.className = 'bi bi-eye';
  });
}

// ================= ACORDEONES Y MENÚ HAMBURGUESA =================

function setAccordionState(btn, body, isOpen) {
  btn.classList.toggle('open', isOpen);
  body.classList.toggle('open', isOpen);
  btn.setAttribute('aria-expanded', isOpen);
}

function resetAccordionsDefault() {
  setAccordionState(toggleJobsAccordion, jobsAccordionBody, false);
  setAccordionState(toggleTaskAccordion, taskAccordionBody, true);
}

toggleJobsAccordion.addEventListener('click', () => {
  const nextState = !jobsAccordionBody.classList.contains('open');
  setAccordionState(toggleJobsAccordion, jobsAccordionBody, nextState);
});

toggleTaskAccordion.addEventListener('click', () => {
  const nextState = !taskAccordionBody.classList.contains('open');
  setAccordionState(toggleTaskAccordion, taskAccordionBody, nextState);
});

function toggleMenu(forceState) {
  const isOpen = typeof forceState === 'boolean'
    ? forceState
    : !controlsDrawer.classList.contains('open');

  controlsDrawer.classList.toggle('open', isOpen);
  menuToggleBtn.classList.toggle('open', isOpen);
  menuToggleBtn.setAttribute('aria-expanded', isOpen);
  menuToggleBtn.innerHTML = isOpen
    ? '<i class="bi bi-x-lg"></i> <span>Cerrar</span>'
    : '<i class="bi bi-list"></i> <span>Opciones</span>';

  if (isOpen) {
    resetAccordionsDefault();
  }
}

menuToggleBtn.addEventListener('click', () => toggleMenu());

// ================= AVISOS Y MODALES =================

function showToast(message, type = 'info', undoConfig = null) {
  const iconMap = {
    success: 'bi-check-circle-fill',
    error: 'bi-exclamation-triangle-fill',
    info: 'bi-info-circle-fill'
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const icon = document.createElement('i');
  icon.className = `bi ${iconMap[type] || iconMap.info}`;

  const textSpan = document.createElement('span');
  textSpan.textContent = message;

  toast.appendChild(icon);
  toast.appendChild(textSpan);

  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 250);
  };

  const duration = undoConfig && typeof undoConfig.onUndo === 'function' ? 5200 : 3000;
  const timer = setTimeout(dismiss, duration);

  if (undoConfig && typeof undoConfig.onUndo === 'function') {
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'toast-undo-btn';
    undoBtn.textContent = undoConfig.label || 'Deshacer';
    undoBtn.onclick = async (e) => {
      e.stopPropagation();
      clearTimeout(timer);
      undoBtn.disabled = true;
      await undoConfig.onUndo();
      dismiss();
    };
    toast.appendChild(undoBtn);
  }

  toastContainer.appendChild(toast);
}

function openModal({ title, message, showInput = false, defaultValue = '', confirmText = 'Aceptar', isDanger = false }) {
  return new Promise((resolve) => {
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    modalConfirmBtn.innerHTML = `<i class="bi ${isDanger ? 'bi-trash3-fill' : 'bi-check-lg'}"></i> ${confirmText}`;
    modalConfirmBtn.className = isDanger ? 'btn-danger' : 'btn-primary';

    if (showInput) {
      modalInput.style.display = 'block';
      modalInput.value = defaultValue;
    } else {
      modalInput.style.display = 'none';
      modalInput.value = '';
    }

    customModal.classList.add('show');
    if (showInput) {
      setTimeout(() => {
        modalInput.focus();
        modalInput.select();
      }, 50);
    }

    const cleanup = (result) => {
      customModal.classList.remove('show');
      modalConfirmBtn.onclick = null;
      modalCancelBtn.onclick = null;
      modalInput.onkeydown = null;
      resolve(result);
    };

    modalConfirmBtn.onclick = () => cleanup(showInput ? modalInput.value : true);
    modalCancelBtn.onclick = () => cleanup(showInput ? null : false);

    modalInput.onkeydown = (e) => {
      if (e.key === 'Enter') cleanup(modalInput.value);
      if (e.key === 'Escape') cleanup(null);
    };
  });
}

// ================= RENDERIZADO Y FILTRO RÁPIDO =================

function renderJobs() {
  const labelText = currentFilter === 'ALL' ? 'Vista: Todos' : `Trabajo: ${currentFilter}`;
  activeFilterBadge.innerHTML = `<i class="bi bi-funnel-fill"></i> ${labelText}`;

  jobTabs.innerHTML = `<button class="tab-btn ${currentFilter === 'ALL' ? 'active' : ''}" onclick="setFilter('ALL')">Todos</button>`;
  taskJobSelect.innerHTML = '';

  jobs.forEach((job, index) => {
    const group = document.createElement('div');
    group.className = `tab-group ${currentFilter === job ? 'active' : ''}`;

    const btn = document.createElement('button');
    btn.className = 'tab-btn';
    btn.textContent = job;
    btn.onclick = () => setFilter(job);

    const editBtn = document.createElement('button');
    editBtn.className = 'tab-mini-btn tab-edit-btn';
    editBtn.title = 'Editar trabajo';
    editBtn.innerHTML = '<i class="bi bi-pencil-square"></i>';
    editBtn.onclick = (e) => {
      e.stopPropagation();
      editJob(index);
    };

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'tab-mini-btn tab-delete-btn';
    deleteBtn.title = 'Eliminar trabajo';
    deleteBtn.innerHTML = '<i class="bi bi-trash3"></i>';
    deleteBtn.onclick = (e) => {
      e.stopPropagation();
      deleteJob(index);
    };

    group.appendChild(btn);
    group.appendChild(editBtn);
    group.appendChild(deleteBtn);
    jobTabs.appendChild(group);

    const option = document.createElement('option');
    option.value = job;
    option.textContent = job;
    taskJobSelect.appendChild(option);
  });

  if (currentFilter !== 'ALL' && jobs.includes(currentFilter)) {
    taskJobSelect.value = currentFilter;
  }

  addTaskBtn.disabled = jobs.length === 0;
}

function setFilter(filter) {
  currentFilter = filter;
  renderJobs();
  renderTasks();
  toggleMenu(false);
}

function cycleJobFilter() {
  if (jobs.length === 0) {
    currentFilter = 'ALL';
    renderJobs();
    renderTasks();
    return;
  }

  if (currentFilter === 'ALL') {
    currentFilter = jobs[0];
  } else {
    const idx = jobs.indexOf(currentFilter);
    currentFilter = (idx === -1 || idx === jobs.length - 1) ? 'ALL' : jobs[idx + 1];
  }

  renderJobs();
  renderTasks();
}

activeFilterBadge.addEventListener('click', cycleJobFilter);

// ================= CRUD TRABAJOS =================

addJobBtn.addEventListener('click', async () => {
  const name = newJobInput.value.trim();
  if (!name) return showToast('Escribe el nombre del trabajo', 'error');
  if (jobs.includes(name)) return showToast('Ese trabajo ya existe', 'error');

  setSyncStatus('syncing', 'Sincronizando...');
  setButtonBusy(addJobBtn, true, '<i class="bi bi-arrow-repeat bi-spin"></i> Creando...');
  try {
    await apiRequest({
      action: 'addJob',
      usuario: currentUser.usuario,
      nombre_trabajo: name
    });
    jobs.push(name);
    newJobInput.value = '';
    saveUserCache();
    renderJobs();
    renderTasks();
    hapticTick(10);
    setSyncStatus('saved', 'Guardado');
    showToast(`Trabajo "${name}" guardado`, 'success');
  } catch (err) {
    setSyncStatus('offline', navigator.onLine ? 'Error al guardar' : 'Sin conexión');
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(addJobBtn, false);
  }
});

async function editJob(index) {
  const oldName = jobs[index];
  const newName = await openModal({
    title: 'Editar trabajo',
    message: 'Escribe el nuevo nombre para este trabajo o proyecto:',
    showInput: true,
    defaultValue: oldName,
    confirmText: 'Guardar'
  });

  if (newName === null) return;
  const trimmed = newName.trim();
  if (!trimmed) return showToast('El nombre no puede estar vacío', 'error');
  if (trimmed !== oldName && jobs.includes(trimmed)) {
    return showToast('Ya existe un trabajo con ese nombre', 'error');
  }

  setSyncStatus('syncing', 'Sincronizando...');
  try {
    await apiRequest({
      action: 'editJob',
      usuario: currentUser.usuario,
      oldName,
      newName: trimmed
    });
    jobs[index] = trimmed;
    tasks.forEach(t => { if (t.job === oldName) t.job = trimmed; });
    if (currentFilter === oldName) currentFilter = trimmed;
    saveUserCache();
    renderJobs();
    renderTasks();
    setSyncStatus('saved', 'Guardado');
    showToast('Nombre actualizado', 'success');
  } catch (err) {
    setSyncStatus('offline', navigator.onLine ? 'Error al guardar' : 'Sin conexión');
    showToast(err.message, 'error');
  }
}

async function deleteJob(index) {
  const jobName = jobs[index];
  const confirmDelete = await openModal({
    title: 'Eliminar trabajo',
    message: `¿Seguro que quieres eliminar "${jobName}" y todos sus pendientes asociados?`,
    confirmText: 'Sí, eliminar',
    isDanger: true
  });

  if (!confirmDelete) return;

  setSyncStatus('syncing', 'Sincronizando...');
  try {
    await apiRequest({
      action: 'deleteJob',
      usuario: currentUser.usuario,
      nombre_trabajo: jobName
    });
    jobs.splice(index, 1);
    tasks = tasks.filter(t => t.job !== jobName);
    if (currentFilter === jobName) currentFilter = 'ALL';
    saveUserCache();
    renderJobs();
    renderTasks();
    setSyncStatus('saved', 'Guardado');
    showToast(`"${jobName}" eliminado`, 'info');
  } catch (err) {
    setSyncStatus('offline', navigator.onLine ? 'Error al guardar' : 'Sin conexión');
    showToast(err.message, 'error');
  }
}

// ================= ESTRELLAS DE IMPORTANCIA =================

function normalizeStars(rawStars) {
  const n = Number(rawStars);
  if (n === 1 || n === 2 || n === 3) return n;
  return 2;
}

function getStarsHtml(taskId, rawStars) {
  const level = normalizeStars(rawStars);
  const labels = {
    1: 'Menos importante (toca para cambiar)',
    2: 'Medio importante (toca para cambiar)',
    3: 'Urgente (toca para cambiar)'
  };

  const icons = [1, 2, 3]
    .map((n) => `<i class="bi ${n <= level ? 'bi-star-fill star-on' : 'bi-star star-off'}"></i>`)
    .join('');

  return `<button type="button" class="stars-badge stars-${level}" onclick="cycleTaskStars(${taskId})" title="${labels[level]}" aria-label="${labels[level]}">${icons}</button>`;
}

async function cycleTaskStars(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  const prevStars = normalizeStars(task.stars);
  const nextStars = prevStars >= 3 ? 1 : prevStars + 1;
  task.stars = nextStars;
  highlightedTaskId = id;
  hapticTick(12);
  renderTasks();
  setSyncStatus('syncing', 'Sincronizando...');

  try {
    await apiRequest({
      action: 'updateTaskStars',
      usuario: currentUser.usuario,
      id,
      stars: nextStars
    });
    saveUserCache();
    setSyncStatus('saved', 'Guardado');
  } catch (err) {
    task.stars = prevStars;
    renderTasks();
    setSyncStatus('offline', navigator.onLine ? 'Error al guardar' : 'Sin conexión');
    showToast(err.message, 'error');
  }
}

// ================= CRUD PENDIENTES =================

addTaskBtn.addEventListener('click', async () => {
  if (jobs.length === 0) return showToast('Primero crea al menos un trabajo', 'error');
  const title = taskTitle.value.trim();
  if (!title) return showToast('Escribe una descripción para el pendiente', 'error');

  const newTask = {
    id: Date.now(),
    job: taskJobSelect.value,
    title,
    type: taskType.value,
    stars: taskStars ? normalizeStars(taskStars.value) : 2,
    amount: taskAmount.value ? parseFloat(taskAmount.value) : null,
    status: 'pendiente'
  };

  setSyncStatus('syncing', 'Sincronizando...');
  setButtonBusy(addTaskBtn, true, '<i class="bi bi-arrow-repeat bi-spin"></i> Guardando...');
  try {
    await apiRequest({
      action: 'addTask',
      usuario: currentUser.usuario,
      task: newTask
    });
    tasks.push(newTask);
    highlightedTaskId = newTask.id;
    taskTitle.value = '';
    taskAmount.value = '';
    if (taskStars) taskStars.value = '2';
    saveUserCache();
    renderTasks();
    toggleMenu(false);
    hapticTick(14);
    setSyncStatus('saved', 'Guardado');
    showToast('Pendiente guardado', 'success');
  } catch (err) {
    setSyncStatus('offline', navigator.onLine ? 'Error al guardar' : 'Sin conexión');
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(addTaskBtn, false);
  }
});

async function moveTask(id, newStatus) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  const prevStatus = task.status;
  task.status = newStatus;
  highlightedTaskId = id;
  if (newStatus === 'finalizado') {
    hapticTick(15);
  } else {
    hapticTick(10);
  }
  renderTasks();
  setSyncStatus('syncing', 'Sincronizando...');

  try {
    await apiRequest({
      action: 'moveTask',
      usuario: currentUser.usuario,
      id,
      status: newStatus
    });
    saveUserCache();
    setSyncStatus('saved', 'Guardado');
  } catch (err) {
    task.status = prevStatus;
    renderTasks();
    setSyncStatus('offline', navigator.onLine ? 'Error al guardar' : 'Sin conexión');
    showToast(err.message, 'error');
  }
}

async function restoreTasksToRemote(restoredList) {
  if (!Array.isArray(restoredList) || restoredList.length === 0) return;

  const existingIds = new Set(tasks.map(t => Number(t.id)));
  const toAdd = restoredList.filter(t => !existingIds.has(Number(t.id)));
  if (toAdd.length === 0) return;

  tasks = [...tasks, ...toAdd];
  highlightedTaskIds = new Set(toAdd.map(t => Number(t.id)));
  saveUserCache();
  renderTasks();
  hapticTick(12);
  setSyncStatus('syncing', 'Restaurando...');

  try {
    await apiRequest({
      action: 'restoreTasks',
      usuario: currentUser.usuario,
      tasks: toAdd
    });
    setSyncStatus('saved', 'Guardado');
    showToast('Pendiente restaurado', 'success');
  } catch (err) {
    setSyncStatus('offline', navigator.onLine ? 'Error al restaurar' : 'Sin conexión');
    showToast(err.message, 'error');
  }
}

async function deleteTask(id) {
  const backupTask = tasks.find(t => Number(t.id) === Number(id));
  if (!backupTask) return;

  const confirmDelete = await openModal({
    title: 'Eliminar pendiente',
    message: '¿Deseas eliminar este pendiente de la lista?',
    confirmText: 'Eliminar',
    isDanger: true
  });

  if (!confirmDelete) return;

  const snapshot = { ...backupTask };
  setSyncStatus('syncing', 'Sincronizando...');
  try {
    await apiRequest({
      action: 'deleteTask',
      usuario: currentUser.usuario,
      id
    });
    tasks = tasks.filter(t => Number(t.id) !== Number(id));
    saveUserCache();
    renderTasks();
    setSyncStatus('saved', 'Guardado');
    showToast('Pendiente eliminado', 'info', {
      label: 'Deshacer',
      onUndo: () => restoreTasksToRemote([snapshot])
    });
  } catch (err) {
    setSyncStatus('offline', navigator.onLine ? 'Error al guardar' : 'Sin conexión');
    showToast(err.message, 'error');
  }
}

if (clearFinishedBtn) {
  clearFinishedBtn.addEventListener('click', async () => {
    const targets = tasks.filter(
      t => t.status === 'finalizado' && (currentFilter === 'ALL' || t.job === currentFilter)
    );
    if (targets.length === 0) return;

    const scopeLabel = currentFilter === 'ALL' ? 'todos los trabajos' : `el trabajo "${currentFilter}"`;
    const confirmed = await openModal({
      title: 'Limpiar finalizados',
      message: `¿Borrar ${targets.length} pendiente(s) finalizados de ${scopeLabel}?`,
      confirmText: 'Limpiar',
      isDanger: true
    });

    if (!confirmed) return;

    const snapshotList = targets.map(t => ({ ...t }));
    const targetIds = targets.map(t => t.id);
    setSyncStatus('syncing', 'Sincronizando...');
    setButtonBusy(clearFinishedBtn, true, '<i class="bi bi-arrow-repeat bi-spin"></i> <span>Limpiando...</span>');
    try {
      await apiRequest({
        action: 'clearFinishedTasks',
        usuario: currentUser.usuario,
        job: currentFilter === 'ALL' ? null : currentFilter,
        ids: targetIds
      });
      tasks = tasks.filter(t => !targetIds.includes(t.id));
      saveUserCache();
      renderTasks();
      hapticTick(14);
      setSyncStatus('saved', 'Guardado');
      showToast(`${targetIds.length} pendiente(s) limpiados`, 'info', {
        label: 'Deshacer',
        onUndo: () => restoreTasksToRemote(snapshotList)
      });
    } catch (err) {
      setSyncStatus('offline', navigator.onLine ? 'Error al guardar' : 'Sin conexión');
      showToast(err.message, 'error');
    } finally {
      setButtonBusy(clearFinishedBtn, false);
    }
  });
}

function updateColumnCounters(counts) {
  ['pendiente', 'proceso', 'finalizado'].forEach((statusKey) => {
    const el = document.getElementById(`count-${statusKey}`);
    if (!el) return;
    const nextVal = counts[statusKey] || 0;
    const prevVal = prevColumnCounts[statusKey] || 0;
    el.textContent = String(nextVal);
    if (nextVal !== prevVal) {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    }
    prevColumnCounts[statusKey] = nextVal;
  });

  if (clearFinishedBtn) {
    clearFinishedBtn.disabled = (counts.finalizado || 0) === 0;
  }
}

function renderTasks() {
  const lists = {
    pendiente: document.getElementById('list-pendiente'),
    proceso: document.getElementById('list-proceso'),
    finalizado: document.getElementById('list-finalizado')
  };

  Object.values(lists).forEach(list => list.innerHTML = '');

  const filteredTasks = (currentFilter === 'ALL'
    ? [...tasks]
    : tasks.filter(t => t.job === currentFilter)
  ).sort((a, b) => normalizeStars(b.stars) - normalizeStars(a.stars));

  const counts = { pendiente: 0, proceso: 0, finalizado: 0 };

  filteredTasks.forEach((task) => {
    const colKey = lists[task.status] ? task.status : 'pendiente';
    const cardIndex = counts[colKey];
    counts[colKey] += 1;

    const starsLevel = normalizeStars(task.stars);
    const isHighlighted = highlightedTaskId === task.id || highlightedTaskIds.has(Number(task.id));
    const card = document.createElement('div');
    card.className = `card ${task.type.toLowerCase()} stars-${starsLevel} card-enter${isHighlighted ? ' card-highlight' : ''}`;
    card.style.setProperty('--card-index', String(cardIndex));

    const badgeIcon = task.type === 'Pago'
      ? '<i class="bi bi-cash-coin"></i>'
      : '<i class="bi bi-list-task"></i>';

    let moveButtons = '';
    if (task.status === 'pendiente') {
      moveButtons = `
        <button class="btn-move" onclick="moveTask(${task.id}, 'proceso')">
          <i class="bi bi-arrow-right-circle-fill"></i> A Proceso
        </button>`;
    } else if (task.status === 'proceso') {
      moveButtons = `
        <button class="btn-move" onclick="moveTask(${task.id}, 'pendiente')">
          <i class="bi bi-arrow-left-circle"></i> Pendiente
        </button>
        <button class="btn-move btn-move-finish" onclick="moveTask(${task.id}, 'finalizado')">
          <i class="bi bi-check2-all"></i> Finalizar
        </button>
      `;
    } else if (task.status === 'finalizado') {
      moveButtons = `
        <button class="btn-move" onclick="moveTask(${task.id}, 'proceso')">
          <i class="bi bi-arrow-counterclockwise"></i> Reabrir
        </button>`;
    }

    card.innerHTML = `
      <div class="card-header">
        <span>${task.job}</span>
        <div class="card-meta-badges">
          ${getStarsHtml(task.id, starsLevel)}
          <span class="badge ${task.type.toLowerCase()}">${badgeIcon} ${task.type}</span>
        </div>
      </div>
      <div class="card-title">${task.title}</div>
      ${task.amount !== null && task.amount !== undefined ? `<div class="card-amount"><i class="bi bi-wallet2"></i> Monto: $${Number(task.amount).toFixed(2)}</div>` : ''}
      ${getTaskAgeBadge(task)}
      <div class="card-actions">
        <div>${moveButtons}</div>
        <button class="btn-delete" title="Eliminar pendiente" onclick="deleteTask(${task.id})">
          <i class="bi bi-trash3-fill"></i>
        </button>
      </div>
    `;

    lists[colKey].appendChild(card);
  });

  highlightedTaskId = null;
  highlightedTaskIds.clear();

  updateColumnCounters(counts);

  // Estados vacíos por columna
  const emptyConfig = {
    pendiente: {
      icon: 'bi-inbox',
      title: jobs.length === 0 ? 'Crea tu primer trabajo' : 'Sin pendientes nuevos',
      text: jobs.length === 0
        ? 'Abre Opciones > Trabajos para registrar un proyecto.'
        : 'Todo está al día en esta columna.',
      showAction: true,
      actionLabel: jobs.length === 0 ? 'Crear trabajo' : 'Agregar pendiente'
    },
    proceso: {
      icon: 'bi-gear',
      title: 'Nada en proceso',
      text: 'Mueve un pendiente aquí cuando empieces a trabajarlo.',
      showAction: false
    },
    finalizado: {
      icon: 'bi-check2-circle',
      title: 'Aún sin finalizados',
      text: 'Aquí aparecerán tus pendientes completados.',
      showAction: false
    }
  };

  Object.entries(lists).forEach(([statusKey, listEl]) => {
    if (listEl && listEl.children.length === 0) {
      const cfg = emptyConfig[statusKey];
      listEl.innerHTML = `
        <div class="empty-state">
          <i class="bi ${cfg.icon}"></i>
          <h3>${cfg.title}</h3>
          <p>${cfg.text}</p>
          ${cfg.showAction ? `<button type="button" class="btn-compact" onclick="openQuickAddTask()"><i class="bi bi-plus-lg"></i> ${cfg.actionLabel}</button>` : ''}
        </div>
      `;
    }
  });
}

// Restaurar sesión si ya inició sesión en esta pestaña
if (currentUser) {
  showApp();
}