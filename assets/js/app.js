// ============== 状态管理 ==============
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const wrap = document.getElementById('canvasWrap');

let shapes = [];
let selectedIds = new Set();
let selectedGroupChild = null;  // 组内单独选中的子图形引用
let _selectedGroup = null;      // 子图形所属的组引用
let currentTool = 'select';
let currentLineStyle = 'solid';
let nextId = 1;

// ============== 项目管理 ==============

// 撤销/重做

// 绘图状态
let isDrawing = false;
let isDragging = false;
let dragStateSaved = false;
let startX = 0, startY = 0;
let dragOffsets = {};
let previewShape = null;

// 测距状态
let measuring = false;
let measureStart = null;
let measureEnd = null;

// 缩放状态
let isResizing = false;
let resizeHandle = null; // 'tl','tc','tr','ml','mr','bl','bc','br' for rect; 'e' for circle; 'p1','p2' for line
let isRotating = false;
let rotateTarget = null;
let rotateCenter = null;
let rotateStartAngle = 0;
let rotateStartRotation = 0;
let polygonPoints = []; // vertices being drawn for polygon tool
let polygonMousePos = null; // current mouse position for polygon preview
let resizeStart = {};

// 框选状态
let isMarquee = false;
let marqueeStart = null;
let marqueeEnd = null;

// 测距固定状态
let measurePinned = false;

// 选中辅助
function getSelectedShapes() { return shapes.filter(s => selectedIds.has(s.id)); }
function singleSelected() { return selectedIds.size === 1 ? shapes.find(s => s.id === [...selectedIds][0]) : null; }
function lineAngleDeg(s) {
  const dx = s.x2 - s.x, dy = s.y2 - s.y;
  return Math.atan2(dy, dx) * 180 / Math.PI;
}

function getPolygonBounds(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  points.forEach(p => {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  });
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function makePolygonShape(points) {
  return {
    id: nextId++, type: 'polygon',
    points: points.map(p => ({ x: p.x, y: p.y })),
    fillColor: document.getElementById('fillColor').value,
    strokeColor: document.getElementById('strokeColor').value,
    lineWidth: parseInt(document.getElementById('lineWidth').value),
    lineStyle: currentLineStyle,
    showLabel: true,
    locked: false
  };
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }
  return Math.abs(area) / 2;
}

// 比例尺
let pixelsPerMeter = 40; // 20px grid / 0.5m = 40px/m
function getGridSize() { return parseInt(document.getElementById('gridSize').value) || 20; }
function getScaleValue() { return parseFloat(document.getElementById('scaleValue').value) || 0.5; }
function updatePixelsPerMeter() { pixelsPerMeter = getGridSize() / getScaleValue(); }
function px2m(px) { return px / pixelsPerMeter; }
function m2px(m) { return m * pixelsPerMeter; }

// 吸附网格
let snapEnabled = false;
function snapToGrid(wx, wy, shiftKey) {
  if (!snapEnabled || shiftKey) return { x: wx, y: wy };
  const gs = getGridSize();
  return {
    x: Math.round(wx / gs) * gs,
    y: Math.round(wy / gs) * gs
  };
}
document.getElementById('btnSnap').addEventListener('click', () => {
  snapEnabled = !snapEnabled;
  document.getElementById('btnSnap').textContent = t('app.toolbar.snap') + ': ' + (snapEnabled ? t('app.toolbar.snapOn') : t('app.toolbar.snapOff'));
  document.getElementById('btnSnap').style.background = snapEnabled ? '#4a90d9' : '';
});

// 缩放与平移
let zoomLevel = 1;
let panX = 0, panY = 0;
const ZOOM_MIN = 0.25, ZOOM_MAX = 4, ZOOM_STEP = 0.25;
let isPanning = false;
let panStartX = 0, panStartY = 0;
let spaceDown = false;
let editingTextId = null;
const textInputEl = document.getElementById('textInputOverlay');

function screenToWorld(sx, sy) {
  return { x: (sx - panX) / zoomLevel, y: (sy - panY) / zoomLevel };
}
function worldToScreen(wx, wy) {
  return { x: wx * zoomLevel + panX, y: wy * zoomLevel + panY };
}
function setZoom(z, cx, cy) {
  const oldZ = zoomLevel;
  zoomLevel = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  if (cx !== undefined && cy !== undefined) {
    panX = cx - (cx - panX) * (zoomLevel / oldZ);
    panY = cy - (cy - panY) * (zoomLevel / oldZ);
  }
  document.getElementById('zoomLevel').textContent = Math.round(zoomLevel * 100) + '%';
  document.getElementById('statusZoom').textContent = t('status.zoom') + ': ' + Math.round(zoomLevel * 100) + '%';
  render();
}
function resetZoom() {
  zoomLevel = 1; panX = 0; panY = 0;
  document.getElementById('zoomLevel').textContent = '100%';
  document.getElementById('statusZoom').textContent = t('status.zoom') + ': 100%';
  saveCurrentProject();
  render();
}

// ============== Canvas 尺寸 ==============
function resizeCanvas() {
  canvas.width = wrap.clientWidth;
  canvas.height = wrap.clientHeight;
  render();
}
window.addEventListener('resize', resizeCanvas);

// ============== 确认对话框 ==============
function showModal(title, msg, buttons) {
  document.getElementById('modalTitle').querySelector('span').textContent = title;
  document.getElementById('modalMsg').innerHTML = msg.replace(/\n/g, '<br>');
  const btnsDiv = document.getElementById('modalBtns');
  btnsDiv.innerHTML = buttons.map((b, i) => {
    const cls = b.cls || '';
    return `<button class="${cls}" data-idx="${i}">${b.text}</button>`;
  }).join('');
  btnsDiv.querySelectorAll('button').forEach(btn => {
    const idx = parseInt(btn.dataset.idx);
    btn.addEventListener('click', () => {
      hideModal();
      if (buttons[idx].action) buttons[idx].action();
    });
  });
  document.getElementById('modalOverlay').classList.remove('hidden');
}
function hideModal() {
  var overlay = document.getElementById('modalOverlay');
  overlay.classList.add('hidden');
  overlay.classList.remove('popover');
}
function showPromptModal(title, placeholder, defaultVal, callback, anchor) {
  var inputId = 'promptInput_' + Date.now();
  var msg = '<input id="' + inputId + '" type="text" value="' + (defaultVal || '') + '" placeholder="' + (placeholder || '') + '" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;font-size:14px;font-family:inherit;box-sizing:border-box">';
  showModal(title, msg, [
    {text: t('modal.ok') || '确定', cls: 'btn-primary', action: function() {
      var val = document.getElementById(inputId);
      if (val && val.value.trim()) callback(val.value.trim());
    }},
    {text: t('modal.cancel') || '取消', cls: '', action: function() {}}
  ]);
  if (anchor) {
    var overlay = document.getElementById('modalOverlay');
    overlay.classList.add('popover');
    var box = overlay.querySelector('.modal-box');
    var rect = anchor.getBoundingClientRect();
    box.style.left = rect.left + 'px';
    box.style.top = (rect.bottom + 4) + 'px';
  }
  setTimeout(function() {
    var el = document.getElementById(inputId);
    if (el) { el.focus(); el.select(); }
  }, 100);
}
document.getElementById('modalOverlay').addEventListener('click', function(e) {
  if (e.target === this) hideModal();
});

// ============== 工具切换 ==============
document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = btn.dataset.tool;
    wrap.className = 'canvas-wrap tool-' + currentTool;
    document.getElementById('statusTool').textContent = t('status.tool') + ': ' + t('tool.' + currentTool);
    if (currentTool !== 'select') { selectedIds.clear(); updatePropsPanel(); }
    if (currentTool !== 'measure' && !measurePinned) { measuring = false; measureStart = null; measureEnd = null; render(); }
    if (currentTool !== 'select') { isMarquee = false; marqueeStart = null; marqueeEnd = null; }
  });
});

// 线条样式切换
document.querySelectorAll('.line-style-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.line-style-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentLineStyle = btn.dataset.linestyle;
  });
});

// 快捷键
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.isContentEditable) return;
  const key = e.key.toLowerCase();
  if (e.ctrlKey && key === 'z') { e.preventDefault(); undo(); }
  else if (e.ctrlKey && key === 'y') { e.preventDefault(); redo(); }
  else if (e.ctrlKey && (key === '=' || key === '+')) { e.preventDefault(); document.getElementById('btnZoomIn').click(); }
  else if (e.ctrlKey && key === '-') { e.preventDefault(); document.getElementById('btnZoomOut').click(); }
  else if (e.ctrlKey && key === '0') { e.preventDefault(); resetZoom(); }
  else if (e.ctrlKey && key === 'c') { e.preventDefault(); copySelected(); }
  else if (e.ctrlKey && key === 'v') { e.preventDefault(); pasteClipboard(); }
  else if (e.ctrlKey && key === 'a') { e.preventDefault(); shapes.forEach(s => selectedIds.add(s.id)); updatePropsPanel(); render(); }
  else if (e.ctrlKey && key === 'g') { e.preventDefault(); if (e.shiftKey) ungroupShapes(); else groupShapes(); }
  else if (key === 'v') document.querySelector('[data-tool="select"]').click();
  else if (key === 'r') document.querySelector('[data-tool="rect"]').click();
  else if (key === 'l') document.querySelector('[data-tool="line"]').click();
  else if (key === 'a') document.querySelector('[data-tool="arrow"]').click();
  else if (key === 'c') document.querySelector('[data-tool="circle"]').click();
  else if (key === 'g') document.querySelector('[data-tool="triangle"]').click();
  else if (key === 'p') document.querySelector('[data-tool="polygon"]').click();
  else if (key === 't') document.querySelector('[data-tool="text"]').click();
  else if (key === 'w') document.querySelector('[data-tool="wall"]').click();
  else if (key === 'd') document.querySelector('[data-tool="door"]').click();
  else if (key === 'n') document.querySelector('[data-tool="window"]').click();
  else if (key === 'u') document.querySelector('[data-tool="dimension"]').click();
  else if (key === 'm') document.querySelector('[data-tool="measure"]').click();
  else if (key === 'escape') { measuring = false; measureStart = null; measureEnd = null; polygonPoints = []; render(); }
  else if (['arrowleft','arrowright','arrowup','arrowdown'].includes(key)) { moveSelected(key, e.shiftKey); e.preventDefault(); }
  else if (key === 'delete' || key === 'backspace') deleteSelected();
  else if (key === ' ') { e.preventDefault(); spaceDown = true; canvas.style.cursor = 'grab'; }
});
document.addEventListener('keyup', e => {
  if (e.key === ' ') { spaceDown = false; isPanning = false; canvas.style.cursor = ''; }
  if (e.key === 'Shift' && measurePinned) { measurePinned = false; measureStart = null; measureEnd = null; render(); }
});

// ============== 撤销/重做 ==============

document.getElementById('btnClear').addEventListener('click', () => {
  if (!shapes.length) return;
  saveState();
  shapes = [];
  selectedIds.clear();
  updatePropsPanel();
  render();
});
// ... 更多菜单
document.getElementById('btnMore').addEventListener('click', (e) => {
  e.stopPropagation();
  var menu = document.getElementById('moreMenu');
  menu.classList.toggle('show');
});
document.addEventListener('click', () => {
  document.getElementById('moreMenu').classList.remove('show');
});

// 语言切换
document.getElementById('menuLang').addEventListener('click', () => {
  const next = currentLang === 'zh' ? 'en' : 'zh';
  setLang(next).then(() => {
    document.getElementById('menuLang').textContent = next === 'zh' ? '中/EN' : 'EN/中';
    document.getElementById('btnSnap').textContent = t('app.toolbar.snap') + ': ' + (snapEnabled ? t('app.toolbar.snapOn') : t('app.toolbar.snapOff'));
    updatePropsPanel();
  });
});

// 云服务设置
document.getElementById('menuSync').addEventListener('click', () => {
  showSyncSettings();
});

document.getElementById('menuAbout').addEventListener('click', () => {
  showModal(t('about.title'),
    `<div style="text-align:center;line-height:1.8">
      <h2 style="margin:0;color:#1a73e8">🏠 房小匠 HomeSmith</h2>
      <p style="color:#666">${t('about.description')}</p>
      <p>${t('about.version')}: <b>0.2.0</b> &nbsp;|&nbsp; ${t('about.build')}: <b>2026-05-20</b></p>
      <p>${t('about.tech')}: ${t('about.techDetail')}</p>
      <p style="color:#999;font-size:11px">${t('about.copyright')} © 2026 HomeSmith &nbsp;|&nbsp; ${t('about.license')}</p>
      <p style="margin-top:12px">
        <a href="#" id="eulaLink" style="color:#1a73e8;font-size:12px;margin:0 8px">${t('legal.eula')}</a>
        <a href="#" id="privacyLink" style="color:#1a73e8;font-size:12px;margin:0 8px">${t('legal.privacy')}</a>
      </p>
    </div>`,
    [{text: t('about.title'), cls: 'btn-primary', action: () => {}}]
  );
  // EULA / Privacy links
  setTimeout(function() {
    var eula = document.getElementById('eulaLink');
    var privacy = document.getElementById('privacyLink');
    if (eula) eula.addEventListener('click', function(e) { e.preventDefault(); showModal(t('legal.eula'), t('legal.eulaContent').replace(/\n/g, '<br>'), [{text: '关闭', cls: '', action: function() {}}]); });
    if (privacy) privacy.addEventListener('click', function(e) { e.preventDefault(); showModal(t('legal.privacy'), t('legal.privacyContent').replace(/\n/g, '<br>'), [{text: '关闭', cls: '', action: function() {}}]); });
  }, 100);
});

document.getElementById('menuGuide').addEventListener('click', () => {
  showModal(t('guide.title'), t('guide.html'), [{text: t('guide.close'), cls: 'btn-primary', action: () => {}}]);
});

// ============== 比例尺变化 ==============
document.getElementById('scaleValue').addEventListener('change', () => { updatePixelsPerMeter(); saveCurrentProject(); render(); updatePropsPanel(); });
document.getElementById('gridSize').addEventListener('change', () => { updatePixelsPerMeter(); saveCurrentProject(); render(); });

// ============== 缩放控制 ==============
document.getElementById('btnZoomIn').addEventListener('click', () => {
  const cx = canvas.width / 2, cy = canvas.height / 2;
  setZoom(zoomLevel + ZOOM_STEP, cx, cy);
});
document.getElementById('btnZoomOut').addEventListener('click', () => {
  const cx = canvas.width / 2, cy = canvas.height / 2;
  setZoom(zoomLevel - ZOOM_STEP, cx, cy);
});
document.getElementById('btnZoomFit').addEventListener('click', resetZoom);
document.getElementById('btnCenter').addEventListener('click', centerAllShapes);

function centerAllShapes() {
  if (!shapes.length) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  shapes.forEach(s => {
    let corners = [];
    if (s.type === 'rect' || s.type === 'triangle') {
      corners = [{x:s.x,y:s.y},{x:s.x+s.width,y:s.y},{x:s.x+s.width,y:s.y+s.height},{x:s.x,y:s.y+s.height}];
    } else if (s.type === 'circle') {
      corners = [{x:s.x-(s.rx||0),y:s.y-(s.ry||0)},{x:s.x+(s.rx||0),y:s.y-(s.ry||0)},{x:s.x+(s.rx||0),y:s.y+(s.ry||0)},{x:s.x-(s.rx||0),y:s.y+(s.ry||0)}];
    } else if (s.type === 'line' || s.type === 'arrow') {
      corners = [{x:s.x,y:s.y},{x:s.x2,y:s.y2}];
    } else if (s.type === 'text') {
      const { tw, th } = getTextBounds(s);
      corners = [{x:s.x,y:s.y},{x:s.x+tw,y:s.y},{x:s.x+tw,y:s.y+th},{x:s.x,y:s.y+th}];
    } else if (s.type === 'polygon' && s.points) {
      const b = getPolygonBounds(s.points);
      corners = [{x:b.x,y:b.y},{x:b.x+b.width,y:b.y},{x:b.x+b.width,y:b.y+b.height},{x:b.x,y:b.y+b.height}];
    }
    // Transform to world space for rotated shapes
    if (isRotatable(s) && s.rotation) {
      corners = corners.map(c => localToWorld(c.x, c.y, s));
    }
    corners.forEach(c => {
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x > maxX) maxX = c.x;
      if (c.y > maxY) maxY = c.y;
    });
  });
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  panX = canvas.width / 2 - cx * zoomLevel;
  panY = canvas.height / 2 - cy * zoomLevel;
  saveCurrentProject();
  render();
}

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (e.ctrlKey) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
    setZoom(zoomLevel + delta, sx, sy);
  } else {
    panX -= e.deltaX;
    panY -= e.deltaY;
    render();
  }
}, { passive: false });

// ============== 绘图逻辑 ==============
function getMousePos(e) {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
  return screenToWorld(sx, sy);
}

function hitTest(x, y) {
  const threshold = 6 / zoomLevel;
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    if (s._hidden) continue;
    if (s.type === 'group') { var hitChild = hitTestGroup(x, y, s); if (hitChild) return s; continue; }
    const noStroke = !s.strokeColor || s.strokeColor === 'none';
    // Transform to local space for rotated shapes
    let lx = x, ly = y;
    if (isRotatable(s) && s.rotation) {
      const lp = worldToLocal(x, y, s);
      lx = lp.x; ly = lp.y;
    }
    if (s.type === 'rect') {
      if (lx >= s.x && lx <= s.x + s.width && ly >= s.y && ly <= s.y + s.height) return s;
    } else if (s.type === 'line' || s.type === 'arrow') {
      if (noStroke) continue;
      const dist = pointToLineDist(x, y, s.x, s.y, s.x2, s.y2);
      if (dist < threshold) return s;
    } else if (s.type === 'triangle') {
      if (lx >= s.x && lx <= s.x + s.width && ly >= s.y && ly <= s.y + s.height) return s;
    } else if (s.type === 'circle') {
      const dx = (lx - s.x) / (s.rx || 1), dy = (ly - s.y) / (s.ry || 1);
      if (dx*dx + dy*dy <= 1 + (noStroke ? 0 : threshold / Math.min(s.rx || 1, s.ry || 1))) return s;
    } else if (s.type === 'door') {
      const ddist = pointToLineDist(x, y, s.x, s.y, s.x2, s.y2);
      if (ddist < Math.max(threshold, 8 / zoomLevel) * 1.5) return s;
    } else if (s.type === 'dimension') {
      const ddist2 = pointToLineDist(x, y, s.x, s.y, s.x2, s.y2);
      if (ddist2 < Math.max(threshold, 10 / zoomLevel)) return s;
    } else if (s.type === 'window') {
      let wlx = lx, wly = ly;
      if (s.rotation) { const wp = worldToLocal(x, y, s); wlx = wp.x; wly = wp.y; }
      if (wlx >= s.x && wlx <= s.x + s.width && wly >= s.y && wly <= s.y + s.height) return s;
    } else if (s.type === 'text') {
      const { tw, th } = getTextBounds(s);
      if (lx >= s.x && lx <= s.x + tw && ly >= s.y && ly <= s.y + th) return s;
    } else if (s.type === 'polygon' && s.points) {
      if (noStroke && (!s.fillColor || s.fillColor === 'transparent')) continue;
      if (pointInPolygon(lx, ly, s.points)) return s;
      if (!noStroke) {
        for (let i = 0; i < s.points.length; i++) {
          const j = (i + 1) % s.points.length;
          const dist = pointToLineDist(lx, ly, s.points[i].x, s.points[i].y, s.points[j].x, s.points[j].y);
          if (dist < threshold) return s;
        }
      }
    }
  }
  return null;
}

function getTextBounds(s) {
  const fs = s.textSize / zoomLevel;
  if ((s.boxWidth || 0) > 0 && (s.boxHeight || 0) > 0) {
    return { tw: s.boxWidth, th: s.boxHeight };
  }
  const tw = Math.max(40, s.text ? s.text.length * fs * 0.6 : 40);
  const th = Math.max(20, (s.text || '').split('\n').length * fs * 1.4);
  return { tw, th };
}

function pointInPolygon(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x, yi = points[i].y;
    const xj = points[j].x, yj = points[j].y;
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function pointToLineDist(px, py, x1, y1, x2, y2) {
  const A = px - x1, B = py - y1, C = x2 - x1, D = y2 - y1;
  const len2 = C*C + D*D;
  if (len2 === 0) return Math.sqrt(A*A + B*B);
  let t = (A*C + B*D) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.sqrt((px - x1 - t*C)**2 + (py - y1 - t*D)**2);
}

// 缩放手柄
function getHandles(s) {
  const handles = [];
  if (s.type === 'group') {
    handles.push(
      { id: 'tl', x: s.x, y: s.y },
      { id: 'tr', x: s.x + s.width, y: s.y },
      { id: 'br', x: s.x + s.width, y: s.y + s.height },
      { id: 'bl', x: s.x, y: s.y + s.height }
    );
  } else if (s.type === 'rect' || s.type === 'triangle') {
    handles.push(
      { id: 'tl', x: s.x, y: s.y },
      { id: 'tc', x: s.x + s.width / 2, y: s.y },
      { id: 'tr', x: s.x + s.width, y: s.y },
      { id: 'ml', x: s.x, y: s.y + s.height / 2 },
      { id: 'mr', x: s.x + s.width, y: s.y + s.height / 2 },
      { id: 'bl', x: s.x, y: s.y + s.height },
      { id: 'bc', x: s.x + s.width / 2, y: s.y + s.height },
      { id: 'br', x: s.x + s.width, y: s.y + s.height },
    );
  } else if (s.type === 'circle') {
    handles.push(
      { id: 'e', x: s.x + (s.rx || 0), y: s.y },
      { id: 'n', x: s.x, y: s.y - (s.ry || 0) },
      { id: 'w', x: s.x - (s.rx || 0), y: s.y },
      { id: 's', x: s.x, y: s.y + (s.ry || 0) },
      { id: 'ne', x: s.x + (s.rx || 0), y: s.y - (s.ry || 0) },
      { id: 'nw', x: s.x - (s.rx || 0), y: s.y - (s.ry || 0) },
      { id: 'se', x: s.x + (s.rx || 0), y: s.y + (s.ry || 0) },
      { id: 'sw', x: s.x - (s.rx || 0), y: s.y + (s.ry || 0) },
    );
  } else if (s.type === 'line' || s.type === 'arrow') {
    handles.push(
      { id: 'p1', x: s.x, y: s.y },
      { id: 'p2', x: s.x2, y: s.y2 },
    );
  } else if (s.type === 'text') {
    const { tw, th } = getTextBounds(s);
    handles.push(
      { id: 'tl', x: s.x, y: s.y },
      { id: 'tr', x: s.x + tw, y: s.y },
      { id: 'bl', x: s.x, y: s.y + th },
      { id: 'br', x: s.x + tw, y: s.y + th },
    );
  } else if (s.type === 'dimension') {
    handles.push(
      { id: 'p1', x: s.x, y: s.y },
      { id: 'p2', x: s.x2, y: s.y2 },
    );
  } else if (s.type === 'door') {
    handles.push(
      { id: 'p1', x: s.x, y: s.y },
      { id: 'p2', x: s.x2, y: s.y2 },
    );
  } else if (s.type === 'window') {
    handles.push(
      { id: 'tl', x: s.x, y: s.y },
      { id: 'tc', x: s.x + s.width / 2, y: s.y },
      { id: 'tr', x: s.x + s.width, y: s.y },
      { id: 'ml', x: s.x, y: s.y + s.height / 2 },
      { id: 'mr', x: s.x + s.width, y: s.y + s.height / 2 },
      { id: 'bl', x: s.x, y: s.y + s.height },
      { id: 'bc', x: s.x + s.width / 2, y: s.y + s.height },
      { id: 'br', x: s.x + s.width, y: s.y + s.height },
    );
  } else if (s.type === 'polygon' && s.points) {
    const b = getPolygonBounds(s.points);
    handles.push(
      { id: 'tl', x: b.x, y: b.y },
      { id: 'tc', x: b.x + b.width / 2, y: b.y },
      { id: 'tr', x: b.x + b.width, y: b.y },
      { id: 'ml', x: b.x, y: b.y + b.height / 2 },
      { id: 'mr', x: b.x + b.width, y: b.y + b.height / 2 },
      { id: 'bl', x: b.x, y: b.y + b.height },
      { id: 'bc', x: b.x + b.width / 2, y: b.y + b.height },
      { id: 'br', x: b.x + b.width, y: b.y + b.height },
    );
  }
  // Transform handles to world space for rotated shapes
  if (isRotatable(s) && s.rotation) {
    for (const h of handles) {
      const w = localToWorld(h.x, h.y, s);
      h.x = w.x; h.y = w.y;
    }
  }
  // Add rotation handle for rotatable shapes
  if (isRotatable(s) && !s.locked) {
    const c = shapeCenter(s);
    let topY;
    if (s.type === 'circle') topY = s.y - (s.ry || 0);
    else if (s.type === 'polygon' && s.points) topY = getPolygonBounds(s.points).y;
    else topY = s.y;
    const rhLocal = { x: c.x, y: topY - 20 / zoomLevel };
    const rhWorld = s.rotation ? localToWorld(rhLocal.x, rhLocal.y, s) : rhLocal;
    handles.push({ id: 'rotate', x: rhWorld.x, y: rhWorld.y });
  }
  return handles;
}

function hitTestHandle(x, y, s) {
  const hs = 6 / zoomLevel;
  for (const h of getHandles(s)) {
    if (Math.abs(x - h.x) <= hs && Math.abs(y - h.y) <= hs) return h.id;
  }
  return null;
}

const handleCursors = {
  tl: 'nwse-resize', br: 'nwse-resize',
  tr: 'nesw-resize', bl: 'nesw-resize',
  tc: 'ns-resize', bc: 'ns-resize',
  ml: 'ew-resize', mr: 'ew-resize',
  e: 'ew-resize', w: 'ew-resize',
  n: 'ns-resize', s: 'ns-resize',
  ne: 'nesw-resize', nw: 'nwse-resize', se: 'nesw-resize', sw: 'nwse-resize',
  p1: 'crosshair', p2: 'crosshair',
  rotate: 'grab',
};

function shapeInRect(s, rx, ry, rw, rh) {
  // For rotated shapes, compute world-space AABB
  if (isRotatable(s) && s.rotation) {
    let corners = [];
    if (s.type === 'rect' || s.type === 'triangle') {
      corners = [{x:s.x,y:s.y},{x:s.x+s.width,y:s.y},{x:s.x+s.width,y:s.y+s.height},{x:s.x,y:s.y+s.height}];
    } else if (s.type === 'circle') {
      corners = [{x:s.x-(s.rx||0),y:s.y-(s.ry||0)},{x:s.x+(s.rx||0),y:s.y-(s.ry||0)},{x:s.x+(s.rx||0),y:s.y+(s.ry||0)},{x:s.x-(s.rx||0),y:s.y+(s.ry||0)}];
    } else if (s.type === 'text') {
      const { tw, th } = getTextBounds(s);
      corners = [{x:s.x,y:s.y},{x:s.x+tw,y:s.y},{x:s.x+tw,y:s.y+th},{x:s.x,y:s.y+th}];
    }
    corners = corners.map(c => localToWorld(c.x, c.y, s));
    const minX = Math.min(...corners.map(c => c.x));
    const minY = Math.min(...corners.map(c => c.y));
    const maxX = Math.max(...corners.map(c => c.x));
    const maxY = Math.max(...corners.map(c => c.y));
    return minX >= rx && minY >= ry && maxX <= rx + rw && maxY <= ry + rh;
  }
  if (s.type === 'rect') {
    return s.x >= rx && s.y >= ry && s.x + s.width <= rx + rw && s.y + s.height <= ry + rh;
  } else if (s.type === 'circle') {
    return s.x - (s.rx || 0) >= rx && s.y - (s.ry || 0) >= ry && s.x + (s.rx || 0) <= rx + rw && s.y + (s.ry || 0) <= ry + rh;
  } else if (s.type === 'line' || s.type === 'arrow') {
    return Math.min(s.x, s.x2) >= rx && Math.min(s.y, s.y2) >= ry && Math.max(s.x, s.x2) <= rx + rw && Math.max(s.y, s.y2) <= ry + rh;
  } else if (s.type === 'triangle') {
    return s.x >= rx && s.y >= ry && s.x + s.width <= rx + rw && s.y + s.height <= ry + rh;
  } else if (s.type === 'dimension') {
    return Math.min(s.x, s.x2) >= rx && Math.min(s.y, s.y2) >= ry && Math.max(s.x, s.x2) <= rx + rw && Math.max(s.y, s.y2) <= ry + rh;
  } else if (s.type === 'door') {
    const dxMin = Math.min(s.x, s.x2), dxMax = Math.max(s.x, s.x2);
    const dyMin = Math.min(s.y, s.y2), dyMax = Math.max(s.y, s.y2);
    return dxMin >= rx && dyMin >= ry && dxMax <= rx + rw && dyMax <= ry + rh;
  } else if (s.type === 'window') {
    var wc2 = [{x:s.x,y:s.y},{x:s.x+s.width,y:s.y},{x:s.x+s.width,y:s.y+s.height},{x:s.x,y:s.y+s.height}];
    if (s.rotation) {
      var wwc = wc2.map(function(c) { return localToWorld(c.x, c.y, s); });
      var wminX = Math.min.apply(null, wwc.map(function(c){return c.x}));
      var wminY = Math.min.apply(null, wwc.map(function(c){return c.y}));
      var wmaxX = Math.max.apply(null, wwc.map(function(c){return c.x}));
      var wmaxY = Math.max.apply(null, wwc.map(function(c){return c.y}));
      return wminX >= rx && wminY >= ry && wmaxX <= rx + rw && wmaxY <= ry + rh;
    }
    return s.x >= rx && s.y >= ry && s.x + s.width <= rx + rw && s.y + s.height <= ry + rh;
  } else if (s.type === 'text') {
    const { tw, th } = getTextBounds(s);
    return s.x >= rx && s.y >= ry && s.x + tw <= rx + rw && s.y + th <= ry + rh;
  } else if (s.type === 'polygon' && s.points) {
    const b = getPolygonBounds(s.points);
    return b.x >= rx && b.y >= ry && b.x + b.width <= rx + rw && b.y + b.height <= ry + rh;
  } else if (s.type === 'group') {
    return s.x >= rx && s.y >= ry && s.x + s.width <= rx + rw && s.y + s.height <= ry + rh;
  }
  return false;
}

canvas.addEventListener('mousedown', e => {
  const pos = getMousePos(e);
  updatePixelsPerMeter();

  // 非测距工具点击时，如果未按Shift且测距固定，清除测距
  if (currentTool !== 'measure' && measurePinned && !e.shiftKey) {
    measurePinned = false;
    measureStart = null;
    measureEnd = null;
    render();
  }

  // 中键或空格+左键：平移
  if (e.button === 1 || (e.button === 0 && spaceDown)) {
    isPanning = true;
    const rect = canvas.getBoundingClientRect();
    panStartX = e.clientX - panX;
    panStartY = e.clientY - panY;
    canvas.style.cursor = 'grabbing';
    return;
  }

  if (currentTool === 'select') {
    // 先检测组内子图形的缩放手柄
    if (selectedGroupChild && _selectedGroup) {
      if (!selectedGroupChild.locked) {
        const handle = hitTestHandle(pos.x, pos.y, selectedGroupChild);
        if (handle === 'rotate') {
          isRotating = true;
          rotateTarget = selectedGroupChild;
          rotateCenter = shapeCenter(selectedGroupChild);
          rotateStartAngle = Math.atan2(pos.y - rotateCenter.y, pos.x - rotateCenter.x) * 180 / Math.PI;
          rotateStartRotation = selectedGroupChild.rotation || 0;
          saveState();
          return;
        }
        if (handle) {
          isResizing = true;
          resizeHandle = handle;
          resizeStart = { mouseX: pos.x, mouseY: pos.y, shape: JSON.parse(JSON.stringify(selectedGroupChild)) };
          saveState();
          return;
        }
      }
    }

    // 先检测缩放手柄（仅单选时）
    if (selectedIds.size === 1) {
      const sel = singleSelected();
      if (sel && !sel.locked) {
        const handle = hitTestHandle(pos.x, pos.y, sel);
        if (handle === 'rotate') {
          isRotating = true;
          rotateTarget = sel;
          rotateCenter = shapeCenter(sel);
          rotateStartAngle = Math.atan2(pos.y - rotateCenter.y, pos.x - rotateCenter.x) * 180 / Math.PI;
          rotateStartRotation = sel.rotation || 0;
          saveState();
          return;
        }
        if (handle) {
          isResizing = true;
          resizeHandle = handle;
          resizeStart = { mouseX: pos.x, mouseY: pos.y, shape: JSON.parse(JSON.stringify(sel)) };
          saveState();
          return;
        }
      }
    }

    const hit = hitTest(pos.x, pos.y);
    if (hit) {
      if (hit.type === 'group' && selectedIds.has(hit.id)) {
        // 组已选中，尝试选中组内子图形
        const child = hitTestGroupChild(pos.x, pos.y, hit);
        if (child) {
          selectedGroupChild = child;
          _selectedGroup = hit;
          isDragging = true;
          dragStateSaved = false;
          wrap.classList.add('dragging');
          dragOffsets = {};
          if (child.type === 'polygon' && child.points) {
            const b = getPolygonBounds(child.points);
            dragOffsets[child.id] = { dx: pos.x - b.x, dy: pos.y - b.y };
          } else {
            dragOffsets[child.id] = { dx: pos.x - child.x, dy: pos.y - child.y };
          }
          updatePropsPanel();
          render();
          return;
        }
        // 点击了组的空白区域，取消子图形选中
        selectedGroupChild = null;
        _selectedGroup = null;
      } else {
        // 非组或新图形，清除子图形选中
        selectedGroupChild = null;
        _selectedGroup = null;
        if (!selectedIds.has(hit.id)) {
          selectedIds.clear();
          selectedIds.add(hit.id);
        }
      }
      const movables = getSelectedShapes().filter(s => !s.locked);
      if (movables.length) {
        isDragging = true;
        dragStateSaved = false;
        wrap.classList.add('dragging');
        dragOffsets = {};
        movables.forEach(s => {
          if (s.type === 'polygon' && s.points) {
            const b = getPolygonBounds(s.points);
            dragOffsets[s.id] = { dx: pos.x - b.x, dy: pos.y - b.y };
          } else {
            dragOffsets[s.id] = { dx: pos.x - s.x, dy: pos.y - s.y };
          }
        });
      }
    } else {
      // 开始框选
      selectedIds.clear();
      selectedGroupChild = null;
      _selectedGroup = null;
      isMarquee = true;
      marqueeStart = { x: pos.x, y: pos.y };
      marqueeEnd = { x: pos.x, y: pos.y };
    }
    updatePropsPanel();
    render();
    return;
  }

  // 测距工具
  if (currentTool === 'measure') {
    const snap = snapToGrid(pos.x, pos.y, e.shiftKey);
    if (!measuring) {
      measuring = true;
      measurePinned = false;
      measureStart = { x: snap.x, y: snap.y };
      measureEnd = { x: snap.x, y: snap.y };
    } else {
      measuring = false;
      measurePinned = true;
      measureEnd = { x: snap.x, y: snap.y };
    }
    render();
    return;
  }

  // 多边形工具
  if (currentTool === 'polygon') {
    const closeThreshold = 8 / zoomLevel;
    // Check if clicking near the first vertex to close the polygon
    if (polygonPoints.length >= 3) {
      const first = polygonPoints[0];
      const dist = Math.sqrt((pos.x - first.x) ** 2 + (pos.y - first.y) ** 2);
      if (dist < closeThreshold) {
        // Close polygon
        saveState();
        const shape = makePolygonShape(polygonPoints);
        shapes.push(shape);
        selectedIds.clear();
        selectedIds.add(shape.id);
        polygonPoints = [];
        updatePropsPanel();
        render();
        document.getElementById('statusCount').textContent = t('status.count') + ': ' + shapes.length;
        return;
      }
    }
    // Add vertex
    const snapped = snapToGrid(pos.x, pos.y, e.shiftKey);
    polygonPoints.push({ x: snapped.x, y: snapped.y });
    render();
    return;
  }

  // 墙体工具
  if (currentTool === 'wall') {
    isDrawing = true;
    const snapped = snapToGrid(pos.x, pos.y, e.shiftKey);
    startX = snapped.x;
    startY = snapped.y;
    return;
  }

  // 门工具
  if (currentTool === 'door') {
    isDrawing = true;
    const snapped = snapToGrid(pos.x, pos.y, e.shiftKey);
    startX = snapped.x;
    startY = snapped.y;
    return;
  }

  // 窗户工具
  if (currentTool === 'window') {
    isDrawing = true;
    const snapped = snapToGrid(pos.x, pos.y, e.shiftKey);
    startX = snapped.x;
    startY = snapped.y;
    return;
  }

  // 尺寸标注工具
  if (currentTool === 'dimension') {
    isDrawing = true;
    const snapped = snapToGrid(pos.x, pos.y, e.shiftKey);
    startX = snapped.x;
    startY = snapped.y;
    return;
  }

  // 尺寸标注工具
  if (currentTool === 'dimension') {
    isDrawing = true;
    const snapped = snapToGrid(pos.x, pos.y, e.shiftKey);
    startX = snapped.x;
    startY = snapped.y;
    return;
  }

  // 文字工具：拖拽创建文本框（短拖=自适应宽度，长拖=固定宽度）
  if (currentTool === 'text') {
    isDrawing = true;
    const snapped = snapToGrid(pos.x, pos.y, e.shiftKey);
    startX = snapped.x;
    startY = snapped.y;
    return;
  }

  isDrawing = true;
  const snappedStart = snapToGrid(pos.x, pos.y, e.shiftKey);
  startX = snappedStart.x;
  startY = snappedStart.y;
});

canvas.addEventListener('mousemove', e => {
  const pos = getMousePos(e);
  updatePixelsPerMeter();

  // 状态栏坐标
  document.getElementById('statusCoord').textContent =
    t('status.coord') + ': ' + px2m(pos.x).toFixed(2) + ', ' + px2m(pos.y).toFixed(2) + ' ' + t('app.toolbar.meter');

  // 平移
  if (isPanning) {
    panX = e.clientX - panStartX;
    panY = e.clientY - panStartY;
    render();
    return;
  }

  // 测距实时跟踪
  if (currentTool === 'measure' && measuring) {
    const p = snapToGrid(pos.x, pos.y, e.shiftKey);
    measureEnd = { x: p.x, y: p.y };
    render();
    return;
  }

  // 多边形绘制时跟踪鼠标位置
  if (currentTool === 'polygon' && polygonPoints.length > 0) {
    const ps = snapToGrid(pos.x, pos.y, e.shiftKey);
    polygonMousePos = { x: ps.x, y: ps.y };
    render();
  }

  if (currentTool === 'select' && isRotating && rotateTarget) {
    const currentAngle = Math.atan2(pos.y - rotateCenter.y, pos.x - rotateCenter.x) * 180 / Math.PI;
    let delta = currentAngle - rotateStartAngle;
    // Normalize delta to shortest path
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    rotateTarget.rotation = Math.round(rotateStartRotation + delta);
    if (rotateTarget.rotation > 180) rotateTarget.rotation -= 360;
    if (rotateTarget.rotation < -180) rotateTarget.rotation += 360;
    updatePropsPanel();
    render();
    return;
  }

  if (currentTool === 'select' && isResizing) {
    // 组内子图形的缩放
    if (selectedGroupChild && _selectedGroup) {
      const s = selectedGroupChild;
      let lpos = pos, lstart = resizeStart;
      if (isRotatable(s) && s.rotation) {
        lpos = worldToLocal(pos.x, pos.y, s);
        lstart = { mouseX: worldToLocal(resizeStart.mouseX, resizeStart.mouseY, s).x,
                   mouseY: worldToLocal(resizeStart.mouseX, resizeStart.mouseY, s).y,
                   shape: resizeStart.shape };
      }
      const dx = lpos.x - lstart.mouseX;
      const dy = lpos.y - lstart.mouseY;
      resizeChildShape(s, lstart, resizeHandle, dx, dy, lpos);
      var nb = computeGroupBounds(_selectedGroup.children);
      _selectedGroup.x = nb.x; _selectedGroup.y = nb.y; _selectedGroup.width = nb.w; _selectedGroup.height = nb.h;
      updatePropsPanel();
      render();
      return;
    }
    if (selectedIds.size === 1) {
    const s = singleSelected();
    if (!s) return;
    // For rotated shapes, transform positions to local space
    let lpos = pos, lstart = resizeStart;
    if (isRotatable(s) && s.rotation) {
      lpos = worldToLocal(pos.x, pos.y, s);
      lstart = { mouseX: worldToLocal(resizeStart.mouseX, resizeStart.mouseY, s).x,
                 mouseY: worldToLocal(resizeStart.mouseX, resizeStart.mouseY, s).y,
                 shape: resizeStart.shape };
    }
    const dx = lpos.x - lstart.mouseX;
    const dy = lpos.y - lstart.mouseY;

    if (s.type === 'rect') {
      const rs = lstart.shape;
      let nx = rs.x, ny = rs.y, nw = rs.width, nh = rs.height;
      if (resizeHandle.includes('l')) { nx = rs.x + dx; nw = rs.width - dx; }
      if (resizeHandle.includes('r')) { nw = rs.width + dx; }
      if (resizeHandle.includes('t')) { ny = rs.y + dy; nh = rs.height - dy; }
      if (resizeHandle.includes('b')) { nh = rs.height + dy; }
      if (nw < 0) { nx += nw; nw = -nw; }
      if (nh < 0) { ny += nh; nh = -nh; }
      s.x = nx; s.y = ny; s.width = Math.max(1, nw); s.height = Math.max(1, nh);
    } else if (s.type === 'circle') {
      if (resizeHandle === 'e') { s.rx = Math.max(1, Math.abs(lpos.x - s.x)); }
      else if (resizeHandle === 'w') { s.rx = Math.max(1, Math.abs(lpos.x - s.x)); }
      else if (resizeHandle === 'n') { s.ry = Math.max(1, Math.abs(lpos.y - s.y)); }
      else if (resizeHandle === 's') { s.ry = Math.max(1, Math.abs(lpos.y - s.y)); }
      else if (resizeHandle === 'ne' || resizeHandle === 'nw' || resizeHandle === 'se' || resizeHandle === 'sw') {
        s.rx = Math.max(1, Math.abs(lpos.x - s.x));
        s.ry = Math.max(1, Math.abs(lpos.y - s.y));
      }
    } else if (s.type === 'line' || s.type === 'arrow') {
      if (resizeHandle === 'p1') { s.x = lpos.x; s.y = lpos.y; }
      else if (resizeHandle === 'p2') { s.x2 = lpos.x; s.y2 = lpos.y; }
    } else if (s.type === 'triangle') {
      const rs = lstart.shape;
      let nx = rs.x, ny = rs.y, nw = rs.width, nh = rs.height;
      if (resizeHandle.includes('l')) { nx = rs.x + dx; nw = rs.width - dx; }
      if (resizeHandle.includes('r')) { nw = rs.width + dx; }
      if (resizeHandle.includes('t')) { ny = rs.y + dy; nh = rs.height - dy; }
      if (resizeHandle.includes('b')) { nh = rs.height + dy; }
      if (nw < 0) { nx += nw; nw = -nw; }
      if (nh < 0) { ny += nh; nh = -nh; }
      s.x = nx; s.y = ny; s.width = Math.max(1, nw); s.height = Math.max(1, nh);
    } else if (s.type === 'polygon' && s.points) {
      const rs = lstart.shape;
      const ob = getPolygonBounds(rs.points);
      let nx = ob.x, ny = ob.y, nw = ob.width, nh = ob.height;
      if (resizeHandle.includes('l')) { nx = ob.x + dx; nw = ob.width - dx; }
      if (resizeHandle.includes('r')) { nw = ob.width + dx; }
      if (resizeHandle.includes('t')) { ny = ob.y + dy; nh = ob.height - dy; }
      if (resizeHandle.includes('b')) { nh = ob.height + dy; }
      if (nw < 1) nw = 1;
      if (nh < 1) nh = 1;
      const sx = nw / ob.width, sy = nh / ob.height;
      const offx = nx - ob.x * sx, offy = ny - ob.y * sy;
      s.points = rs.points.map(p => ({ x: p.x * sx + offx, y: p.y * sy + offy }));
    } else if (s.type === 'dimension') {
      if (resizeHandle === 'p1') { s.x = lpos.x; s.y = lpos.y; }
      else if (resizeHandle === 'p2') { s.x2 = lpos.x; s.y2 = lpos.y; }
    } else if (s.type === 'door') {
      if (resizeHandle === 'p1') { s.x = lpos.x; s.y = lpos.y; }
      else if (resizeHandle === 'p2') { s.x2 = lpos.x; s.y2 = lpos.y; }
    } else if (s.type === 'window') {
      const rs = lstart.shape;
      let nx = rs.x, ny = rs.y, nw = rs.width, nh = rs.height;
      if (resizeHandle.includes('l')) { nx = rs.x + dx; nw = rs.width - dx; }
      if (resizeHandle.includes('r')) { nw = rs.width + dx; }
      if (nw < 0) { nx += nw; nw = -nw; }
      s.x = nx; s.y = rs.y; s.width = Math.max(1, nw); s.height = rs.height;
    } else if (s.type === 'text') {
      const rs = lstart.shape;
      const tw = Math.max(20, rs.boxWidth || 40);
      const th = Math.max(20, rs.boxHeight || 20);
      let nx = rs.x, ny = rs.y, nw = tw, nh = th;
      if (resizeHandle.includes('l')) { nx = rs.x + dx; nw = tw - dx; }
      if (resizeHandle.includes('r')) { nw = tw + dx; }
      if (resizeHandle.includes('t')) { ny = rs.y + dy; nh = th - dy; }
      if (resizeHandle.includes('b')) { nh = th + dy; }
      if (nw < 0) { nx += nw; nw = -nw; }
      if (nh < 0) { ny += nh; nh = -nh; }
      s.x = nx; s.y = ny;
      s.boxWidth = Math.max(1, Math.round(nw));
      s.boxHeight = Math.max(1, Math.round(nh));
    } else if (s.type === 'group') {
      const rs = lstart.shape;
      let nx = rs.x, ny = rs.y, nw = rs.width, nh = rs.height;
      if (resizeHandle.includes('l')) { nx = rs.x + dx; nw = rs.width - dx; }
      if (resizeHandle.includes('r')) { nw = rs.width + dx; }
      if (resizeHandle.includes('t')) { ny = rs.y + dy; nh = rs.height - dy; }
      if (resizeHandle.includes('b')) { nh = rs.height + dy; }
      if (nw < 1) nw = 1; if (nh < 1) nh = 1;
      var sx = nw / rs.width, sy = nh / rs.height;
      var offx = nx - rs.x * sx, offy = ny - rs.y * sy;
      s.x = nx; s.y = ny; s.width = nw; s.height = nh;
      s.children.forEach(function(c) {
        if (c.type === 'line' || c.type === 'arrow' || c.type === 'door' || c.type === 'dimension') {
          c.x = c.x * sx + offx; c.y = c.y * sy + offy;
          c.x2 = c.x2 * sx + offx; c.y2 = c.y2 * sy + offy;
        } else if (c.type === 'polygon' && c.points) {
          c.points.forEach(function(p) { p.x = p.x * sx + offx; p.y = p.y * sy + offy; });
        } else if (c.type === 'circle') {
          c.x = c.x * sx + offx; c.y = c.y * sy + offy;
          c.rx = (c.rx || 0) * Math.abs(sx); c.ry = (c.ry || 0) * Math.abs(sy);
        } else {
          c.x = c.x * sx + offx; c.y = c.y * sy + offy;
          if (c.width) c.width *= Math.abs(sx);
          if (c.height) c.height *= Math.abs(sy);
        }
      });
    }
    updatePropsPanel();
    render();
    return;
    } // end if (selectedIds.size === 1)
  }

  if (currentTool === 'select' && isDragging) {
    const snapPos = snapToGrid(pos.x, pos.y, e.shiftKey);
    // 拖拽组内子图形
    if (selectedGroupChild && _selectedGroup) {
      if (!dragStateSaved) { saveState(); dragStateSaved = true; }
      const s = selectedGroupChild;
      const off = dragOffsets[s.id];
      if (off && !s.locked) {
        if (s.type === 'line' || s.type === 'arrow' || s.type === 'door' || s.type === 'dimension') {
          const ndx = snapPos.x - off.dx;
          const ndy = snapPos.y - off.dy;
          const movedx = ndx - s.x, movedy = ndy - s.y;
          s.x = ndx; s.y = ndy;
          s.x2 += movedx; s.y2 += movedy;
        } else if (s.type === 'polygon' && s.points) {
          const b = getPolygonBounds(s.points);
          const newX = snapPos.x - off.dx;
          const newY = snapPos.y - off.dy;
          const movedx2 = newX - b.x, movedy2 = newY - b.y;
          s.points.forEach(p => { p.x += movedx2; p.y += movedy2; });
        } else {
          s.x = snapPos.x - off.dx;
          s.y = snapPos.y - off.dy;
        }
        // 重新计算组的包围盒
        var nb = computeGroupBounds(_selectedGroup.children);
        _selectedGroup.x = nb.x; _selectedGroup.y = nb.y; _selectedGroup.width = nb.w; _selectedGroup.height = nb.h;
      }
      updatePropsPanel();
      render();
      return;
    }
    // 拖拽普通图形
    if (selectedIds.size > 0) {
    if (!dragStateSaved) { saveState(); dragStateSaved = true; }
    getSelectedShapes().filter(s => !s.locked).forEach(s => {
      const off = dragOffsets[s.id];
      if (!off) return;
      if (s.type === 'line' || s.type === 'arrow') {
        const ndx = snapPos.x - off.dx;
        const ndy = snapPos.y - off.dy;
        const movedx = ndx - s.x, movedy = ndy - s.y;
        s.x += movedx; s.y += movedy;
        s.x2 += movedx; s.y2 += movedy;
      } else if (s.type === 'dimension') {
        const ndx = snapPos.x - off.dx;
        const ndy = snapPos.y - off.dy;
        const mdx = ndx - s.x, mdy = ndy - s.y;
        s.x = ndx; s.y = ndy;
        s.x2 += mdx; s.y2 += mdy;
      } else if (s.type === 'door') {
        const ndx = snapPos.x - off.dx;
        const ndy = snapPos.y - off.dy;
        const mdx = ndx - s.x, mdy = ndy - s.y;
        s.x = ndx; s.y = ndy;
        s.x2 += mdx; s.y2 += mdy;
      } else if (s.type === 'polygon' && s.points) {
        const b = getPolygonBounds(s.points);
        const newX = snapPos.x - off.dx;
        const newY = snapPos.y - off.dy;
        const movedx2 = newX - b.x, movedy2 = newY - b.y;
        s.points.forEach(p => { p.x += movedx2; p.y += movedy2; });
      } else if (s.type === 'group') {
        const ndx = snapPos.x - off.dx;
        const ndy = snapPos.y - off.dy;
        const mdx = ndx - s.x, mdy = ndy - s.y;
        s.x = ndx; s.y = ndy;
        s.children.forEach(function(c) {
          if (c.type === 'line' || c.type === 'arrow' || c.type === 'door' || c.type === 'dimension') { c.x += mdx; c.y += mdy; c.x2 += mdx; c.y2 += mdy; }
          else if (c.type === 'polygon' && c.points) { c.points.forEach(function(p) { p.x += mdx; p.y += mdy; }); }
          else { c.x += mdx; c.y += mdy; }
        });
      } else {
        s.x = snapPos.x - off.dx;
        s.y = snapPos.y - off.dy;
      }
    });
    updatePropsPanel();
    render();
    return;
    } // end if (selectedIds.size > 0)
  }

  // 手柄光标
  if (currentTool === 'select' && !isDragging && !isResizing) {
    // 组内子图形的手柄光标
    if (selectedGroupChild && _selectedGroup) {
      const handle = hitTestHandle(pos.x, pos.y, selectedGroupChild);
      canvas.style.cursor = handle ? handleCursors[handle] : '';
    } else if (selectedIds.size === 1) {
      const sel = singleSelected();
      if (sel) {
        const handle = hitTestHandle(pos.x, pos.y, sel);
        canvas.style.cursor = handle ? handleCursors[handle] : '';
      }
    }
  }

  // 框选跟踪
  if (currentTool === 'select' && isMarquee) {
    marqueeEnd = { x: pos.x, y: pos.y };
    render();
    return;
  }

  if (!isDrawing) return;

  const drawPos = snapToGrid(pos.x, pos.y, e.shiftKey);
  const dx = drawPos.x - startX, dy = drawPos.y - startY;

  if (currentTool === 'rect') {
    previewShape = {
      type: 'rect',
      x: dx >= 0 ? startX : drawPos.x,
      y: dy >= 0 ? startY : drawPos.y,
      width: Math.abs(dx),
      height: Math.abs(dy),
      fillColor: document.getElementById('fillColor').value,
      strokeColor: document.getElementById('strokeColor').value,
      lineWidth: parseInt(document.getElementById('lineWidth').value),
      lineStyle: currentLineStyle,
      showLabel: true
    };
  } else if (currentTool === 'line') {
    previewShape = {
      type: 'line',
      x: startX, y: startY,
      x2: drawPos.x, y2: drawPos.y,
      strokeColor: document.getElementById('strokeColor').value,
      lineWidth: parseInt(document.getElementById('lineWidth').value),
      lineStyle: currentLineStyle,
      showLabel: true
    };
  } else if (currentTool === 'arrow') {
    previewShape = {
      type: 'arrow',
      x: startX, y: startY,
      x2: drawPos.x, y2: drawPos.y,
      strokeColor: document.getElementById('strokeColor').value,
      lineWidth: parseInt(document.getElementById('lineWidth').value),
      lineStyle: currentLineStyle,
      showLabel: true
    };
  } else if (currentTool === 'circle') {
    previewShape = {
      type: 'circle',
      x: dx >= 0 ? startX : startX + dx,
      y: dy >= 0 ? startY : startY + dy,
      rx: Math.abs(dx) / 2,
      ry: Math.abs(dy) / 2,
      fillColor: document.getElementById('fillColor').value,
      strokeColor: document.getElementById('strokeColor').value,
      lineWidth: parseInt(document.getElementById('lineWidth').value),
      lineStyle: currentLineStyle,
      showLabel: true
    };
    previewShape.x = (dx >= 0 ? startX : startX + dx) + Math.abs(dx) / 2;
    previewShape.y = (dy >= 0 ? startY : startY + dy) + Math.abs(dy) / 2;
  } else if (currentTool === 'triangle') {
    previewShape = {
      type: 'triangle',
      x: dx >= 0 ? startX : drawPos.x,
      y: dy >= 0 ? startY : drawPos.y,
      width: Math.abs(dx),
      height: Math.abs(dy),
      fillColor: document.getElementById('fillColor').value,
      strokeColor: document.getElementById('strokeColor').value,
      lineWidth: parseInt(document.getElementById('lineWidth').value),
      lineStyle: currentLineStyle,
      showLabel: true
    };
  } else if (currentTool === 'wall') {
    var wallLen = Math.sqrt(dx*dx + dy*dy);
    var thicknessM = parseFloat(document.getElementById('wallThickness').value) || 0.24;
    var thicknessPx = m2px(thicknessM);
    var midX = startX + dx / 2, midY = startY + dy / 2;
    var angle = Math.atan2(dy, dx) * 180 / Math.PI;
    previewShape = {
      type: 'rect',
      x: midX - wallLen / 2,
      y: midY - thicknessPx / 2,
      width: wallLen,
      height: thicknessPx,
      fillColor: '#e8e0d0',
      strokeColor: document.getElementById('strokeColor').value,
      lineWidth: parseInt(document.getElementById('lineWidth').value),
      lineStyle: currentLineStyle,
      showLabel: true,
      rotation: angle
    };
  } else if (currentTool === 'door') {
    var doorLen = Math.sqrt(dx*dx + dy*dy);
    if (doorLen < 2 / zoomLevel) { previewShape = null; render(); return; }
    previewShape = {
      type: 'door',
      x: startX, y: startY,
      x2: drawPos.x, y2: drawPos.y,
      strokeColor: document.getElementById('strokeColor').value,
      lineWidth: parseInt(document.getElementById('lineWidth').value),
      lineStyle: currentLineStyle,
      showLabel: true
    };
  } else if (currentTool === 'window') {
    var winLen = Math.sqrt(dx*dx + dy*dy);
    var winThickM = 0.12;
    var winThickPx = m2px(winThickM);
    var winMidX = startX + dx / 2, winMidY = startY + dy / 2;
    var winAngle = Math.atan2(dy, dx) * 180 / Math.PI;
    previewShape = {
      type: 'window',
      x: winMidX - winLen / 2,
      y: winMidY - winThickPx / 2,
      width: winLen,
      height: winThickPx,
      strokeColor: document.getElementById('strokeColor').value,
      fillColor: '#d4e8f8',
      lineWidth: parseInt(document.getElementById('lineWidth').value),
      lineStyle: currentLineStyle,
      showLabel: true,
      rotation: winAngle
    };
  } else if (currentTool === 'dimension') {
    previewShape = {
      type: 'dimension',
      x: startX, y: startY,
      x2: drawPos.x, y2: drawPos.y,
      strokeColor: '#e74c3c',
      lineWidth: 1,
      lineStyle: 'solid',
      showLabel: true
    };
  } else if (currentTool === 'text') {
    previewShape = {
      type: 'text',
      x: dx >= 0 ? startX : drawPos.x,
      y: dy >= 0 ? startY : drawPos.y,
      text: '', textSize: 14,
      fontFamily: 'Microsoft YaHei', bold: false, italic: false,
      boxWidth: Math.abs(dx),
      boxHeight: Math.abs(dy),
      strokeColor: '#333333',
      fillColor: 'transparent',
      lineWidth: 1, lineStyle: 'solid',
      showLabel: false, locked: false
    };
  }

  render();
});

canvas.addEventListener('mouseup', e => {
  if (isPanning) {
    isPanning = false;
    canvas.style.cursor = spaceDown ? 'grab' : '';
    return;
  }

  if (currentTool === 'select') {
    // 完成框选
    if (isMarquee && marqueeStart && marqueeEnd) {
      const mx = Math.min(marqueeStart.x, marqueeEnd.x);
      const my = Math.min(marqueeStart.y, marqueeEnd.y);
      const mw = Math.abs(marqueeEnd.x - marqueeStart.x);
      const mh = Math.abs(marqueeEnd.y - marqueeStart.y);
      if (mw > 3 || mh > 3) {
        shapes.forEach(s => {
          if (shapeInRect(s, mx, my, mw, mh)) selectedIds.add(s.id);
        });
      }
      isMarquee = false;
      marqueeStart = null;
      marqueeEnd = null;
    }
    if (isRotating) {
      isRotating = false;
      rotateTarget = null;
      rotateCenter = null;
      rotateStartAngle = 0;
      rotateStartRotation = 0;
      saveCurrentProject();
    }
    isDragging = false;
    isResizing = false;
    resizeHandle = null;
    wrap.classList.remove('dragging');
    updatePropsPanel();
    render();
    return;
  }

  if (!isDrawing) return;
  isDrawing = false;

  if (previewShape) {
    const minPx = 5 / zoomLevel;
    let valid = true;

    if (previewShape.type === 'text') {
      // 文本：短拖（<3px）视为点击 = 自适应宽度文本框；长拖 = 固定宽度文本框
      if (previewShape.boxWidth < 3 / zoomLevel && previewShape.boxHeight < 3 / zoomLevel) {
        previewShape.boxWidth = 0;
        previewShape.boxHeight = 0;
      }
      valid = true;
    }

    if (previewShape.type === 'rect' && (previewShape.width < minPx || previewShape.height < minPx)) valid = false;
    if (previewShape.type === 'door') { var dvl = Math.sqrt((previewShape.x2-previewShape.x)**2 + (previewShape.y2-previewShape.y)**2); if (dvl < minPx) valid = false; }
    if (previewShape.type === 'window' && (previewShape.width < minPx || previewShape.height < 1 / zoomLevel)) valid = false;
    if (previewShape.type === 'dimension') { var ddl = Math.sqrt((previewShape.x2-previewShape.x)**2 + (previewShape.y2-previewShape.y)**2); if (ddl < minPx) valid = false; }
    if (previewShape.type === 'line' || previewShape.type === 'arrow') {
      const dx = previewShape.x2 - previewShape.x, dy = previewShape.y2 - previewShape.y;
      if (Math.sqrt(dx*dx + dy*dy) < minPx) valid = false;
    }
    if (previewShape.type === 'circle' && ((previewShape.rx || 0) < minPx * 0.6 || (previewShape.ry || 0) < minPx * 0.6)) valid = false;
    if (previewShape.type === 'triangle' && (previewShape.width < minPx || previewShape.height < minPx)) valid = false;

    if (valid) {
      saveState();
      previewShape.id = nextId++;
      shapes.push(previewShape);
      selectedIds.clear();
      selectedIds.add(previewShape.id);
      updatePropsPanel();
      if (previewShape.type === 'text') {
        setTimeout(() => startTextEdit(previewShape.id, previewShape.x, previewShape.y), 50);
      }
    }
    previewShape = null;
    render();
  }

  document.getElementById('statusCount').textContent = t('status.count') + ': ' + shapes.length;
});

// 阻止中键默认行为
canvas.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });

// 触摸支持
canvas.addEventListener('touchstart', e => { e.preventDefault(); const t = e.touches[0]; canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: t.clientX, clientY: t.clientY })); }, { passive: false });
canvas.addEventListener('touchmove', e => { e.preventDefault(); const t = e.touches[0]; canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: t.clientX, clientY: t.clientY })); }, { passive: false });
canvas.addEventListener('touchend', e => { e.preventDefault(); canvas.dispatchEvent(new MouseEvent('mouseup', {})); }, { passive: false });

// ============== 方向键移动 ==============
function moveSelected(key, shift) {
  // 组内子图形的方向键移动
  if (selectedGroupChild && _selectedGroup) {
    saveState();
    const step = shift ? 1 : getGridSize();
    let dx = 0, dy = 0;
    if (key === 'arrowleft') dx = -step;
    else if (key === 'arrowright') dx = step;
    else if (key === 'arrowup') dy = -step;
    else if (key === 'arrowdown') dy = step;
    const s = selectedGroupChild;
    if (s.type === 'line' || s.type === 'arrow' || s.type === 'door' || s.type === 'dimension') {
      s.x += dx; s.y += dy; s.x2 += dx; s.y2 += dy;
    } else if (s.type === 'polygon' && s.points) {
      s.points.forEach(function(p) { p.x += dx; p.y += dy; });
    } else {
      s.x += dx; s.y += dy;
    }
    var nb = computeGroupBounds(_selectedGroup.children);
    _selectedGroup.x = nb.x; _selectedGroup.y = nb.y; _selectedGroup.width = nb.w; _selectedGroup.height = nb.h;
    updatePropsPanel();
    render();
    return;
  }
  if (selectedIds.size === 0) return;
  const movables = getSelectedShapes().filter(s => !s.locked);
  if (!movables.length) return;
  saveState();
  const step = shift ? 1 : getGridSize();
  let dx = 0, dy = 0;
  if (key === 'arrowleft') dx = -step;
  else if (key === 'arrowright') dx = step;
  else if (key === 'arrowup') dy = -step;
  else if (key === 'arrowdown') dy = step;
  movables.forEach(s => {
    if (s.type === 'line' || s.type === 'arrow' || s.type === 'dimension') { s.x += dx; s.y += dy; s.x2 += dx; s.y2 += dy; }
    else if (s.type === 'polygon' && s.points) { s.points.forEach(p => { p.x += dx; p.y += dy; }); }
    else if (s.type === 'group') {
      s.x += dx; s.y += dy;
      s.children.forEach(function(c) {
        if (c.type === 'line' || c.type === 'arrow' || c.type === 'door' || c.type === 'dimension') { c.x += dx; c.y += dy; c.x2 += dx; c.y2 += dy; }
        else if (c.type === 'polygon' && c.points) { c.points.forEach(function(p) { p.x += dx; p.y += dy; }); }
        else { c.x += dx; c.y += dy; }
      });
    }
    else { s.x += dx; s.y += dy; }
  });
  updatePropsPanel();
  render();
}

// 双击编辑文字
canvas.addEventListener('dblclick', e => {
  const pos = getMousePos(e);
  const hit = hitTest(pos.x, pos.y);
  if (hit && hit.type === 'text') {
    selectedIds.clear();
    selectedIds.add(hit.id);
    updatePropsPanel();
    startTextEdit(hit.id, hit.x, hit.y);
  }
  // Double-click to finish polygon
  if (currentTool === 'polygon' && polygonPoints.length >= 3) {
    // Remove the last vertex added by the second click of the double-click
    polygonPoints.pop();
    if (polygonPoints.length >= 3) {
      saveState();
      const shape = makePolygonShape(polygonPoints);
      shapes.push(shape);
      selectedIds.clear();
      selectedIds.add(shape.id);
      polygonPoints = [];
      updatePropsPanel();
      render();
      document.getElementById('statusCount').textContent = t('status.count') + ': ' + shapes.length;
    }
  }
});

// ============== 删除选中 ==============
function deleteSelected() {
  // 删除组内子图形
  if (selectedGroupChild && _selectedGroup) {
    saveState();
    _selectedGroup.children = _selectedGroup.children.filter(function(c) { return c !== selectedGroupChild; });
    // 重新计算组的包围盒
    if (_selectedGroup.children.length > 0) {
      var nb = computeGroupBounds(_selectedGroup.children);
      _selectedGroup.x = nb.x; _selectedGroup.y = nb.y; _selectedGroup.width = nb.w; _selectedGroup.height = nb.h;
    } else {
      // 组内没有子图形了，删除组
      shapes = shapes.filter(function(s) { return s.id !== _selectedGroup.id; });
      selectedIds.delete(_selectedGroup.id);
    }
    selectedGroupChild = null; _selectedGroup = null;
    updatePropsPanel();
    render();
    document.getElementById('statusCount').textContent = t('status.count') + ': ' + shapes.length;
    return;
  }
  if (selectedIds.size === 0) return;
  if (editingTextId !== null && selectedIds.has(editingTextId)) commitTextEdit();
  saveState();
  // Flatten groups before deleting — keep children of deleted groups
  var idsToDelete = new Set(selectedIds);
  var newShapes = [];
  shapes.forEach(function(s) {
    if (idsToDelete.has(s.id)) {
      if (s.type === 'group') { s.children.forEach(function(c) { newShapes.push(c); }); }
    } else { newShapes.push(s); }
  });
  shapes = newShapes;
  selectedIds.clear();
  updatePropsPanel();
  render();
  document.getElementById('statusCount').textContent = t('status.count') + ': ' + shapes.length;
}

// ============== 编组/解组 ==============
function getShapeBounds(s) {
  if (s.type === 'rect' || s.type === 'wall' || s.type === 'window') return { x: s.x, y: s.y, w: s.width || 0, h: s.height || 0 };
  if (s.type === 'circle') return { x: s.x - (s.rx || 0), y: s.y - (s.ry || 0), w: (s.rx || 0) * 2, h: (s.ry || 0) * 2 };
  if (s.type === 'line' || s.type === 'arrow' || s.type === 'door' || s.type === 'dimension') {
    var lx = Math.min(s.x, s.x2), ly = Math.min(s.y, s.y2);
    return { x: lx, y: ly, w: Math.abs(s.x2 - s.x), h: Math.abs(s.y2 - s.y) };
  }
  if (s.type === 'polygon' && s.points) {
    var pb = getPolygonBounds(s.points);
    return { x: pb.x, y: pb.y, w: pb.width, h: pb.height };
  }
  if (s.type === 'triangle') return { x: s.x - (s.width || 0) / 2, y: s.y - (s.height || 0) / 2, w: s.width || 0, h: s.height || 0 };
  if (s.type === 'text') { var tb = getTextBounds(s); return { x: s.x, y: s.y, w: tb.tw, h: tb.th }; }
  if (s.type === 'measure') return { x: Math.min(s.x, s.x2), y: Math.min(s.y, s.y2), w: Math.abs(s.x2 - s.x), h: Math.abs(s.y2 - s.y) };
  if (s.type === 'group') return { x: s.x, y: s.y, w: s.width || 0, h: s.height || 0 };
  return { x: s.x || 0, y: s.y || 0, w: s.width || 0, h: s.height || 0 };
}
function computeGroupBounds(children) {
  if (!children || children.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  children.forEach(function(c) {
    var b = getShapeBounds(c);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.w > maxX) maxX = b.x + b.w;
    if (b.y + b.h > maxY) maxY = b.y + b.h;
  });
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
function groupShapes() {
  var sel = getSelectedShapes();
  if (sel.length < 2) return;
  saveState();
  selectedGroupChild = null; _selectedGroup = null;
  var children = sel.map(function(s) { return JSON.parse(JSON.stringify(s)); });
  var bounds = computeGroupBounds(children);
  // Remove original shapes
  var ids = new Set(sel.map(function(s) { return s.id; }));
  shapes = shapes.filter(function(s) { return !ids.has(s.id); });
  selectedIds.clear();
  // Create group
  var group = {
    type: 'group', id: nextId++, x: bounds.x, y: bounds.y, width: bounds.w, height: bounds.h,
    children: children, fillColor: 'none', strokeColor: '#1a73e8', lineWidth: 1.5, lineStyle: 'dashed',
    showLabel: true, locked: false
  };
  shapes.push(group);
  selectedIds.add(group.id);
  updatePropsPanel(); render();
}
function ungroupShapes() {
  var s = singleSelected();
  if (!s || s.type !== 'group') return;
  saveState();
  selectedGroupChild = null; _selectedGroup = null;
  // Add children back to shapes and select them
  s.children.forEach(function(c) { shapes.push(c); selectedIds.add(c.id); });
  shapes = shapes.filter(function(x) { return x.id !== s.id; });
  updatePropsPanel(); render();
}
function flattenGroup(s) {
  if (s.type !== 'group') return [s];
  var result = [];
  (s.children || []).forEach(function(c) { result = result.concat(flattenGroup(c)); });
  return result;
}
function hitTestGroup(gx, gy, group) {
  for (var i = group.children.length - 1; i >= 0; i--) {
    var c = group.children[i];
    if (c.type === 'group') { if (hitTestGroup(gx, gy, c)) return true; }
    else if (hitTestShape(gx, gy, c)) return true;
  }
  return false;
}
function hitTestGroupChild(gx, gy, group) {
  for (var i = group.children.length - 1; i >= 0; i--) {
    var c = group.children[i];
    if (c.type === 'group') { var nested = hitTestGroupChild(gx, gy, c); if (nested) return nested; }
    else if (hitTestShape(gx, gy, c)) return c;
  }
  return null;
}
function hitTestShape(x, y, s) {
  // Simplified hit test for a single shape (used by groups)
  var lx = x, ly = y;
  var noStroke = !s.strokeColor || s.strokeColor === 'none';
  if (s.type === 'rect' || s.type === 'wall' || s.type === 'window') {
    return lx >= s.x && lx <= s.x + s.width && ly >= s.y && ly <= s.y + s.height;
  } else if (s.type === 'line' || s.type === 'arrow' || s.type === 'door' || s.type === 'dimension') {
    if (noStroke) return false;
    return pointToLineDist(lx, ly, s.x, s.y, s.x2, s.y2) < 2;
  } else if (s.type === 'circle') {
    var cx = s.x, cy = s.y, rx = s.rx || 0, ry = s.ry || 0;
    return (lx - cx) * (lx - cx) / (rx * rx) + (ly - cy) * (ly - cy) / (ry * ry) <= 1;
  } else if (s.type === 'triangle') {
    var hw2 = (s.width || 0) / 2, hh2 = (s.height || 0) / 2;
    return lx >= s.x - hw2 && lx <= s.x + hw2 && ly >= s.y - hh2 && ly <= s.y + hh2;
  } else if (s.type === 'polygon' && s.points) {
    return pointInPolygon(lx, ly, s.points);
  } else if (s.type === 'text') {
    var tb2 = getTextBounds(s);
    return lx >= s.x && lx <= s.x + tb2.tw && ly >= s.y && ly <= s.y + tb2.th;
  }
  return false;
}

// ============== 渲染 ==============
function render() {
  const w = canvas.width, h = canvas.height;
  const grid = getGridSize();
  updatePixelsPerMeter();

  ctx.clearRect(0, 0, w, h);

  // 白色背景
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // 应用缩放和平移
  ctx.save();
  ctx.translate(panX, panY);
  ctx.scale(zoomLevel, zoomLevel);

  // 网格
  ctx.strokeStyle = '#e0e0e0';
  ctx.lineWidth = 0.5 / zoomLevel;
  ctx.setLineDash([]);
  const startX = -panX / zoomLevel;
  const startY = -panY / zoomLevel;
  const endX = (w - panX) / zoomLevel;
  const endY = (h - panY) / zoomLevel;
  const gs = grid;
  const gx0 = Math.floor(startX / gs) * gs;
  const gy0 = Math.floor(startY / gs) * gs;
  for (let x = gx0; x <= endX; x += gs) {
    ctx.beginPath(); ctx.moveTo(x, startY); ctx.lineTo(x, endY); ctx.stroke();
  }
  for (let y = gy0; y <= endY; y += gs) {
    ctx.beginPath(); ctx.moveTo(startX, y); ctx.lineTo(endX, y); ctx.stroke();
  }

  // 绘制所有图形（跳过隐藏的）
  shapes.forEach(s => { if (!s._hidden) drawShape(s, selectedIds.has(s.id)); });
  // 隐藏图形半透明绘制
  shapes.forEach(s => { if (s._hidden) { ctx.globalAlpha = 0.15; drawShape(s, false); ctx.globalAlpha = 1; } });

  // 多边形绘制中的顶点和线
  if (currentTool === 'polygon' && polygonPoints.length > 0) {
    ctx.save();
    ctx.fillStyle = '#1a73e8';
    ctx.strokeStyle = '#1a73e8';
    ctx.lineWidth = 1.5 / zoomLevel;
    ctx.setLineDash([4 / zoomLevel, 3 / zoomLevel]);
    // Draw lines between vertices
    ctx.beginPath();
    ctx.moveTo(polygonPoints[0].x, polygonPoints[0].y);
    for (let i = 1; i < polygonPoints.length; i++) {
      ctx.lineTo(polygonPoints[i].x, polygonPoints[i].y);
    }
    ctx.stroke();
    // Draw preview line from last vertex to mouse (only if we have mouse pos from recent mousemove)
    ctx.setLineDash([]);
    // Draw vertices
    const vr = 3 / zoomLevel;
    polygonPoints.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, vr, 0, Math.PI * 2);
      ctx.fill();
    });
    // Highlight first vertex
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath();
    ctx.arc(polygonPoints[0].x, polygonPoints[0].y, vr + 1 / zoomLevel, 0, Math.PI * 2);
    ctx.fill();
    // Preview line from last vertex to mouse
    if (polygonMousePos && polygonPoints.length >= 1) {
      const last = polygonPoints[polygonPoints.length - 1];
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 1 / zoomLevel;
      ctx.setLineDash([3 / zoomLevel, 3 / zoomLevel]);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(polygonMousePos.x, polygonMousePos.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // 预览
  if (previewShape) drawShape(previewShape, false, true);

  // 标注
  shapes.forEach(s => { if (s.showLabel) drawLabel(s); });
  if (previewShape && previewShape.showLabel) drawLabel(previewShape);

  // 文字（标注上方）
  shapes.forEach(s => drawShapeText(s));
  if (previewShape) drawShapeText(previewShape);

  // 框选矩形
  if (isMarquee && marqueeStart && marqueeEnd) {
    const mx = Math.min(marqueeStart.x, marqueeEnd.x);
    const my = Math.min(marqueeStart.y, marqueeEnd.y);
    const mw = Math.abs(marqueeEnd.x - marqueeStart.x);
    const mh = Math.abs(marqueeEnd.y - marqueeStart.y);
    ctx.fillStyle = 'rgba(26,115,232,0.1)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = '#1a73e8';
    ctx.lineWidth = 1 / zoomLevel;
    ctx.setLineDash([4 / zoomLevel, 3 / zoomLevel]);
    ctx.strokeRect(mx, my, mw, mh);
    ctx.setLineDash([]);
  }

  // 测距覆盖层
  if (measureStart && measureEnd) {
    const dx = measureEnd.x - measureStart.x;
    const dy = measureEnd.y - measureStart.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const distM = px2m(dist);

    // 虚线
    ctx.save();
    ctx.setLineDash([6 / zoomLevel, 4 / zoomLevel]);
    ctx.strokeStyle = '#e74c3c';
    ctx.lineWidth = 1.5 / zoomLevel;
    ctx.beginPath();
    ctx.moveTo(measureStart.x, measureStart.y);
    ctx.lineTo(measureEnd.x, measureEnd.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 端点
    const r = 4 / zoomLevel;
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath(); ctx.arc(measureStart.x, measureStart.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(measureEnd.x, measureEnd.y, r, 0, Math.PI * 2); ctx.fill();

    // 距离标签
    const fontSize = 13 / zoomLevel;
    ctx.font = `bold ${fontSize}px "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    const mx = (measureStart.x + measureEnd.x) / 2;
    const my = (measureStart.y + measureEnd.y) / 2;
    const label = `${distM.toFixed(2)}m`;

    ctx.fillStyle = '#000';
    ctx.fillText(label, mx, my - 6 / zoomLevel);

    ctx.restore();
  }

  ctx.restore();

  document.getElementById('statusCount').textContent = t('status.count') + ': ' + shapes.length;
  updateLayerPanel();
}

// ============== 图层面板 ==============
function getLayerIcon(s) {
  var icons = { rect: '▬', line: '╱', arrow: '➤', circle: '◯', triangle: '△', polygon: '⬠', text: 'T', measure: '📏', dimension: '↔', wall: '▉', door: '🚪', window: '🪟' };
  return icons[s.type] || '●';
}
function getLayerName(s) {
  if (s.text) return s.text.substring(0, 20);
  if (s.type === 'dimension') return t('info.dim') + ' ' + (s.label || '');
  var names = { rect: '矩形', line: '线条', arrow: '箭头', circle: '椭圆', triangle: '三角形', polygon: '多边形', text: '文字', measure: '测距', wall: '墙体', door: '门', window: '窗户' };
  return (names[s.type] || s.type) + ' #' + s.id;
}
function updateLayerPanel() {
  var list = document.getElementById('layerList');
  if (!list) return;
  var html = '';
  for (var i = shapes.length - 1; i >= 0; i--) {
    var s = shapes[i];
    var active = selectedIds.has(s.id) ? ' active' : '';
    var visClass = s._hidden ? ' hidden' : '';
    var lockIcon = s.locked ? ' 🔒' : '';
    var name = getLayerName(s);
    html += '<div class="layer-item' + active + '" data-id="' + s.id + '" draggable="true">';
    html += '<span class="layer-vis' + visClass + '" data-action="vis">' + (s._hidden ? '◌' : '👁') + '</span>';
    html += '<span class="layer-icon">' + getLayerIcon(s) + '</span>';
    html += '<span class="layer-name">' + escapeHtml(name) + '</span>';
    html += '<span class="layer-lock">' + lockIcon + '</span>';
    html += '</div>';
  }
  list.innerHTML = html;
  document.getElementById('layerCount').textContent = shapes.length;
  list.querySelectorAll('.layer-item').forEach(function(item) {
    item.addEventListener('click', function(e) {
      var sid = parseInt(this.dataset.id);
      if (e.target.dataset.action === 'vis') { toggleLayerVisibility(sid); return; }
      if (e.ctrlKey || e.metaKey) {
        if (selectedIds.has(sid)) selectedIds.delete(sid); else selectedIds.add(sid);
      } else { selectedIds.clear(); selectedIds.add(sid); }
      updateLayerPanel(); updatePropsPanel(); render();
    });
    item.addEventListener('dragstart', function(e) { e.dataTransfer.setData('text/plain', this.dataset.id); this.style.opacity = '0.5'; });
    item.addEventListener('dragend', function(e) { this.style.opacity = '1'; list.querySelectorAll('.layer-item').forEach(function(el) { el.classList.remove('drag-over'); }); });
    item.addEventListener('dragover', function(e) { e.preventDefault(); this.classList.add('drag-over'); });
    item.addEventListener('dragleave', function(e) { this.classList.remove('drag-over'); });
    item.addEventListener('drop', function(e) {
      e.preventDefault(); this.classList.remove('drag-over');
      var fromId = parseInt(e.dataTransfer.getData('text/plain'));
      var toId = parseInt(this.dataset.id);
      if (fromId !== toId) reorderLayer(fromId, toId);
    });
  });
}
function toggleLayerVisibility(sid) {
  var s = shapes.find(function(x) { return x.id === sid; });
  if (s) { s._hidden = !s._hidden; updateLayerPanel(); render(); }
}
function reorderLayer(fromId, toId) {
  var fromIdx = shapes.findIndex(function(x) { return x.id === fromId; });
  var toIdx = shapes.findIndex(function(x) { return x.id === toId; });
  if (fromIdx < 0 || toIdx < 0) return;
  saveState();
  var s = shapes.splice(fromIdx, 1)[0];
  shapes.splice(toIdx, 0, s);
  updateLayerPanel(); render();
}

// ============== 旋转辅助函数 ==============
function isRotatable(s) {
  return s.type === 'rect' || s.type === 'triangle' || s.type === 'circle' || s.type === 'text' || s.type === 'polygon' || s.type === 'window';
}
function shapeCenter(s) {
  if (s.type === 'rect' || s.type === 'triangle') {
    return { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  } else if (s.type === 'circle') {
    return { x: s.x, y: s.y };
  } else if (s.type === 'text') {
    const { tw, th } = getTextBounds(s);
    return { x: s.x + tw / 2, y: s.y + th / 2 };
  } else if (s.type === 'door') {
    return { x: (s.x + s.x2) / 2, y: (s.y + s.y2) / 2 };
  } else if (s.type === 'window') {
    return { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  } else if (s.type === 'polygon' && s.points) {
    const b = getPolygonBounds(s.points);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }
  return { x: s.x, y: s.y };
}
function applyShapeRotation(ctx, s) {
  if (!s.rotation) return;
  const c = shapeCenter(s);
  ctx.translate(c.x, c.y);
  ctx.rotate(s.rotation * Math.PI / 180);
  ctx.translate(-c.x, -c.y);
}
function worldToLocal(px, py, s) {
  if (!s.rotation) return { x: px, y: py };
  const c = shapeCenter(s);
  const rad = -s.rotation * Math.PI / 180;
  const dx = px - c.x, dy = py - c.y;
  return {
    x: c.x + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: c.y + dx * Math.sin(rad) + dy * Math.cos(rad)
  };
}
function localToWorld(lx, ly, s) {
  if (!s.rotation) return { x: lx, y: ly };
  const c = shapeCenter(s);
  const rad = s.rotation * Math.PI / 180;
  const dx = lx - c.x, dy = ly - c.y;
  return {
    x: c.x + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: c.y + dx * Math.sin(rad) + dy * Math.cos(rad)
  };
}

// 绘制组内子图形的选中边框和手柄
function drawChildSelection(s) {
  const off = 3 / zoomLevel;
  ctx.save();
  if (isRotatable(s) && s.rotation) {
    const c = shapeCenter(s);
    ctx.translate(c.x, c.y);
    ctx.rotate(s.rotation * Math.PI / 180);
    ctx.translate(-c.x, -c.y);
  }
  // 选中虚线框
  ctx.setLineDash([4 / zoomLevel, 3 / zoomLevel]);
  ctx.strokeStyle = '#1a73e8';
  ctx.lineWidth = 1.5 / zoomLevel;
  if (s.type === 'rect' || s.type === 'wall' || s.type === 'window') {
    ctx.strokeRect(s.x - off, s.y - off, s.width + off * 2, s.height + off * 2);
  } else if (s.type === 'circle') {
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, (s.rx || 1) + off, (s.ry || 1) + off, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (s.type === 'triangle') {
    ctx.strokeRect(s.x - off, s.y - off, s.width + off * 2, s.height + off * 2);
  } else if (s.type === 'text') {
    const tb = getTextBounds(s);
    ctx.strokeRect(s.x - off, s.y - off, tb.tw + off * 2, tb.th + off * 2);
  } else if (s.type === 'polygon' && s.points) {
    const ub = getPolygonBounds(s.points);
    ctx.strokeRect(ub.x - off, ub.y - off, ub.width + off * 2, ub.height + off * 2);
  } else if (s.type === 'door' || s.type === 'line' || s.type === 'arrow' || s.type === 'dimension') {
    const minX = Math.min(s.x, s.x2 || s.x) - off;
    const minY = Math.min(s.y, s.y2 || s.y) - off;
    const w = Math.abs((s.x2 || s.x) - s.x) + off * 2;
    const h = Math.abs((s.y2 || s.y) - s.y) + off * 2;
    ctx.strokeRect(minX, minY, Math.max(w, off * 2), Math.max(h, off * 2));
  }
  if (isRotatable(s)) ctx.restore();
  // 手柄
  ctx.setLineDash([]);
  const hs = 4 / zoomLevel;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#1a73e8';
  ctx.lineWidth = 1.5 / zoomLevel;
  if (s.type === 'line' || s.type === 'arrow' || s.type === 'door' || s.type === 'dimension') {
    ctx.beginPath(); ctx.arc(s.x, s.y, hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(s.x2, s.y2, hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    for (const h of getHandles(s)) {
      if (h.id === 'rotate') {
        const c = shapeCenter(s);
        const topY = (s.type === 'polygon' && s.points) ? getPolygonBounds(s.points).y : s.y;
        const topLocal = { x: c.x, y: topY };
        const topWorld = s.rotation ? localToWorld(topLocal.x, topLocal.y, s) : topLocal;
        ctx.beginPath();
        ctx.moveTo(topWorld.x, topWorld.y);
        ctx.lineTo(h.x, h.y);
        ctx.strokeStyle = '#1a73e8';
        ctx.lineWidth = 1 / zoomLevel;
        ctx.stroke();
        ctx.fillStyle = '#1a73e8';
        ctx.beginPath(); ctx.arc(h.x, h.y, hs, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
        ctx.strokeRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
      }
    }
  }
  ctx.restore();
}

// 组内子图形缩放逻辑
function resizeChildShape(s, lstart, handle, dx, dy, lpos) {
  if (s.type === 'rect' || s.type === 'wall') {
    const rs = lstart.shape;
    let nx = rs.x, ny = rs.y, nw = rs.width, nh = rs.height;
    if (handle.includes('l')) { nx = rs.x + dx; nw = rs.width - dx; }
    if (handle.includes('r')) { nw = rs.width + dx; }
    if (handle.includes('t')) { ny = rs.y + dy; nh = rs.height - dy; }
    if (handle.includes('b')) { nh = rs.height + dy; }
    if (nw < 0) { nx += nw; nw = -nw; }
    if (nh < 0) { ny += nh; nh = -nh; }
    s.x = nx; s.y = ny; s.width = Math.max(1, nw); s.height = Math.max(1, nh);
  } else if (s.type === 'circle') {
    if (handle === 'e' || handle === 'w') { s.rx = Math.max(1, Math.abs(lpos.x - s.x)); }
    else if (handle === 'n' || handle === 's') { s.ry = Math.max(1, Math.abs(lpos.y - s.y)); }
    else { s.rx = Math.max(1, Math.abs(lpos.x - s.x)); s.ry = Math.max(1, Math.abs(lpos.y - s.y)); }
  } else if (s.type === 'line' || s.type === 'arrow' || s.type === 'door' || s.type === 'dimension') {
    if (handle === 'p1') { s.x = lpos.x; s.y = lpos.y; }
    else if (handle === 'p2') { s.x2 = lpos.x; s.y2 = lpos.y; }
  } else if (s.type === 'triangle') {
    const rs = lstart.shape;
    let nx = rs.x, ny = rs.y, nw = rs.width, nh = rs.height;
    if (handle.includes('l')) { nx = rs.x + dx; nw = rs.width - dx; }
    if (handle.includes('r')) { nw = rs.width + dx; }
    if (handle.includes('t')) { ny = rs.y + dy; nh = rs.height - dy; }
    if (handle.includes('b')) { nh = rs.height + dy; }
    if (nw < 0) { nx += nw; nw = -nw; }
    if (nh < 0) { ny += nh; nh = -nh; }
    s.x = nx; s.y = ny; s.width = Math.max(1, nw); s.height = Math.max(1, nh);
  } else if (s.type === 'polygon' && s.points) {
    const rs = lstart.shape;
    const ob = getPolygonBounds(rs.points);
    let nx = ob.x, ny = ob.y, nw = ob.width, nh = ob.height;
    if (handle.includes('l')) { nx = ob.x + dx; nw = ob.width - dx; }
    if (handle.includes('r')) { nw = ob.width + dx; }
    if (handle.includes('t')) { ny = ob.y + dy; nh = ob.height - dy; }
    if (handle.includes('b')) { nh = ob.height + dy; }
    if (nw < 1) nw = 1; if (nh < 1) nh = 1;
    const sx = nw / ob.width, sy = nh / ob.height;
    const offx = nx - ob.x * sx, offy = ny - ob.y * sy;
    s.points = rs.points.map(function(p) { return { x: p.x * sx + offx, y: p.y * sy + offy }; });
  } else if (s.type === 'window') {
    const rs = lstart.shape;
    let nx = rs.x, ny = rs.y, nw = rs.width, nh = rs.height;
    if (handle.includes('l')) { nx = rs.x + dx; nw = rs.width - dx; }
    if (handle.includes('r')) { nw = rs.width + dx; }
    if (nw < 0) { nx += nw; nw = -nw; }
    s.x = nx; s.y = rs.y; s.width = Math.max(1, nw); s.height = rs.height;
  } else if (s.type === 'text') {
    const rs = lstart.shape;
    const tw = Math.max(20, rs.boxWidth || 40);
    const th = Math.max(20, rs.boxHeight || 20);
    let nx = rs.x, ny = rs.y, nw = tw, nh = th;
    if (handle.includes('l')) { nx = rs.x + dx; nw = tw - dx; }
    if (handle.includes('r')) { nw = tw + dx; }
    if (handle.includes('t')) { ny = rs.y + dy; nh = th - dy; }
    if (handle.includes('b')) { nh = th + dy; }
    if (nw < 0) { nx += nw; nw = -nw; }
    if (nh < 0) { ny += nh; nh = -nh; }
    s.x = nx; s.y = ny;
    s.boxWidth = Math.max(1, Math.round(nw));
    s.boxHeight = Math.max(1, Math.round(nh));
  }
}

function drawShape(s, selected, preview) {
  ctx.save();
  if (preview) ctx.globalAlpha = 0.6;

  if (s.type === 'group') {
    ctx.setLineDash([6 / zoomLevel, 4 / zoomLevel]);
    ctx.lineWidth = 1.5 / zoomLevel;
    ctx.strokeStyle = selected ? '#1a73e8' : '#aaa';
    ctx.fillStyle = 'transparent';
    ctx.beginPath();
    ctx.rect(s.x, s.y, s.width, s.height);
    ctx.stroke();
    ctx.setLineDash([]);
    s.children.forEach(function(c) { drawShape(c, false, false); });
    // 绘制组内子图形的选中状态
    if (selected && selectedGroupChild && _selectedGroup && _selectedGroup.id === s.id) {
      drawChildSelection(selectedGroupChild);
    }
    ctx.restore();
    return;
  }

  const noStroke = !s.strokeColor || s.strokeColor === 'none';
  if (s.lineStyle === 'dashed' && !noStroke) ctx.setLineDash([8 / zoomLevel, 4 / zoomLevel]);
  else ctx.setLineDash([]);
  ctx.lineWidth = s.lineWidth / zoomLevel;
  ctx.strokeStyle = noStroke ? 'transparent' : s.strokeColor;
  ctx.fillStyle = s.fillColor || 'transparent';

  // Apply rotation for rotatable shapes
  if (isRotatable(s)) { ctx.save(); applyShapeRotation(ctx, s); }

  if (s.type === 'door') {
    var dpx = s.x2 - s.x, dpy = s.y2 - s.y;
    var dlen2 = Math.sqrt(dpx*dpx + dpy*dpy);
    if (dlen2 < 1) { ctx.restore(); if (isRotatable(s)) ctx.restore(); return; }
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
    var panelAngle = Math.atan2(dpy, dpx);
    var arcRadius = dlen2 * 0.8;
    ctx.beginPath();
    ctx.arc(s.x, s.y, arcRadius, panelAngle, panelAngle + Math.PI / 2);
    ctx.strokeStyle = s.strokeColor || '#333';
    ctx.lineWidth = (s.lineWidth || 1) / zoomLevel * 0.6;
    ctx.setLineDash([3 / zoomLevel, 2 / zoomLevel]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (s.type === 'window') {
    var noStrokeW = !s.strokeColor || s.strokeColor === 'none';
    if (s.fillColor && s.fillColor !== 'transparent') ctx.fillRect(s.x, s.y, s.width, s.height);
    if (!noStrokeW) ctx.strokeRect(s.x, s.y, s.width, s.height);
    ctx.strokeStyle = s.strokeColor || '#333';
    ctx.lineWidth = (s.lineWidth || 1) / zoomLevel * 0.5;
    var midWY = s.y + s.height / 2;
    ctx.beginPath();
    ctx.moveTo(s.x + 2 / zoomLevel, midWY);
    ctx.lineTo(s.x + s.width - 2 / zoomLevel, midWY);
    ctx.stroke();
  } else if (s.type === 'dimension') {
    var ddx = s.x2 - s.x, ddy = s.y2 - s.y;
    var dlen = Math.sqrt(ddx*ddx + ddy*ddy);
    if (dlen < 1) { ctx.restore(); if (isRotatable(s)) ctx.restore(); return; }
    var angle = Math.atan2(ddy, ddx);
    var arrowSize = 8 / zoomLevel;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x2, s.y2);
    ctx.strokeStyle = s.strokeColor || '#e74c3c';
    ctx.lineWidth = (s.lineWidth || 1) / zoomLevel;
    if (s.lineStyle === 'dashed') ctx.setLineDash([5 / zoomLevel, 3 / zoomLevel]);
    else ctx.setLineDash([]);
    ctx.stroke();
    ctx.setLineDash([]);
    var extLen = 10 / zoomLevel;
    ctx.strokeStyle = s.strokeColor || '#e74c3c';
    ctx.lineWidth = 0.8 / zoomLevel;
    ctx.setLineDash([2 / zoomLevel, 2 / zoomLevel]);
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(angle + Math.PI/2) * extLen, s.y - Math.sin(angle + Math.PI/2) * extLen);
    ctx.lineTo(s.x + Math.cos(angle + Math.PI/2) * extLen, s.y + Math.sin(angle + Math.PI/2) * extLen);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x2 - Math.cos(angle + Math.PI/2) * extLen, s.y2 - Math.sin(angle + Math.PI/2) * extLen);
    ctx.lineTo(s.x2 + Math.cos(angle + Math.PI/2) * extLen, s.y2 + Math.sin(angle + Math.PI/2) * extLen);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = s.strokeColor || '#e74c3c';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - arrowSize * Math.cos(angle - Math.PI/6), s.y - arrowSize * Math.sin(angle - Math.PI/6));
    ctx.lineTo(s.x - arrowSize * Math.cos(angle + Math.PI/6), s.y - arrowSize * Math.sin(angle + Math.PI/6));
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s.x2, s.y2);
    ctx.lineTo(s.x2 + arrowSize * Math.cos(angle - Math.PI/6), s.y2 + arrowSize * Math.sin(angle - Math.PI/6));
    ctx.lineTo(s.x2 + arrowSize * Math.cos(angle + Math.PI/6), s.y2 + arrowSize * Math.sin(angle + Math.PI/6));
    ctx.closePath();
    ctx.fill();
    var distM = px2m(dlen);
    var text = distM.toFixed(2) + 'm';
    var fontSize = 11 / zoomLevel;
    ctx.font = fontSize + 'px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#c0392b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    var mx = (s.x + s.x2) / 2, my = (s.y + s.y2) / 2;
    var textOffX = -Math.sin(angle) * 8 / zoomLevel;
    var textOffY = Math.cos(angle) * 8 / zoomLevel;
    var m2 = ctx.measureText(text);
    var pad2 = 3 / zoomLevel, h2 = 7 / zoomLevel;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(mx + textOffX - m2.width/2 - pad2, my + textOffY - h2*1.5, m2.width + pad2*2, h2*2);
    ctx.fillStyle = '#c0392b';
    ctx.fillText(text, mx + textOffX, my + textOffY);
  } else if (s.type === 'rect') {
    if (s.fillColor && s.fillColor !== 'transparent') ctx.fillRect(s.x, s.y, s.width, s.height);
    if (!noStroke) ctx.strokeRect(s.x, s.y, s.width, s.height);
  } else if (s.type === 'line') {
    if (!noStroke) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  } else if (s.type === 'arrow') {
    if (!noStroke) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      // Draw filled triangle arrowhead at (x2, y2)
      const angle = Math.atan2(s.y2 - s.y, s.x2 - s.x);
      const headLen = 12 / zoomLevel;
      ctx.beginPath();
      ctx.moveTo(s.x2, s.y2);
      ctx.lineTo(s.x2 - headLen * Math.cos(angle - Math.PI / 7), s.y2 - headLen * Math.sin(angle - Math.PI / 7));
      ctx.lineTo(s.x2 - headLen * Math.cos(angle + Math.PI / 7), s.y2 - headLen * Math.sin(angle + Math.PI / 7));
      ctx.closePath();
      ctx.fillStyle = s.strokeColor;
      ctx.fill();
    }
  } else if (s.type === 'triangle') {
    const cx = s.x + s.width / 2, cy = s.y + s.height;
    const tx = s.x + s.width / 2, ty = s.y;
    const bx = s.x, by = s.y + s.height;
    const rx = s.x + s.width, ry = s.y + s.height;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(rx, ry);
    ctx.lineTo(bx, by);
    ctx.closePath();
    if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
    if (!noStroke) ctx.stroke();
  } else if (s.type === 'circle') {
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, Math.max(1, s.rx || 1), Math.max(1, s.ry || 1), 0, 0, Math.PI * 2);
    if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
    if (!noStroke) ctx.stroke();
  } else if (s.type === 'text') {
    // Preview rectangle during drag-to-create
    if (preview && (s.boxWidth || 0) > 0 && (s.boxHeight || 0) > 0) {
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 1 / zoomLevel;
      ctx.setLineDash([4 / zoomLevel, 3 / zoomLevel]);
      ctx.strokeRect(s.x, s.y, s.boxWidth, s.boxHeight);
      ctx.setLineDash([]);
    }
    // Placeholder when empty and not editing
    if (!s.text && editingTextId !== s.id) {
      ctx.fillStyle = '#ccc';
      ctx.font = `${12 / zoomLevel}px "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('双击输入文字', s.x, s.y);
    }
  } else if (s.type === 'polygon') {
    if (s.points && s.points.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.closePath();
      if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
      if (!noStroke) ctx.stroke();
    }
  }

  // For rotatable shapes, keep rotation active for selection border; handles drawn in world space after restore
  // 选中边框和缩放手柄
  if (selected) {
    const off = 3 / zoomLevel;
    if (s.locked) {
      // 锁定状态：显示边框和锁图标，不显示手柄
      ctx.setLineDash([4 / zoomLevel, 3 / zoomLevel]);
      ctx.strokeStyle = '#999';
      ctx.lineWidth = 1.5 / zoomLevel;
      if (s.type === 'rect') {
        ctx.strokeRect(s.x - off, s.y - off, s.width + off * 2, s.height + off * 2);
      } else if (s.type === 'circle') {
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, (s.rx || 1) + off, (s.ry || 1) + off, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.type === 'line' || s.type === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
      } else if (s.type === 'triangle') {
        ctx.strokeRect(s.x - off, s.y - off, s.width + off * 2, s.height + off * 2);
      } else if (s.type === 'text') {
        const tb = getTextBounds(s);
        ctx.strokeRect(s.x - off, s.y - off, tb.tw + off * 2, tb.th + off * 2);
      } else if (s.type === 'polygon' && s.points) {
        const lb = getPolygonBounds(s.points);
        ctx.strokeRect(lb.x - off, lb.y - off, lb.width + off * 2, lb.height + off * 2);
      }
      // 锁图标（右上角）
      ctx.setLineDash([]);
      const fs = 14 / zoomLevel;
      let lx, ly;
      if (s.type === 'line' || s.type === 'arrow') { lx = Math.max(s.x, s.x2) - 4 / zoomLevel; ly = Math.min(s.y, s.y2) + 4 / zoomLevel; }
      else if (s.type === 'text') { const tb2 = getTextBounds(s); lx = s.x + tb2.tw - 4 / zoomLevel; ly = s.y + 4 / zoomLevel; }
      else if (s.type === 'polygon' && s.points) { const lb2 = getPolygonBounds(s.points); lx = lb2.x + lb2.width - 4 / zoomLevel; ly = lb2.y + 4 / zoomLevel; }
      else if (s.type === 'circle') { lx = s.x + (s.rx || 0) - 4 / zoomLevel; ly = s.y - (s.ry || 0) + 4 / zoomLevel; }
      else { lx = s.x + (s.width || 0) - 4 / zoomLevel; ly = s.y + 4 / zoomLevel; }
      ctx.font = `${fs}px sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#999';
      ctx.fillText('\u{1F512}', lx, ly);
    } else {
    ctx.setLineDash([4 / zoomLevel, 3 / zoomLevel]);
    ctx.strokeStyle = '#1a73e8';
    ctx.lineWidth = 1.5 / zoomLevel;
    if (s.type === 'rect') {
      ctx.strokeRect(s.x - off, s.y - off, s.width + off * 2, s.height + off * 2);
    } else if (s.type === 'circle') {
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, (s.rx || 1) + off, (s.ry || 1) + off, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.type === 'line' || s.type === 'arrow') {
      // border drawn as line
    } else if (s.type === 'triangle') {
      ctx.strokeRect(s.x - off, s.y - off, s.width + off * 2, s.height + off * 2);
    } else if (s.type === 'text') {
      const tb = getTextBounds(s);
      ctx.strokeRect(s.x - off, s.y - off, tb.tw + off * 2, tb.th + off * 2);
    } else if (s.type === 'polygon' && s.points) {
      const ub = getPolygonBounds(s.points);
      ctx.strokeRect(ub.x - off, ub.y - off, ub.width + off * 2, ub.height + off * 2);
    } else if (s.type === 'door') {
      const dx = Math.min(s.x, s.x2) - off, dy = Math.min(s.y, s.y2) - off;
      const dw = Math.abs(s.x2 - s.x) + off * 2, dh = Math.abs(s.y2 - s.y) + off * 2;
      ctx.strokeRect(dx, dy, Math.max(dw, off * 2), Math.max(dh, off * 2));
    } else if (s.type === 'window') {
      ctx.strokeRect(s.x - off, s.y - off, s.width + off * 2, s.height + off * 2);
    }
    } // end else (not locked)
    if (selected && s.type === 'dimension' && !s.locked) {
      // Use simple line selection for dimension
    }
  }

  if (isRotatable(s)) ctx.restore();

  // Draw handles in world space (after rotation restore for rotatable shapes)
  if (selected && !s.locked) {
    ctx.setLineDash([]);
    if (s.type === 'rect' || s.type === 'triangle' || s.type === 'text' || s.type === 'polygon') {
      const hs = 4 / zoomLevel;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 1.5 / zoomLevel;
      for (const h of getHandles(s)) {
        if (h.id === 'rotate') {
          // Draw rotation handle: line + circle
          const c = shapeCenter(s);
          const topY = (s.type === 'polygon' && s.points) ? getPolygonBounds(s.points).y : s.y;
          const topLocal = { x: c.x, y: topY };
          const topWorld = s.rotation ? localToWorld(topLocal.x, topLocal.y, s) : topLocal;
          ctx.beginPath();
          ctx.moveTo(topWorld.x, topWorld.y);
          ctx.lineTo(h.x, h.y);
          ctx.strokeStyle = '#1a73e8';
          ctx.lineWidth = 1 / zoomLevel;
          ctx.stroke();
          ctx.fillStyle = '#1a73e8';
          ctx.beginPath(); ctx.arc(h.x, h.y, hs, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
          ctx.strokeRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
        }
      }
    } else if (s.type === 'line' || s.type === 'arrow') {
      const hs = 4 / zoomLevel;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 1.5 / zoomLevel;
      ctx.beginPath(); ctx.arc(s.x, s.y, hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(s.x2, s.y2, hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (s.type === 'circle') {
      const hs = 4 / zoomLevel;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 1.5 / zoomLevel;
      for (const h of getHandles(s)) {
        if (h.id === 'rotate') {
          const topW = localToWorld(s.x, s.y - (s.ry || 0), s);
          ctx.beginPath();
          ctx.moveTo(topW.x, topW.y);
          ctx.lineTo(h.x, h.y);
          ctx.strokeStyle = '#1a73e8';
          ctx.lineWidth = 1 / zoomLevel;
          ctx.stroke();
          ctx.fillStyle = '#1a73e8';
          ctx.beginPath(); ctx.arc(h.x, h.y, hs, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
          ctx.strokeRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
        }
      }
    } else if (s.type === 'door') {
      const hs = 4 / zoomLevel;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 1.5 / zoomLevel;
      ctx.beginPath(); ctx.arc(s.x, s.y, hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(s.x2, s.y2, hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (s.type === 'window') {
      const hs = 4 / zoomLevel;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 1.5 / zoomLevel;
      for (const h of getHandles(s)) {
        if (h.id === 'rotate') {
          const c = shapeCenter(s);
          const topLocal = { x: c.x, y: s.y };
          const topWorld = s.rotation ? localToWorld(topLocal.x, topLocal.y, s) : topLocal;
          ctx.beginPath();
          ctx.moveTo(topWorld.x, topWorld.y);
          ctx.lineTo(h.x, h.y);
          ctx.strokeStyle = '#1a73e8';
          ctx.lineWidth = 1 / zoomLevel;
          ctx.stroke();
          ctx.fillStyle = '#1a73e8';
          ctx.beginPath(); ctx.arc(h.x, h.y, hs, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
          ctx.strokeRect(h.x - hs, h.y - hs, hs * 2, hs * 2);
        }
      }
    }
  }

  ctx.restore();
}

function drawLabel(s) {
  ctx.save();
  const fontSize = 11 / zoomLevel;
  ctx.font = `${fontSize}px "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#c0392b';

  if (s.type === 'rect') {
    const wm = px2m(s.width).toFixed(2), hm = px2m(s.height).toFixed(2);
    const area = (px2m(s.width) * px2m(s.height)).toFixed(2);
    const text = `${wm}×${hm}m  ${area}m²`;
    const tx = s.x + s.width / 2;
    const ty = s.y + s.height / 2;

    const m = ctx.measureText(text);
    const pad = 4 / zoomLevel, h2 = 8 / zoomLevel;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(tx - m.width / 2 - pad, ty - h2, m.width + pad * 2, h2 * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fillText(text, tx, ty + h2 * 0.6);
  } else if (s.type === 'line' || s.type === 'arrow') {
    const dx = s.x2 - s.x, dy = s.y2 - s.y;
    const len = px2m(Math.sqrt(dx*dx + dy*dy)).toFixed(2);
    const angle = lineAngleDeg(s).toFixed(1);
    const text = `${len}m  ${angle}°`;
    const mx = (s.x + s.x2) / 2, my = (s.y + s.y2) / 2;

    const m = ctx.measureText(text);
    const pad = 4 / zoomLevel, h2 = 8 / zoomLevel;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(mx - m.width / 2 - pad, my - h2 * 2.5, m.width + pad * 2, h2 * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fillText(text, mx, my - h2 * 0.8);
  } else if (s.type === 'triangle') {
    const wm = px2m(s.width).toFixed(2), hm = px2m(s.height).toFixed(2);
    const area = (px2m(s.width) * px2m(s.height) / 2).toFixed(2);
    const text = `${wm}×${hm}m  ${area}m²`;
    const tx = s.x + s.width / 2;
    const ty = s.y + s.height / 2;

    const m2 = ctx.measureText(text);
    const pad2 = 4 / zoomLevel, h22 = 8 / zoomLevel;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(tx - m2.width / 2 - pad2, ty - h22, m2.width + pad2 * 2, h22 * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fillText(text, tx, ty + h22 * 0.6);
  } else if (s.type === 'circle') {
    const rxm = px2m(s.rx || 0).toFixed(2), rym = px2m(s.ry || 0).toFixed(2);
    const area = (Math.PI * px2m(s.rx || 0) * px2m(s.ry || 0)).toFixed(2);
    const text = `${rxm}×${rym}m  ${area}m²`;

    const m = ctx.measureText(text);
    const pad = 4 / zoomLevel, h2 = 8 / zoomLevel;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(s.x - m.width / 2 - pad, s.y - h2, m.width + pad * 2, h2 * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fillText(text, s.x, s.y + h2 * 0.6);
  } else if (s.type === 'door') {
    const dpx2 = s.x2 - s.x, dpy2 = s.y2 - s.y;
    const dlen3 = px2m(Math.sqrt(dpx2*dpx2 + dpy2*dpy2)).toFixed(2);
    const text = dlen3 + 'm';
    const mx = (s.x + s.x2) / 2, my = (s.y + s.y2) / 2;
    const m2 = ctx.measureText(text);
    const pad2 = 4 / zoomLevel, h22 = 8 / zoomLevel;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(mx - m2.width / 2 - pad2, my - h22 * 2.5, m2.width + pad2 * 2, h22 * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fillText(text, mx, my - h22 * 0.8);
  } else if (s.type === 'window') {
    var wm5 = px2m(s.width).toFixed(2);
    var text2 = wm5 + 'm';
    var wx = s.x + s.width / 2, wy = s.y + s.height / 2;
    var m3 = ctx.measureText(text2);
    var pad3 = 4 / zoomLevel, h23 = 8 / zoomLevel;
    if (s.rotation) { ctx.save(); applyShapeRotation(ctx, s); }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(wx - m3.width / 2 - pad3, wy - h23, m3.width + pad3 * 2, h23 * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fillText(text2, wx, wy + h23 * 0.6);
    if (s.rotation) ctx.restore();
  } else if (s.type === 'polygon' && s.points) {
    const b = getPolygonBounds(s.points);
    const wm = px2m(b.width).toFixed(2), hm = px2m(b.height).toFixed(2);
    const area = (polygonArea(s.points) / pixelsPerMeter / pixelsPerMeter).toFixed(2);
    const text = `${wm}×${hm}m  ${area}m²`;
    const tx = b.x + b.width / 2;
    const ty = b.y + b.height / 2;
    const m = ctx.measureText(text);
    const pad = 4 / zoomLevel, h2 = 8 / zoomLevel;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(tx - m.width / 2 - pad, ty - h2, m.width + pad * 2, h2 * 2);
    ctx.fillStyle = '#c0392b';
    ctx.fillText(text, tx, ty + h2 * 0.6);
  }

  ctx.restore();
}

function drawShapeText(s) {
  if (s.type !== 'text' || editingTextId === s.id || !s.text) return;
  ctx.save();
  if (s.rotation) applyShapeRotation(ctx, s);
  const fs = s.textSize / zoomLevel;
  const bold = s.bold ? 'bold ' : '';
  const italic = s.italic ? 'italic ' : '';
  ctx.font = `${bold}${italic}${fs}px "${s.fontFamily || 'Microsoft YaHei'}", sans-serif`;
  ctx.fillStyle = s.strokeColor || '#333';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const boxW = (s.boxWidth || 0) > 0 ? s.boxWidth : null;
  const lines = boxW ? wrapText(ctx, s.text, boxW) : s.text.split('\n');
  lines.forEach((line, i) => {
    ctx.fillText(line, s.x, s.y + i * fs * 1.4);
  });
  ctx.restore();
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    if (!para) { lines.push(''); continue; }
    let currentLine = '';
    for (const char of para) {
      const testLine = currentLine + char;
      if (ctx.measureText(testLine).width > maxWidth && currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = char;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines;
}

// ============== 文字编辑 ==============
function startTextEdit(shapeId, worldX, worldY) {
  if (editingTextId === shapeId) { textInputEl.focus(); return; }
  if (editingTextId !== null) commitTextEdit();
  const s = shapes.find(sh => sh.id === shapeId);
  if (!s || s.type !== 'text') return;
  editingTextId = shapeId;
  const sp = worldToScreen(s.x, s.y);
  textInputEl.style.display = 'block';
  textInputEl.style.left = sp.x + 'px';
  textInputEl.style.top = sp.y + 'px';
  textInputEl.style.fontSize = (s.textSize * zoomLevel) + 'px';
  textInputEl.style.fontFamily = `"${s.fontFamily || 'Microsoft YaHei'}", sans-serif`;
  textInputEl.style.fontWeight = s.bold ? 'bold' : 'normal';
  textInputEl.style.fontStyle = s.italic ? 'italic' : 'normal';
  const bw = (s.boxWidth || 0) > 0 ? s.boxWidth * zoomLevel : 0;
  const bh = (s.boxHeight || 0) > 0 ? s.boxHeight * zoomLevel : 0;
  textInputEl.style.minWidth = Math.max(40, bw || (s.textSize * 3)) + 'px';
  if (bw > 0) { textInputEl.style.width = bw + 'px'; textInputEl.style.whiteSpace = 'pre-wrap'; }
  else { textInputEl.style.width = ''; textInputEl.style.whiteSpace = 'pre-wrap'; }
  if (bh > 0) textInputEl.style.minHeight = bh + 'px';
  else textInputEl.style.minHeight = '';
  textInputEl.textContent = s.text || '';
  textInputEl.focus();
}

function commitTextEdit() {
  if (editingTextId === null) return;
  const s = shapes.find(sh => sh.id === editingTextId);
  if (s) {
    const newText = textInputEl.textContent || '';
    if (newText !== s.text) {
      saveState();
      s.text = newText;
    }
  }
  editingTextId = null;
  textInputEl.style.display = 'none';
  textInputEl.textContent = '';
  render();
}

textInputEl.addEventListener('blur', () => {
  if (editingTextId !== null) commitTextEdit();
});

textInputEl.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    const sel = window.getSelection();
    if (sel.rangeCount) {
      sel.getRangeAt(0).insertNode(document.createTextNode('\n'));
      sel.collapseToEnd();
    }
  } else if (e.key === 'Escape') {
    e.preventDefault();
    if (editingTextId !== null) {
      const s = shapes.find(sh => sh.id === editingTextId);
      if (s && !s.text) { shapes = shapes.filter(sh => sh.id !== editingTextId); }
      commitTextEdit();
    }
  }
});

// ============== 属性面板 ==============
function updatePropsPanel() {
  const noSel = document.getElementById('noSelect');
  const content = document.getElementById('propsContent');

  if (selectedIds.size === 0) {
    noSel.style.display = 'block';
    content.style.display = 'none';
    return;
  }

  // 多选
  if (selectedIds.size > 1) {
    noSel.style.display = 'none';
    content.style.display = 'flex';
    document.getElementById('fillColorField').style.display = 'none';
    document.getElementById('strokeColor').value = '#333333';
    document.getElementById('strokeColor').dataset.color = '#333333';
    document.getElementById('lineWidth').value = 2;
    document.getElementById('propLineStyle').value = 'solid';
    const anyLocked = getSelectedShapes().some(s => s.locked);
    const allLocked = getSelectedShapes().every(s => s.locked);
    document.getElementById('showLabel').checked = true;
    document.getElementById('locked').checked = allLocked;
    document.getElementById('propX').value = '';
    document.getElementById('propY').value = '';
    document.getElementById('sizeField').style.display = 'none';
    document.getElementById('angleField').style.display = 'none';
    document.getElementById('rotationField').style.display = 'none';
    document.getElementById('textSizeField').style.display = 'none';
    document.getElementById('editTextField').style.display = 'none';
    document.getElementById('labelInfo').textContent = `${t('info.selected')} ${selectedIds.size} ${t('info.shapes')}`;
    return;
  }

  const s = singleSelected();
  if (!s) { selectedIds.clear(); updatePropsPanel(); return; }

  noSel.style.display = 'none';
  content.style.display = 'flex';

  // 填充颜色（线条和文字无填充）
  const fillField = document.getElementById('fillColorField');
  fillField.style.display = (s.type === 'line' || s.type === 'arrow' || s.type === 'text' || s.type === 'dimension') ? 'none' : 'flex';
  if (s.type !== 'line' && s.type !== 'arrow' && s.type !== 'text') {
    const fc = s.fillColor || '#e8d4b8';
    document.getElementById('fillColor').value = fc === 'transparent' ? '#ffffff' : fc;
    document.getElementById('fillColor').dataset.color = fc;
    updateSwatchActive('fillSwatches', fc);
  }

  document.getElementById('strokeColor').value = s.strokeColor === 'none' ? '#333333' : s.strokeColor;
  document.getElementById('strokeColor').dataset.color = s.strokeColor;
  updateSwatchActive('strokeSwatches', s.strokeColor);
  document.getElementById('lineWidth').value = s.lineWidth;
  document.getElementById('propLineStyle').value = s.lineStyle;
  document.getElementById('showLabel').checked = s.showLabel;
  document.getElementById('locked').checked = !!s.locked;

  // 位置
  if (s.type === 'polygon' && s.points) {
    const pb = getPolygonBounds(s.points);
    document.getElementById('propX').value = px2m(pb.x).toFixed(2);
    document.getElementById('propY').value = px2m(pb.y).toFixed(2);
  } else {
    document.getElementById('propX').value = px2m(s.x).toFixed(2);
    document.getElementById('propY').value = px2m(s.y).toFixed(2);
  }

  // 尺寸
  const sizeField = document.getElementById('sizeField');
  if (s.type === 'dimension') {
    sizeField.style.display = 'flex';
    var dlen6 = Math.sqrt((s.x2-s.x)**2 + (s.y2-s.y)**2);
    document.getElementById('propW').value = px2m(dlen6).toFixed(2);
    document.getElementById('propH').style.display = 'none';
    document.getElementById('propW').placeholder = '长度';
    var angleField2 = document.getElementById('angleField');
    angleField2.style.display = 'flex';
    document.getElementById('propAngle').value = lineAngleDeg(s).toFixed(1);
  } else if (s.type === 'dimension') {
    sizeField.style.display = 'flex';
    var dlen6 = Math.sqrt((s.x2-s.x)**2 + (s.y2-s.y)**2);
    document.getElementById('propW').value = px2m(dlen6).toFixed(2);
    document.getElementById('propH').style.display = 'none';
    document.getElementById('propW').placeholder = '长度';
    var angleField2 = document.getElementById('angleField');
    angleField2.style.display = 'flex';
    document.getElementById('propAngle').value = lineAngleDeg(s).toFixed(1);
  } else if (s.type === 'rect') {
    sizeField.style.display = 'flex';
    document.getElementById('propW').value = px2m(s.width).toFixed(2);
    document.getElementById('propH').value = px2m(s.height).toFixed(2);
    document.getElementById('propW').placeholder = '宽';
    document.getElementById('propH').placeholder = '高';
    document.getElementById('propH').style.display = '';
  } else if (s.type === 'circle') {
    sizeField.style.display = 'flex';
    document.getElementById('propW').value = px2m(s.rx || 0).toFixed(2);
    document.getElementById('propH').value = px2m(s.ry || 0).toFixed(2);
    document.getElementById('propH').style.display = '';
    document.getElementById('propW').placeholder = '半长轴';
    document.getElementById('propH').placeholder = '半短轴';
  } else if (s.type === 'line' || s.type === 'arrow') {
    sizeField.style.display = 'flex';
    const dx = s.x2 - s.x, dy = s.y2 - s.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    document.getElementById('propW').value = px2m(len).toFixed(2);
    document.getElementById('propH').style.display = 'none';
    document.getElementById('propW').placeholder = '长度';
    const angleField = document.getElementById('angleField');
    angleField.style.display = 'flex';
    document.getElementById('propAngle').value = lineAngleDeg(s).toFixed(1);
  } else if (s.type === 'triangle') {
    sizeField.style.display = 'flex';
    document.getElementById('propW').value = px2m(s.width).toFixed(2);
    document.getElementById('propH').value = px2m(s.height).toFixed(2);
    document.getElementById('propW').placeholder = '宽';
    document.getElementById('propH').placeholder = '高';
    document.getElementById('propH').style.display = '';
    document.getElementById('angleField').style.display = 'none';
  } else if (s.type === 'polygon' && s.points) {
    sizeField.style.display = 'flex';
    const pb = getPolygonBounds(s.points);
    document.getElementById('propW').value = px2m(pb.width).toFixed(2);
    document.getElementById('propH').value = px2m(pb.height).toFixed(2);
    document.getElementById('propW').placeholder = '宽';
    document.getElementById('propH').placeholder = '高';
    document.getElementById('propH').style.display = '';
    document.getElementById('angleField').style.display = 'none';
  } else {
    sizeField.style.display = 'none';
    document.getElementById('angleField').style.display = 'none';
  }

  // 文字形状字段
  const textSizeField = document.getElementById('textSizeField');
  const textFontField = document.getElementById('textFontField');
  const textStyleField = document.getElementById('textStyleField');
  const textBoxSizeField = document.getElementById('textBoxSizeField');
  const editTextField = document.getElementById('editTextField');
  if (s.type === 'text') {
    textSizeField.style.display = 'flex';
    textFontField.style.display = 'flex';
    textStyleField.style.display = 'flex';
    textBoxSizeField.style.display = 'flex';
    editTextField.style.display = 'flex';
    document.getElementById('propTextSize').value = s.textSize || 14;
    document.getElementById('propFontFamily').value = s.fontFamily || 'Microsoft YaHei';
    document.getElementById('propBold').checked = !!s.bold;
    document.getElementById('propItalic').checked = !!s.italic;
    document.getElementById('propBoxW').value = s.boxWidth || 0;
    document.getElementById('propBoxH').value = s.boxHeight || 0;
    document.getElementById('showLabel').parentElement.parentElement.style.display = 'none';
    document.getElementById('propX').value = px2m(s.x).toFixed(2);
    document.getElementById('propY').value = px2m(s.y).toFixed(2);
  } else {
    textSizeField.style.display = 'none';
    textFontField.style.display = 'none';
    textStyleField.style.display = 'none';
    textBoxSizeField.style.display = 'none';
    editTextField.style.display = 'none';
    document.getElementById('showLabel').parentElement.parentElement.style.display = 'flex';
  }

  // 角度字段：仅线条/箭头显示
  if (s.type !== 'line' && s.type !== 'arrow') document.getElementById('angleField').style.display = 'none';
  if (s.type === 'door' || s.type === 'window' || s.type === 'dimension') { document.getElementById('fillColorField').style.display = 'none'; }
  // 旋转字段：矩形、三角形、椭圆、文字、多边形显示
  if (isRotatable(s)) {
    document.getElementById('rotationField').style.display = 'flex';
    document.getElementById('propRotation').value = s.rotation || 0;
  } else {
    document.getElementById('rotationField').style.display = 'none';
  }
  // 文字字段：仅文字显示
  if (s.type !== 'text') {
    document.getElementById('textSizeField').style.display = 'none';
    document.getElementById('textFontField').style.display = 'none';
    document.getElementById('textStyleField').style.display = 'none';
    document.getElementById('textBoxSizeField').style.display = 'none';
    document.getElementById('editTextField').style.display = 'none';
  }
  if (s.type !== 'text') document.getElementById('showLabel').parentElement.parentElement.style.display = 'flex';

  // 标注信息
  let info = '';
  if (s.type === 'rect') {
    info = `${t('info.w')}: ${px2m(s.width).toFixed(2)}m  ${t('info.h')}: ${px2m(s.height).toFixed(2)}m\n${t('info.area')}: ${(px2m(s.width) * px2m(s.height)).toFixed(2)}m²`;
  } else if (s.type === 'line' || s.type === 'arrow') {
    const dx = s.x2 - s.x, dy = s.y2 - s.y;
    info = `${t('info.length')}: ${px2m(Math.sqrt(dx*dx + dy*dy)).toFixed(2)}m\n${t('props.angle')}: ${lineAngleDeg(s).toFixed(1)}°`;
  } else if (s.type === 'triangle') {
    info = `${t('info.w')}: ${px2m(s.width).toFixed(2)}m  ${t('info.h')}: ${px2m(s.height).toFixed(2)}m\n${t('info.area')}: ${(px2m(s.width) * px2m(s.height) / 2).toFixed(2)}m²`;
  } else if (s.type === 'circle') {
    info = `${t('info.majorAxis')}: ${px2m(s.rx || 0).toFixed(2)}m  ${t('info.minorAxis')}: ${px2m(s.ry || 0).toFixed(2)}m\n${t('info.area')}: ${(Math.PI * px2m(s.rx || 0) * px2m(s.ry || 0)).toFixed(2)}m²`;
  } else if (s.type === 'polygon' && s.points) {
    const pb2 = getPolygonBounds(s.points);
    const areaM2 = (polygonArea(s.points) / pixelsPerMeter / pixelsPerMeter).toFixed(2);
    info = `${t('info.vertices')}: ${s.points.length}\n${t('info.w')}: ${px2m(pb2.width).toFixed(2)}m  ${t('info.h')}: ${px2m(pb2.height).toFixed(2)}m\n${t('info.area')}: ${areaM2}m²`;
  } else if (s.type === 'dimension') {
    var dpx5 = s.x2 - s.x, dpy5 = s.y2 - s.y;
    info = t('info.dim') + ': ' + px2m(Math.sqrt(dpx5*dpx5 + dpy5*dpy5)).toFixed(2) + 'm';
  } else if (s.type === 'door') {
    var dpx4 = s.x2 - s.x, dpy4 = s.y2 - s.y;
    info = t('info.doorW') + ': ' + px2m(Math.sqrt(dpx4*dpx4 + dpy4*dpy4)).toFixed(2) + 'm';
  } else if (s.type === 'window') {
    info = t('info.windowW') + ': ' + px2m(s.width).toFixed(2) + 'm';
  } else if (s.type === 'text') {
    const style = [];
    if (s.bold) style.push(t('props.textBold'));
    if (s.italic) style.push(t('props.textItalic'));
    const styleStr = style.length ? ` (${style.join('/')})` : '';
    info = `${t('props.textFont')}: ${s.fontFamily || 'Microsoft YaHei'}${styleStr}\n${t('props.textSize')}: ${s.textSize}px`;
    if ((s.boxWidth || 0) > 0) info += `  ${t('props.textBoxSize')}: ${s.boxWidth}×${s.boxHeight}px`;
    info += `\n${t('canvas.editText')}: ${(s.text || '').substring(0, 30)}`;
  }
  document.getElementById('labelInfo').textContent = info;
}

// ============== 颜色预设 ==============
const fillPresets = [
  'transparent', '#ffffff', '#f5e6ca', '#d4e8c2', '#c2e0d4', '#c2d4e8',
  '#d4c2e8', '#e8c2d4', '#fce4c4', '#c4e8fc', '#e0e0e0', '#b8b8b8',
  '#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad',
  '#f7b7a3', '#aed581', '#81d4fa', '#ce93d8', '#ffab91', '#80cbc4'
];
const strokePresets = [
  'none', '#333333', '#000000', '#555555', '#888888', '#c0392b', '#e74c3c',
  '#e67e22', '#f39c12', '#27ae60', '#2980b9',
  '#8e44ad', '#1abc9c', '#d35400', '#7f8c8d'
];

function buildSwatches(containerId, presets, inputId, hasTransparent) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  presets.forEach(color => {
    const el = document.createElement('div');
    el.className = 'swatch' + (color === 'transparent' ? ' no-fill' : '') + (color === 'none' ? ' no-stroke' : '');
    if (color !== 'transparent' && color !== 'none') el.style.background = color;
    el.dataset.color = color;
    el.addEventListener('click', () => {
      document.getElementById(inputId).value = (color === 'transparent' || color === 'none') ? '#ffffff' : color;
      document.getElementById(inputId).dataset.color = color;
      container.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
      el.classList.add('active');
      onPropChange();
    });
    container.appendChild(el);
  });
}

function updateSwatchActive(containerId, currentColor) {
  const container = document.getElementById(containerId);
  container.querySelectorAll('.swatch').forEach(s => {
    s.classList.toggle('active', s.dataset.color === currentColor);
  });
}

buildSwatches('fillSwatches', fillPresets, 'fillColor', true);
buildSwatches('strokeSwatches', strokePresets, 'strokeColor', false);

// 自定义颜色输入同步
document.getElementById('fillColor').addEventListener('input', function() {
  this.dataset.color = this.value;
  document.getElementById('fillSwatches').querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
  onPropChange();
});
document.getElementById('strokeColor').addEventListener('input', function() {
  this.dataset.color = this.value;
  document.getElementById('strokeSwatches').querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
  onPropChange();
});

// 属性面板事件绑定
function onPropChange() {
  if (selectedIds.size === 0) return;
  saveState();

  const locked = document.getElementById('locked').checked;
  const showLabel = document.getElementById('showLabel').checked;
  const lineStyle = document.getElementById('propLineStyle').value;
  const lineWidth = parseInt(document.getElementById('lineWidth').value);
  const strokeColor = document.getElementById('strokeColor').dataset.color || document.getElementById('strokeColor').value;
  const fillColor = document.getElementById('fillColor').dataset.color || document.getElementById('fillColor').value;

  // 多选：应用公共属性
  if (selectedIds.size > 1) {
    getSelectedShapes().forEach(s => {
      s.locked = locked;
      s.showLabel = showLabel;
      s.lineStyle = lineStyle;
      s.lineWidth = lineWidth;
      s.strokeColor = strokeColor;
      if (s.type !== 'line' && s.type !== 'arrow' && s.type !== 'door' && s.type !== 'window' && s.type !== 'dimension') s.fillColor = fillColor;
    });
    render();
    return;
  }

  const s = singleSelected();
  if (!s) return;

  if (s.type !== 'line' && s.type !== 'arrow') s.fillColor = fillColor;
  s.strokeColor = strokeColor;
  s.lineWidth = lineWidth;
  s.lineStyle = lineStyle;
  s.showLabel = showLabel;
  s.locked = locked;

  // 旋转角度
  if (isRotatable(s)) {
    const rotVal = parseInt(document.getElementById('propRotation').value);
    if (!isNaN(rotVal)) s.rotation = rotVal;
  }

  // 位置
  const newX = m2px(parseFloat(document.getElementById('propX').value) || 0);
  const newY = m2px(parseFloat(document.getElementById('propY').value) || 0);
  if (s.type === 'line' || s.type === 'arrow' || s.type === 'door' || s.type === 'dimension') {
    const dx = newX - s.x, dy = newY - s.y;
    s.x = newX; s.y = newY;
    s.x2 += dx; s.y2 += dy;
  } else if (s.type === 'polygon' && s.points) {
    const pb3 = getPolygonBounds(s.points);
    const dpx = newX - pb3.x, dpy = newY - pb3.y;
    s.points.forEach(p => { p.x += dpx; p.y += dpy; });
  } else {
    s.x = newX; s.y = newY;
  }

  // 尺寸
  if (s.type === 'rect') {
    s.width = m2px(parseFloat(document.getElementById('propW').value) || 0);
    s.height = m2px(parseFloat(document.getElementById('propH').value) || 0);
  } else if (s.type === 'circle') {
    s.rx = m2px(parseFloat(document.getElementById('propW').value) || 0);
    s.ry = m2px(parseFloat(document.getElementById('propH').value) || 0);
  } else if (s.type === 'dimension') {
    const newLen = m2px(parseFloat(document.getElementById('propW').value) || 0);
    const ddx7 = s.x2 - s.x, ddy7 = s.y2 - s.y;
    const curLen = Math.sqrt(ddx7 * ddx7 + ddy7 * ddy7);
    if (curLen > 0 && newLen > 0) {
      const scale3 = newLen / curLen;
      s.x2 = s.x + ddx7 * scale3;
      s.y2 = s.y + ddy7 * scale3;
    }
  } else if (s.type === 'dimension') {
    const newLen = m2px(parseFloat(document.getElementById('propW').value) || 0);
    const ddx7 = s.x2 - s.x, ddy7 = s.y2 - s.y;
    const curLen = Math.sqrt(ddx7 * ddx7 + ddy7 * ddy7);
    if (curLen > 0 && newLen > 0) {
      const scale3 = newLen / curLen;
      s.x2 = s.x + ddx7 * scale3;
      s.y2 = s.y + ddy7 * scale3;
    }
  } else if (s.type === 'line' || s.type === 'arrow') {
    const newLen = m2px(parseFloat(document.getElementById('propW').value) || 0);
    const dx = s.x2 - s.x, dy = s.y2 - s.y;
    const curLen = Math.sqrt(dx * dx + dy * dy);
    if (curLen > 0 && newLen > 0) {
      const scale = newLen / curLen;
      s.x2 = s.x + dx * scale;
      s.y2 = s.y + dy * scale;
    }
  } else if (s.type === 'triangle') {
    s.width = m2px(parseFloat(document.getElementById('propW').value) || 0);
    s.height = m2px(parseFloat(document.getElementById('propH').value) || 0);
  } else if (s.type === 'polygon' && s.points) {
    const newW = m2px(parseFloat(document.getElementById('propW').value) || 0);
    const newH = m2px(parseFloat(document.getElementById('propH').value) || 0);
    const pb4 = getPolygonBounds(s.points);
    if (pb4.width > 0 && pb4.height > 0 && newW > 0 && newH > 0) {
      const sx2 = newW / pb4.width, sy2 = newH / pb4.height;
      s.points = s.points.map(p => ({ x: pb4.x + (p.x - pb4.x) * sx2, y: pb4.y + (p.y - pb4.y) * sy2 }));
    }
  }

  // 文字属性修改
  if (s.type === 'text') {
    s.textSize = parseInt(document.getElementById('propTextSize').value) || 14;
    s.fontFamily = document.getElementById('propFontFamily').value;
    s.bold = document.getElementById('propBold').checked;
    s.italic = document.getElementById('propItalic').checked;
    s.boxWidth = parseInt(document.getElementById('propBoxW').value) || 0;
    s.boxHeight = parseInt(document.getElementById('propBoxH').value) || 0;
  }

  // 角度修改（线条/箭头）
  if (s.type === 'line' || s.type === 'arrow' || s.type === 'dimension') {
    const angleInput = document.getElementById('propAngle');
    if (document.activeElement === angleInput) {
      const newAngle = parseFloat(angleInput.value);
      if (!isNaN(newAngle)) {
        const curLen = Math.sqrt((s.x2 - s.x) ** 2 + (s.y2 - s.y) ** 2);
        const rad = newAngle * Math.PI / 180;
        s.x2 = s.x + curLen * Math.cos(rad);
        s.y2 = s.y + curLen * Math.sin(rad);
      }
    }
  }

  render();
  updatePropsPanel();
}

['fillColor', 'strokeColor', 'lineWidth', 'propLineStyle', 'showLabel', 'locked', 'propBold', 'propItalic'].forEach(id => {
  document.getElementById(id).addEventListener('change', onPropChange);
  document.getElementById(id).addEventListener('input', onPropChange);
});
// 输入验证规则
var propValidationRules = {
  propX: { min: -999, max: 999 },
  propY: { min: -999, max: 999 },
  propW: { min: 0.01, max: 999 },
  propH: { min: 0.01, max: 999 },
  propAngle: { min: -180, max: 180 },
  propRotation: { min: -180, max: 180 },
  propTextSize: { min: 8, max: 72, integer: true },
  propBoxW: { min: 0, max: 5000, integer: true },
  propBoxH: { min: 0, max: 5000, integer: true }
};
function validatePropInput(el) {
  var rule = propValidationRules[el.id];
  if (!rule) return;
  var val = rule.integer ? parseInt(el.value) : parseFloat(el.value);
  if (isNaN(val)) {
    el.style.borderColor = '#e74c3c';
    return false;
  }
  var clamped = Math.max(rule.min, Math.min(rule.max, val));
  if (rule.integer) clamped = Math.round(clamped);
  if (clamped !== (rule.integer ? parseInt(el.value) : parseFloat(el.value))) {
    el.value = clamped;
  }
  el.style.borderColor = '';
  return true;
}
['propX', 'propY', 'propW', 'propH', 'propAngle', 'propRotation', 'propTextSize', 'propBoxW', 'propBoxH'].forEach(id => {
  var el = document.getElementById(id);
  el.addEventListener('change', function() {
    if (validatePropInput(el)) onPropChange();
  });
  el.addEventListener('blur', function() { validatePropInput(el); });
  el.addEventListener('input', function() {
    if (validatePropInput(el)) el.style.borderColor = '';
  });
});
document.getElementById('propFontFamily').addEventListener('change', onPropChange);
document.getElementById('btnEditText').addEventListener('click', () => {
  const s = singleSelected();
  if (s && s.type === 'text') startTextEdit(s.id, s.x, s.y);
});

// roundRect polyfill
if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
    if (typeof r === 'number') r = [r, r, r, r];
    this.moveTo(x + r[0], y);
    this.lineTo(x + w - r[1], y);
    this.quadraticCurveTo(x + w, y, x + w, y + r[1]);
    this.lineTo(x + w, y + h - r[2]);
    this.quadraticCurveTo(x + w, y + h, x + w - r[2], y + h);
    this.lineTo(x + r[3], y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - r[3]);
    this.lineTo(x, y + r[0]);
    this.quadraticCurveTo(x, y, x + r[0], y);
    this.closePath();
  };
}

// ============== 右键菜单 ==============
let contextMenu = null;
let clipboard = [];

function copySelected() {
  const sel = getSelectedShapes();
  if (!sel.length) return;
  clipboard = sel.map(s => JSON.parse(JSON.stringify(s)));
}

function pasteClipboard() {
  if (!clipboard.length) return;
  saveState();
  const offset = getGridSize();
  selectedIds.clear();
  clipboard.forEach(s => {
    const ns = JSON.parse(JSON.stringify(s));
    ns.id = nextId++;
    if (ns.type === 'polygon' && ns.points) {
      ns.points.forEach(p => { p.x += offset; p.y += offset; });
    } else {
      ns.x += offset;
      ns.y += offset;
      if (ns.type === 'line' || ns.type === 'arrow') { ns.x2 += offset; ns.y2 += offset; }
    }
    shapes.push(ns);
    selectedIds.add(ns.id);
  });
  updatePropsPanel();
  render();
}

function showContextMenu(e, shape) {
  hideContextMenu();
  const idx = shapes.indexOf(shape);
  const isBottom = idx === 0;
  const isTop = idx === shapes.length - 1;

  const items = [
    { label: t('menu.copy'), action: () => { copySelected(); hideContextMenu(); }, shortcut: 'Ctrl+C', disabled: false },
    { label: t('menu.paste'), action: () => { pasteClipboard(); hideContextMenu(); }, shortcut: 'Ctrl+V', disabled: !clipboard.length },
    { label: 'sep' },
    { label: t('menu.bringToFront'), action: () => moveToTop(shape), disabled: isTop },
    { label: t('menu.moveUp'), action: () => moveUp(shape), disabled: isTop },
    { label: t('menu.moveDown'), action: () => moveDown(shape), disabled: isBottom },
    { label: t('menu.sendToBack'), action: () => moveToBottom(shape), disabled: isBottom },
    { label: 'sep' },
    { label: t('menu.group'), action: () => { groupShapes(); hideContextMenu(); }, disabled: selectedIds.size < 2 },
    { label: t('menu.ungroup'), action: () => { ungroupShapes(); hideContextMenu(); }, disabled: shape.type !== 'group' },
  ];

  contextMenu = document.createElement('div');
  contextMenu.className = 'context-menu';
  items.forEach(item => {
    if (item.label === 'sep') {
      const sep = document.createElement('div');
      sep.className = 'menu-sep';
      contextMenu.appendChild(sep);
      return;
    }
    const el = document.createElement('div');
    el.className = 'menu-item' + (item.disabled ? ' disabled' : '');
    el.textContent = item.label;
    if (item.shortcut) {
      const sc = document.createElement('span');
      sc.className = 'shortcut';
      sc.textContent = item.shortcut;
      el.appendChild(sc);
    }
    if (!item.disabled) el.addEventListener('click', () => { saveState(); item.action(); hideContextMenu(); render(); });
    contextMenu.appendChild(el);
  });

  document.body.appendChild(contextMenu);
  // 定位：确保不超出窗口
  const mw = 170, mh = contextMenu.offsetHeight || 120;
  let cx = e.clientX, cy = e.clientY;
  if (cx + mw > window.innerWidth) cx = window.innerWidth - mw - 4;
  if (cy + mh > window.innerHeight) cy = window.innerHeight - mh - 4;
  contextMenu.style.left = cx + 'px';
  contextMenu.style.top = cy + 'px';
}

function hideContextMenu() {
  if (contextMenu) { contextMenu.remove(); contextMenu = null; }
}

function showEmptyContextMenu(e) {
  hideContextMenu();
  const items = [
    { label: t('menu.paste'), action: () => { pasteClipboard(); }, shortcut: 'Ctrl+V', disabled: !clipboard.length },
    { label: 'sep' },
    { label: t('menu.group'), action: () => { groupShapes(); }, shortcut: 'Ctrl+G', disabled: selectedIds.size < 2 },
  ];
  contextMenu = document.createElement('div');
  contextMenu.className = 'context-menu';
  items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'menu-item' + (item.disabled ? ' disabled' : '');
    el.textContent = item.label;
    if (item.shortcut) {
      const sc = document.createElement('span');
      sc.className = 'shortcut';
      sc.textContent = item.shortcut;
      el.appendChild(sc);
    }
    if (!item.disabled) el.addEventListener('click', () => { saveState(); item.action(); hideContextMenu(); render(); });
    contextMenu.appendChild(el);
  });
  document.body.appendChild(contextMenu);
  const mw = 170, mh = contextMenu.offsetHeight || 40;
  let cx = e.clientX, cy = e.clientY;
  if (cx + mw > window.innerWidth) cx = window.innerWidth - mw - 4;
  if (cy + mh > window.innerHeight) cy = window.innerHeight - mh - 4;
  contextMenu.style.left = cx + 'px';
  contextMenu.style.top = cy + 'px';
}

function moveToTop(s) { shapes = shapes.filter(x => x !== s); shapes.push(s); }
function moveToBottom(s) { shapes = shapes.filter(x => x !== s); shapes.unshift(s); }
function moveUp(s) { const i = shapes.indexOf(s); if (i < shapes.length - 1) { [shapes[i], shapes[i+1]] = [shapes[i+1], shapes[i]]; } }
function moveDown(s) { const i = shapes.indexOf(s); if (i > 0) { [shapes[i], shapes[i-1]] = [shapes[i-1], shapes[i]]; } }

// 点击其他地方关闭菜单
document.addEventListener('mousedown', e => { if (contextMenu && !contextMenu.contains(e.target)) hideContextMenu(); });

// 右键事件
canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  const pos = getMousePos(e);
  const hit = hitTest(pos.x, pos.y);
  if (hit) {
    // 如果右键的是已选中的组，尝试钻入子图形
    if (hit.type === 'group' && selectedIds.has(hit.id)) {
      const child = hitTestGroupChild(pos.x, pos.y, hit);
      if (child) {
        selectedGroupChild = child;
        _selectedGroup = hit;
        updatePropsPanel();
        render();
        showContextMenu(e, hit);
        return;
      }
    }
    // 如果右键的图形已在多选集合中，保留多选；否则只选中该图形
    if (!selectedIds.has(hit.id)) {
      selectedIds.clear();
      selectedIds.add(hit.id);
      selectedGroupChild = null;
      _selectedGroup = null;
    }
    updatePropsPanel();
    render();
    showContextMenu(e, hit);
  } else {
    selectedGroupChild = null;
    _selectedGroup = null;
    hideContextMenu();
    showEmptyContextMenu(e);
  }
});

// ============== SVG 导出 ==============

function updateTrialStatus() {
  var el = document.getElementById('statusTrial');
  if (isPro()) {
    el.textContent = 'Pro';
    el.style.color = '#27ae60';
  } else if (isTrialActive()) {
    var days = getTrialDaysLeft();
    el.textContent = t('trial.daysLeft') + ': ' + days + ' ' + t('trial.day');
    el.style.color = days <= 3 ? '#e67e22' : '#666';
  } else {
    el.textContent = t('trial.expired');
    el.style.color = '#e74c3c';
  }
}

function activateDialog() {
  showPromptModal(t('about.title'), t('trial.enterOrderId'), '', function(orderId) {
    activateProLicense(orderId);
    updateTrialStatus();
    showModal(t('about.title'), t('trial.activate') + '!', [{text: t('modal.ok'), cls: 'btn-primary', action: function() {}}]);
  });
}

// ============== 初始化 ==============
(async function() {
  // 1. Check installer language BEFORE anything else
  await checkInstallerLang();
  // 2. Apply i18n with correct language
  initI18n(currentLang);
  document.getElementById('menuLang').textContent = currentLang === 'zh' ? '中/EN' : 'EN/中';
  // 3. Load or create default project
  if (!loadProjectsFromStorage()) {
    const id = 'p' + Date.now();
    const now = new Date().toISOString();
    projects = [{
      id, name: (I18N_DATA[currentLang] && I18N_DATA[currentLang]['project.defaultName']) || 'New Design',
      shapes: [],
      zoomLevel: 1, panX: 0, panY: 0,
      scaleValue: 0.5, gridSize: 20,
      nextId: 1,
      createdAt: now, modifiedAt: now
    }];
    activeProjectId = id;
    saveProjectsToStorage();
  }
  const activeProj = getCurrentProject();
  if (activeProj) {
    restoreProject(activeProj);
  } else if (projects.length > 0) {
    activeProjectId = projects[0].id;
    restoreProject(projects[0]);
    saveProjectsToStorage();
  }
  initLicense();
  updateTrialStatus();
  updateStorageStatus();
// 试用过期弹窗
if (isTrialExpired()) {
  setTimeout(function() {
    showModal(t('trial.expired'),
      t('trial.enterOrderId'),
      [
        {text: t('trial.activate'), cls: 'btn-primary', action: activateDialog},
        {text: t('about.title'), cls: '', action: function() {}}
      ]
    );
  }, 500);
}
updateProjectUI();
updatePixelsPerMeter();
resizeCanvas();
render();

})();
// 面板折叠切换
var panelToggleBtn = document.getElementById('btnToggleSidebar');
var panelToggleBtnR = document.getElementById('btnToggleProps');
if (panelToggleBtn) {
  panelToggleBtn.addEventListener('click', function() {
    var sidebar = document.getElementById('sidebar');
    var collapsed = sidebar.classList.toggle('collapsed');
    panelToggleBtn.textContent = collapsed ? '▶' : '◀';
    panelToggleBtn.title = collapsed ? '展开侧边栏' : '折叠侧边栏';
    try { localStorage.setItem('hs_sidebar_collapsed', collapsed ? '1' : '0'); } catch(e) {}
    setTimeout(function() { resizeCanvas(); render(); }, 250);
  });
  if (panelToggleBtnR) {
    panelToggleBtnR.addEventListener('click', function() {
      var props = document.getElementById('propsPanel');
      var collapsed = props.classList.toggle('collapsed');
      panelToggleBtnR.textContent = collapsed ? '◀' : '▶';
      panelToggleBtnR.title = collapsed ? '展开属性面板' : '折叠属性面板';
      try { localStorage.setItem('hs_props_collapsed', collapsed ? '1' : '0'); } catch(e) {}
      setTimeout(function() { resizeCanvas(); render(); }, 250);
    });
  }
  // 恢复上次状态
  try {
    if (localStorage.getItem('hs_sidebar_collapsed') === '1') panelToggleBtn.click();
    if (localStorage.getItem('hs_props_collapsed') === '1') panelToggleBtnR.click();
  } catch(e) {}
}
// 图层面板折叠切换
var layerToggle = document.getElementById('layerToggle');
var layerSection = document.getElementById('layerSection');
var layerList = document.getElementById('layerList');
if (layerToggle) {
  layerToggle.addEventListener('click', function(e) {
    e.stopPropagation();
    toggleLayerPanel();
  });
  document.getElementById('layerHeader').addEventListener('click', function() {
    toggleLayerPanel();
  });
  // 恢复上次状态
  try {
    if (localStorage.getItem('hs_layer_expanded') === '1') toggleLayerPanel();
  } catch(e) {}
}
function toggleLayerPanel() {
  var expanded = layerSection.classList.toggle('expanded');
  layerList.style.display = expanded ? '' : 'none';
  layerToggle.textContent = expanded ? '▲' : '▼';
  try { localStorage.setItem('hs_layer_expanded', expanded ? '1' : '0'); } catch(e) {}
}
