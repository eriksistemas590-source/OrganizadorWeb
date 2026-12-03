const API_URL = typeof CONFIG !== 'undefined' ? CONFIG.API_URL : '';

let currentUser = JSON.parse(sessionStorage.getItem('currentUser')) || null;
let jobs = [];
let tasks = [];
let currentFilter = 'ALL';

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

// ================= API GOOGLE SHEETS =================

async function apiRequest(payload) {
  if (!API_URL || API_URL.includes('TU_ID_AQUI')) {
    throw new Error('Configura primero tu URL en config.js');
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

  loginSubmitBtn.disabled = true;
  loginSubmitBtn.innerHTML = '<i class="bi bi-arrow-repeat"></i> Validando...';

  try {
    const data = await apiRequest({
      action: 'login',
      usuario,
      password
    });

    currentUser = data.perfil;
    sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
    loginPass.value = '';
    await showApp();
    showToast(`Bienvenido, ${currentUser.nombre}`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.innerHTML = '<i class="bi bi-box-arrow-in-right"></i> Entrar';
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

  registerSubmitBtn.disabled = true;
  registerSubmitBtn.innerHTML = '<i class="bi bi-arrow-repeat"></i> Registrando...';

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
    registerSubmitBtn.disabled = false;
    registerSubmitBtn.innerHTML = '<i class="bi bi-person-plus-fill"></i> Crear Cuenta';
  }
});

logoutBtn.addEventListener('click', () => {
  currentUser = null;
  jobs = [];
  tasks = [];
  currentFilter = 'ALL';
  sessionStorage.removeItem('currentUser');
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
    renderJobs();
    renderTasks();
  } catch (err) {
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
  setAccordionState(toggleJobsAccordion, jobsAccordionBody, false); // Trabajos oculto por defecto
  setAccordionState(toggleTaskAccordion, taskAccordionBody, true);  // Agregar pendiente desplegado por defecto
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

function showToast(message, type = 'info') {
  const iconMap = {
    success: 'bi-check-circle-fill',
    error: 'bi-exclamation-triangle-fill',
    info: 'bi-info-circle-fill'
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="bi ${iconMap[type] || iconMap.info}"></i> <span>${message}</span>`;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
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

  try {
    await apiRequest({
      action: 'addJob',
      usuario: currentUser.usuario,
      nombre_trabajo: name
    });
    jobs.push(name);
    newJobInput.value = '';
    renderJobs();
    showToast(`Trabajo "${name}" guardado`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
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
    renderJobs();
    renderTasks();
    showToast('Nombre actualizado', 'success');
  } catch (err) {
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

  try {
    await apiRequest({
      action: 'deleteJob',
      usuario: currentUser.usuario,
      nombre_trabajo: jobName
    });
    jobs.splice(index, 1);
    tasks = tasks.filter(t => t.job !== jobName);
    if (currentFilter === jobName) currentFilter = 'ALL';
    renderJobs();
    renderTasks();
    showToast(`"${jobName}" eliminado`, 'info');
  } catch (err) {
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
    amount: taskAmount.value ? parseFloat(taskAmount.value) : null,
    status: 'pendiente'
  };

  try {
    await apiRequest({
      action: 'addTask',
      usuario: currentUser.usuario,
      task: newTask
    });
    tasks.push(newTask);
    taskTitle.value = '';
    taskAmount.value = '';
    renderTasks();
    toggleMenu(false);
    showToast('Pendiente guardado', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

async function moveTask(id, newStatus) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  const prevStatus = task.status;
  task.status = newStatus;
  renderTasks();

  try {
    await apiRequest({
      action: 'moveTask',
      usuario: currentUser.usuario,
      id,
      status: newStatus
    });
  } catch (err) {
    task.status = prevStatus;
    renderTasks();
    showToast(err.message, 'error');
  }
}

async function deleteTask(id) {
  const confirmDelete = await openModal({
    title: 'Eliminar pendiente',
    message: '¿Deseas eliminar este pendiente de la lista?',
    confirmText: 'Eliminar',
    isDanger: true
  });

  if (!confirmDelete) return;

  try {
    await apiRequest({
      action: 'deleteTask',
      usuario: currentUser.usuario,
      id
    });
    tasks = tasks.filter(t => t.id !== id);
    renderTasks();
    showToast('Pendiente eliminado', 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderTasks() {
  const lists = {
    pendiente: document.getElementById('list-pendiente'),
    proceso: document.getElementById('list-proceso'),
    finalizado: document.getElementById('list-finalizado')
  };

  Object.values(lists).forEach(list => list.innerHTML = '');

  const filteredTasks = currentFilter === 'ALL'
    ? tasks
    : tasks.filter(t => t.job === currentFilter);

  filteredTasks.forEach(task => {
    const card = document.createElement('div');
    card.className = `card ${task.type.toLowerCase()}`;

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
        <span class="badge ${task.type.toLowerCase()}">${badgeIcon} ${task.type}</span>
      </div>
      <div class="card-title">${task.title}</div>
      ${task.amount !== null && task.amount !== undefined ? `<div class="card-amount"><i class="bi bi-wallet2"></i> Monto: $${Number(task.amount).toFixed(2)}</div>` : ''}
      <div class="card-actions">
        <div>${moveButtons}</div>
        <button class="btn-delete" title="Eliminar pendiente" onclick="deleteTask(${task.id})">
          <i class="bi bi-trash3-fill"></i>
        </button>
      </div>
    `;

    lists[task.status].appendChild(card);
  });
}

// Restaurar sesión si ya inició sesión en esta pestaña
if (currentUser) {
  showApp();
}