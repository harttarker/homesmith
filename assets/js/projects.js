// projects.js - Project management, storage, undo/redo

// ====== Project State ======
let projects = [];
let activeProjectId = null;
const STORAGE_KEY = 'floorplan_projects';
// ====== Project Storage ======
function loadProjectsFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      projects = data.projects || [];
      activeProjectId = data.activeId || null;
      return true;
    }
  } catch (e) { console.warn('加载项目失败', e); }
  return false;
}

function getStorageUsage() {
  var total = 0;
  for (var i = 0; i < localStorage.length; i++) {
    var key = localStorage.key(i);
    total += key.length + (localStorage.getItem(key) || '').length;
  }
  return total * 2; // UTF-16 bytes
}

function checkStorageCapacity() {
  var used = getStorageUsage();
  var limitMB = 5; // most browsers: 5-10MB
  var usedMB = (used / 1024 / 1024).toFixed(2);
  var pct = (used / (limitMB * 1024 * 1024)) * 100;
  return { used: used, usedMB: usedMB, limitMB: limitMB, pct: pct };
}

function saveProjectsToStorage() {
  var cap = checkStorageCapacity();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ activeId: activeProjectId, projects }));
    updateStorageStatus();
  } catch (e) {
    console.warn('保存项目失败', e);
    if (e.name === 'QuotaExceededError' || e === 22) {
      showModal(t('project.title'), t('storage.quotaWarn'), [
        {text: t('project.deleteConfirm'), cls: 'btn-warn', action: function() { hideModal(); }},
        {text: t('project.export'), cls: '', action: function() { hideModal(); }}
      ]);
    }
  }
  // Warn when storage > 90% full
  if (cap.pct > 90 && !window._storageWarned) {
    window._storageWarned = true;
    setTimeout(function() {
      showModal(t('project.title'), t('storage.warn'), [
        {text: '知道了', cls: 'btn-primary', action: function() { hideModal(); }}
      ]);
    }, 500);
  }
}

function updateStorageStatus() {
  var cap = checkStorageCapacity();
  var el = document.getElementById('statusStorage');
  if (!el) return;
  el.textContent = '存储: ' + cap.usedMB + '/' + cap.limitMB + 'MB';
  el.style.color = cap.pct > 80 ? '#e74c3c' : '#666';
  el.title = cap.pct > 80 ? t('storage.warn') : '';
}

function getCurrentProject() {
  return projects.find(p => p.id === activeProjectId) || null;
}

function saveCurrentProject() {
  const proj = getCurrentProject();
  if (!proj) return;
  proj.shapes = JSON.parse(JSON.stringify(shapes));
  proj.zoomLevel = zoomLevel;
  proj.panX = panX;
  proj.panY = panY;
  proj.scaleValue = getScaleValue();
  proj.gridSize = getGridSize();
  proj.nextId = nextId;
  proj.modifiedAt = new Date().toISOString();
  saveProjectsToStorage();
}

function restoreProject(proj) {
  shapes = JSON.parse(JSON.stringify(proj.shapes || []));
  zoomLevel = proj.zoomLevel || 1;
  panX = proj.panX || 0;
  panY = proj.panY || 0;
  nextId = proj.nextId || 1;
  document.getElementById('scaleValue').value = proj.scaleValue || 0.5;
  document.getElementById('gridSize').value = proj.gridSize || 20;
  document.getElementById('zoomLevel').textContent = Math.round(zoomLevel * 100) + '%';
  updatePixelsPerMeter();
}

function switchProject(id) {
  if (id === activeProjectId) return;
  saveCurrentProject();
  activeProjectId = id;
  saveProjectsToStorage();
  const proj = getCurrentProject();
  if (proj) {
    restoreProject(proj);
    selectedIds.clear();
    undoStack = []; redoStack = [];
    updateUndoRedoButtons();
    render();
    updatePropsPanel();
  }
  updateProjectUI();
}

function createProject(name) {
  const id = 'p' + Date.now();
  const now = new Date().toISOString();
  const proj = {
    id, name,
    shapes: [],
    zoomLevel: 1, panX: 0, panY: 0,
    scaleValue: 0.5, gridSize: 20,
    nextId: 1,
    createdAt: now,
    modifiedAt: now
  };
  projects.push(proj);
  saveProjectsToStorage();
  switchProject(id);
}

function deleteProject(id) {
  const idx = projects.findIndex(p => p.id === id);
  if (idx < 0) return;
  if (projects.length <= 1) return; // 最后一个不能删
  projects.splice(idx, 1);
  if (activeProjectId === id) {
    activeProjectId = projects[0].id;
    restoreProject(projects[0]);
    selectedIds.clear();
    undoStack = []; redoStack = [];
    updateUndoRedoButtons();
    render();
    updatePropsPanel();
  }
  saveProjectsToStorage();
  updateProjectUI();
}

function exportProject() {
  const proj = getCurrentProject();
  if (!proj) return;
  saveCurrentProject();
  const data = JSON.parse(JSON.stringify(proj));
  delete data.id;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = (proj.name || '项目') + '.json';
  a.click();
  URL.revokeObjectURL(url);
}

function importProject(file) {
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.shapes || !Array.isArray(data.shapes)) {
        alert('无效的项目文件：缺少 shapes 数据');
        return;
      }
      const name = data.name || '导入的项目';
      const id = 'p' + Date.now();
      const now = new Date().toISOString();
      const proj = {
        id, name,
        shapes: data.shapes || [],
        zoomLevel: data.zoomLevel || 1,
        panX: data.panX || 0,
        panY: data.panY || 0,
        scaleValue: data.scaleValue || 0.5,
        gridSize: data.gridSize || 20,
        nextId: data.nextId || 1,
        createdAt: now,
        modifiedAt: now
      };
      projects.push(proj);
      saveProjectsToStorage();
      switchProject(id);
    } catch (err) {
      alert('解析项目文件失败：' + err.message);
    }
  };
  reader.readAsText(file);
}

document.getElementById('btnExportProject').addEventListener('click', exportProject);
document.getElementById('btnImportProject').addEventListener('click', () => {
  document.getElementById('importFileInput').click();
});
document.getElementById('importFileInput').addEventListener('change', function() {
  if (this.files && this.files[0]) {
    importProject(this.files[0]);
    this.value = '';
  }
});

function updateProjectUI() {
  const list = document.getElementById('projectList');
  list.innerHTML = projects.map(p => {
    const count = (p.shapes || []).length;
    const active = p.id === activeProjectId ? ' active' : '';
    return `<div class="project-item${active}" data-proj-id="${p.id}" title="${p.name} — ${count}个图形">
      <span class="proj-dot"></span>
      <span class="proj-name">${escapeHtml(p.name)}</span>
      <span class="proj-count">${count}</span>
    </div>`;
  }).join('');
  // 点击切换项目
  list.querySelectorAll('.project-item').forEach(item => {
    item.addEventListener('click', () => {
      const id = item.dataset.projId;
      if (id !== activeProjectId) switchProject(id);
    });
    item.addEventListener('contextmenu', e => {
      e.preventDefault();
      showProjectContextMenu(e, item.dataset.projId);
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// 项目右键菜单
let projContextMenu = null;
function showProjectContextMenu(e, projId) {
  hideProjContextMenu();
  const proj = projects.find(p => p.id === projId);
  if (!proj) return;
  const isActive = projId === activeProjectId;
  const isLast = projects.length <= 1;

  var locale = currentLang === 'zh' ? 'zh-CN' : 'en-US';
  var items = [];
  if (!isActive) {
    items.push({ label: t('proj.switchTo'), action: () => switchProject(projId) });
  }
  items.push({ label: t('proj.details'), action: () => {
    var count = (proj.shapes || []).length;
    var created = proj.createdAt ? new Date(proj.createdAt).toLocaleString(locale) : t('proj.unknownTime');
    var modified = proj.modifiedAt ? new Date(proj.modifiedAt).toLocaleString(locale) : t('proj.unknownTime');
    var content = t('proj.detailsContent')
      .replace('{name}', escapeHtml(proj.name))
      .replace('{count}', count)
      .replace('{created}', created)
      .replace('{modified}', modified);
    showModal(t('proj.detailsTitle'), content,
      [{ text: t('modal.ok'), cls: '', action: () => {} }]
    );
  }});
  items.push({ label: t('proj.rename'), action: () => {
    showPromptModal(t('modal.rename'), t('modal.rename'), proj.name, function(name) {
      proj.name = name;
      proj.modifiedAt = new Date().toISOString();
      saveProjectsToStorage();
      updateProjectUI();
    });
  }});
  items.push({ label: 'sep' });
  items.push({ label: t('proj.exportProject'), action: () => {
    var prevActive = activeProjectId;
    if (!isActive) switchProject(projId);
    exportProject();
    if (!isActive) switchProject(prevActive);
  }});
  items.push({ label: t('proj.importProject'), action: () => {
    document.getElementById('importFileInput').click();
  }});
  items.push({ label: 'sep' });
  items.push({ label: t('proj.delete'), action: () => {
    if (isLast) return;
    var confirmMsg = t('proj.deleteConfirm').replace('{name}', proj.name);
    showModal(t('proj.deleteTitle'), confirmMsg, [
      { text: t('proj.cancel'), cls: '', action: () => {} },
      { text: t('proj.deleteBtn'), cls: 'btn-danger', action: () => deleteProject(projId) }
    ]);
  }, disabled: isLast });

  projContextMenu = document.createElement('div');
  projContextMenu.className = 'context-menu';
  items.forEach(item => {
    if (item.label === 'sep') {
      const sep = document.createElement('div');
      sep.className = 'menu-sep';
      projContextMenu.appendChild(sep);
    } else {
      const el = document.createElement('div');
      el.className = 'menu-item' + (item.disabled ? ' disabled' : '');
      el.textContent = item.label;
      if (!item.disabled) el.addEventListener('click', () => { item.action(); hideProjContextMenu(); });
      projContextMenu.appendChild(el);
    }
  });
  document.body.appendChild(projContextMenu);
  const r = projContextMenu.getBoundingClientRect();
  let mx = e.clientX, my = e.clientY;
  if (mx + r.width > window.innerWidth) mx = window.innerWidth - r.width - 8;
  if (my + r.height > window.innerHeight) my = window.innerHeight - r.height - 8;
  projContextMenu.style.left = mx + 'px';
  projContextMenu.style.top = my + 'px';
}
function hideProjContextMenu() {
  if (projContextMenu) { projContextMenu.remove(); projContextMenu = null; }
}
document.addEventListener('click', e => { if (projContextMenu && !projContextMenu.contains(e.target)) hideProjContextMenu(); });

// 新建项目
document.getElementById('btnNewProject').addEventListener('click', (e) => {
  showPromptModal(t('modal.newProject'), t('modal.newProject'), t('modal.defaultName'), function(name) {
    createProject(name);
  }, e.currentTarget);
});

// ====== Undo/Redo ======
let undoStack = [];
let redoStack = [];
function saveState() {
  undoStack.push(JSON.stringify(shapes));
  redoStack = [];
  if (undoStack.length > 50) undoStack.shift();
  updateUndoRedoButtons();
  // 自动保存到当前项目
  saveCurrentProject();
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(shapes));
  shapes = JSON.parse(undoStack.pop());
  selectedIds.clear();
  updatePropsPanel();
  render();
  updateUndoRedoButtons();
  saveCurrentProject();
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(shapes));
  shapes = JSON.parse(redoStack.pop());
  selectedIds.clear();
  updatePropsPanel();
  render();
  updateUndoRedoButtons();
  saveCurrentProject();
}
function updateUndoRedoButtons() {
  document.getElementById('btnUndo').disabled = !undoStack.length;
  document.getElementById('btnRedo').disabled = !redoStack.length;
}

document.getElementById('btnUndo').addEventListener('click', () => undo());
document.getElementById('btnRedo').addEventListener('click', () => redo());

// ============== 清空/导出 ==============
document.getElementById('btnClear').addEventListener('click', () => {
  if (!shapes.length) return;
  saveState();
  shapes = [];
  selectedIds.clear();
  updatePropsPanel();
  render();
});