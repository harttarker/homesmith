// templates.js - 房小匠 HomeSmith 房间模板库
// Each template defined in meters, converted to pixels at import time
var roomTemplates = [
  {
    id: 'bedroom',
    name: '主卧室',
    nameEn: 'Master Bedroom',
    icon: '🛏',
    size: '4.2m × 3.6m',
    shapes: [
      // 房间轮廓 (墙)
      { type: 'rect', x: 0, y: 0, w: 4.2, h: 3.6, fillColor: '#f5f0e8', strokeColor: '#555', lineWidth: 3, lineStyle: 'solid', label: '主卧' },
      // 床
      { type: 'rect', x: 2.8, y: 1.8, w: 1.8, h: 2.0, fillColor: '#d4c8b8', strokeColor: '#888', lineWidth: 1.5, lineStyle: 'solid', label: '床' },
      // 床头柜
      { type: 'rect', x: 2.6, y: 2.5, w: 0.4, h: 0.4, fillColor: '#c4b8a8', strokeColor: '#777', lineWidth: 1, lineStyle: 'solid' },
      // 衣柜
      { type: 'rect', x: 2.8, y: 0.2, w: 1.2, h: 0.6, fillColor: '#b8c8d8', strokeColor: '#777', lineWidth: 1, lineStyle: 'solid', label: '衣柜' },
      // 门
      { type: 'door', x: 0.2, y: 2.2, w: 0.8, h: 0, fillColor: 'none', strokeColor: '#8B4513', lineWidth: 2, lineStyle: 'solid', label: '门' },
    ]
  },
  {
    id: 'livingroom',
    name: '客厅',
    nameEn: 'Living Room',
    icon: '🛋',
    size: '5.4m × 4.8m',
    shapes: [
      { type: 'rect', x: 0, y: 0, w: 5.4, h: 4.8, fillColor: '#faf8f5', strokeColor: '#555', lineWidth: 3, lineStyle: 'solid', label: '客厅' },
      // 沙发
      { type: 'rect', x: 0.2, y: 1.2, w: 2.4, h: 0.8, fillColor: '#8b7355', strokeColor: '#666', lineWidth: 1.5, lineStyle: 'solid', label: '沙发' },
      // 茶几
      { type: 'rect', x: 1.0, y: 2.4, w: 1.0, h: 0.6, fillColor: '#d4a574', strokeColor: '#999', lineWidth: 1, lineStyle: 'solid', label: '茶几' },
      // 电视柜
      { type: 'rect', x: 2.4, y: 4.0, w: 2.0, h: 0.5, fillColor: '#8b8378', strokeColor: '#777', lineWidth: 1, lineStyle: 'solid', label: '电视柜' },
      // 餐桌
      { type: 'rect', x: 3.2, y: 0.8, w: 1.2, h: 0.8, fillColor: '#c4a882', strokeColor: '#999', lineWidth: 1, lineStyle: 'solid' },
      // 门
      { type: 'door', x: 0.2, y: 4.0, w: 0.9, h: 0, fillColor: 'none', strokeColor: '#8B4513', lineWidth: 2, lineStyle: 'solid', label: '门' },
    ]
  },
  {
    id: 'kitchen',
    name: '厨房',
    nameEn: 'Kitchen',
    icon: '🍳',
    size: '3.6m × 2.7m',
    shapes: [
      { type: 'rect', x: 0, y: 0, w: 3.6, h: 2.7, fillColor: '#fafafa', strokeColor: '#555', lineWidth: 3, lineStyle: 'solid', label: '厨房' },
      // L型台面 (用多边形)
      { type: 'polygon', points: [
        {x: 0.2, y: 0.2}, {x: 2.0, y: 0.2}, {x: 2.0, y: 0.6}, {x: 3.2, y: 0.6}, {x: 3.2, y: 2.4}, {x: 0.2, y: 2.4}
      ], fillColor: '#e8e0d8', strokeColor: '#888', lineWidth: 1.5, lineStyle: 'solid', label: '台面' },
      // 水槽
      { type: 'rect', x: 1.2, y: 1.6, w: 0.6, h: 0.5, fillColor: '#c8d8e8', strokeColor: '#7799bb', lineWidth: 1, lineStyle: 'solid', label: '水槽' },
      // 灶台
      { type: 'rect', x: 2.6, y: 1.0, w: 0.5, h: 0.5, fillColor: '#ddd', strokeColor: '#999', lineWidth: 1, lineStyle: 'solid', label: '灶台' },
      // 冰箱
      { type: 'rect', x: 0.3, y: 0.3, w: 0.7, h: 0.7, fillColor: '#e0e0e0', strokeColor: '#aaa', lineWidth: 1, lineStyle: 'solid', label: '冰箱' },
    ]
  },
  {
    id: 'bathroom',
    name: '卫生间',
    nameEn: 'Bathroom',
    icon: '🛁',
    size: '2.4m × 2.1m',
    shapes: [
      { type: 'rect', x: 0, y: 0, w: 2.4, h: 2.1, fillColor: '#f0f4f8', strokeColor: '#555', lineWidth: 3, lineStyle: 'solid', label: '卫生间' },
      // 洗手台
      { type: 'rect', x: 0.2, y: 0.2, w: 0.8, h: 0.5, fillColor: '#e8e8e8', strokeColor: '#999', lineWidth: 1, lineStyle: 'solid', label: '洗手台' },
      // 马桶
      { type: 'circle', x: 1.2, y: 0.5, w: 0.25, h: 0.35, fillColor: '#f5f5f5', strokeColor: '#aaa', lineWidth: 1, lineStyle: 'solid' },
      // 淋浴区
      { type: 'rect', x: 1.2, y: 1.2, w: 1.0, h: 0.7, fillColor: '#d8e8f0', strokeColor: '#88aacc', lineWidth: 1, lineStyle: 'dashed', label: '淋浴' },
      // 门
      { type: 'door', x: 0.2, y: 1.5, w: 0.7, h: 0, fillColor: 'none', strokeColor: '#8B4513', lineWidth: 2, lineStyle: 'solid', label: '门' },
    ]
  },
  {
    id: 'study',
    name: '书房',
    nameEn: 'Study Room',
    icon: '📚',
    size: '3.0m × 3.0m',
    shapes: [
      { type: 'rect', x: 0, y: 0, w: 3.0, h: 3.0, fillColor: '#f8f6f2', strokeColor: '#555', lineWidth: 3, lineStyle: 'solid', label: '书房' },
      // 书桌
      { type: 'rect', x: 0.2, y: 0.4, w: 1.4, h: 0.6, fillColor: '#8b7355', strokeColor: '#666', lineWidth: 1.5, lineStyle: 'solid', label: '书桌' },
      // 书架
      { type: 'rect', x: 0.2, y: 1.4, w: 1.4, h: 0.3, fillColor: '#a08060', strokeColor: '#777', lineWidth: 1, lineStyle: 'solid' },
      { type: 'rect', x: 0.2, y: 1.8, w: 1.4, h: 0.3, fillColor: '#a08060', strokeColor: '#777', lineWidth: 1, lineStyle: 'solid' },
      { type: 'rect', x: 0.2, y: 2.2, w: 1.4, h: 0.3, fillColor: '#a08060', strokeColor: '#777', lineWidth: 1, lineStyle: 'solid' },
      // 椅子
      { type: 'rect', x: 1.2, y: 0.8, w: 0.5, h: 0.5, fillColor: '#c8c0b8', strokeColor: '#999', lineWidth: 1, lineStyle: 'solid' },
      // 门
      { type: 'door', x: 2.2, y: 0.2, w: 0.8, h: 0, fillColor: 'none', strokeColor: '#8B4513', lineWidth: 2, lineStyle: 'solid', label: '门' },
    ]
  },
  {
    id: 'studio',
    name: '工作室',
    nameEn: 'Studio',
    icon: '💼',
    size: '6.0m × 4.5m',
    shapes: [
      { type: 'rect', x: 0, y: 0, w: 6.0, h: 4.5, fillColor: '#fafafa', strokeColor: '#555', lineWidth: 3, lineStyle: 'solid', label: '工作室' },
      // 办公桌1
      { type: 'rect', x: 0.3, y: 0.5, w: 1.2, h: 0.6, fillColor: '#8b7355', strokeColor: '#666', lineWidth: 1.5, lineStyle: 'solid' },
      // 办公桌2
      { type: 'rect', x: 0.3, y: 1.8, w: 1.2, h: 0.6, fillColor: '#8b7355', strokeColor: '#666', lineWidth: 1.5, lineStyle: 'solid' },
      // 办公桌3
      { type: 'rect', x: 0.3, y: 3.1, w: 1.2, h: 0.6, fillColor: '#8b7355', strokeColor: '#666', lineWidth: 1.5, lineStyle: 'solid' },
      // 会议桌
      { type: 'rect', x: 3.0, y: 1.5, w: 2.0, h: 1.2, fillColor: '#c4a882', strokeColor: '#999', lineWidth: 1.5, lineStyle: 'solid', label: '会议桌' },
      // 文件柜
      { type: 'rect', x: 5.2, y: 0.3, w: 0.5, h: 1.2, fillColor: '#a0a8b0', strokeColor: '#777', lineWidth: 1, lineStyle: 'solid' },
      // 门 (双开)
      { type: 'door', x: 3.0, y: 0.1, w: 0.9, h: 0, fillColor: 'none', strokeColor: '#8B4513', lineWidth: 2, lineStyle: 'solid', label: '门' },
    ]
  }
];

function importTemplate(templateId) {
  var tpl = roomTemplates.find(function(t) { return t.id === templateId; });
  if (!tpl) return;

  var gridSize = getGridSize();
  var scaleValue = getScaleValue();
  var ppm = gridSize / scaleValue; // pixels per meter

  // Place template at canvas center
  var panCenterX = -panX / zoomLevel + canvas.width / 2 / zoomLevel;
  var panCenterY = -panY / zoomLevel + canvas.height / 2 / zoomLevel;

  var tplWidthM = 0, tplHeightM = 0;
  tpl.shapes.forEach(function(s) {
    var r = s.x + (s.w || 0);
    var b = s.y + (s.h || 0);
    if (r > tplWidthM) tplWidthM = r;
    if (b > tplHeightM) tplHeightM = b;
  });

  var startX = panCenterX - (tplWidthM * ppm) / 2;
  var startY = panCenterY - (tplHeightM * ppm) / 2;

  saveState();

  tpl.shapes.forEach(function(s) {
    var newShape = JSON.parse(JSON.stringify(s));
    newShape.id = nextId++;

    // Convert meters to pixels
    if (s.type === 'rect' || s.type === 'wall' || s.type === 'window') {
      newShape.x = startX + s.x * ppm;
      newShape.y = startY + s.y * ppm;
      newShape.width = (s.w || 0) * ppm;
      newShape.height = (s.h || 0) * ppm;
    } else if (s.type === 'circle') {
      newShape.x = startX + (s.x || 0) * ppm;
      newShape.y = startY + (s.y || 0) * ppm;
      newShape.rx = (s.w || s.rx || 0) * ppm;
      newShape.ry = (s.h || s.ry || 0) * ppm;
    } else if (s.type === 'line' || s.type === 'arrow') {
      newShape.x = startX + s.x * ppm;
      newShape.y = startY + s.y * ppm;
      if (s.x2 !== undefined) newShape.x2 = startX + s.x2 * ppm;
      if (s.y2 !== undefined) newShape.y2 = startY + s.y2 * ppm;
      if (s.w) { newShape.x2 = newShape.x + s.w * ppm; newShape.y2 = newShape.y; }
    } else if (s.type === 'door') {
      newShape.x = startX + s.x * ppm;
      newShape.y = startY + s.y * ppm;
      newShape.x2 = newShape.x + (s.w || 0.8) * ppm;
      newShape.y2 = newShape.y;
      newShape.rotation = s.rotation || 90;
    } else if (s.type === 'polygon' && s.points) {
      newShape.points = s.points.map(function(p) {
        return { x: startX + p.x * ppm, y: startY + p.y * ppm };
      });
    } else if (s.type === 'triangle') {
      newShape.x = startX + s.x * ppm;
      newShape.y = startY + s.y * ppm;
      newShape.width = (s.w || 0) * ppm;
      newShape.height = (s.h || 0) * ppm;
    } else if (s.type === 'text') {
      newShape.x = startX + s.x * ppm;
      newShape.y = startY + s.y * ppm;
    }

    // Clean up template-specific properties
    delete newShape.w;
    delete newShape.h;
    delete newShape.cx;
    delete newShape.cy;
    delete newShape.label;

    shapes.push(newShape);
  });

  selectedIds.clear();
  render();
  updatePropsPanel();
}

function showTemplateBrowser() {
  var currentLang = (window.currentLang) || 'zh';
  var title = currentLang === 'zh' ? '模板库' : 'Template Library';
  var importLabel = currentLang === 'zh' ? '导入' : 'Import';
  var cancelLabel = currentLang === 'zh' ? '取消' : 'Cancel';

  var html = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;max-height:400px;overflow-y:auto;padding:4px">';
  roomTemplates.forEach(function(tpl) {
    var name = currentLang === 'zh' ? tpl.name : tpl.nameEn;
    html += '<div style="border:1px solid #ddd;border-radius:6px;padding:10px;cursor:pointer;text-align:center;' +
      'background:#fafafa;transition:all 0.15s" ' +
      'onmouseover="this.style.borderColor=\'#1a73e8\';this.style.background=\'#e8f0fe\'" ' +
      'onmouseout="this.style.borderColor=\'#ddd\';this.style.background=\'#fafafa\'" ' +
      'onclick="hideModal();importTemplate(\'' + tpl.id + '\')">' +
      '<div style="font-size:28px;margin-bottom:6px">' + tpl.icon + '</div>' +
      '<div style="font-size:12px;font-weight:bold;color:#333">' + name + '</div>' +
      '<div style="font-size:10px;color:#999;margin-top:2px">' + tpl.size + '</div>' +
      '</div>';
  });
  html += '</div>';

  showModal(title, html, [
    {text: cancelLabel, cls: '', action: function() {}}
  ]);
}

// Add template button to sidebar (runs on load)
(function() {
  var toolPanel = document.querySelector('.tool-panel');
  if (!toolPanel) return;

  var sep = document.createElement('div');
  sep.className = 'tool-sep';
  toolPanel.appendChild(sep);

  var btn = document.createElement('button');
  btn.className = 'tool-btn';
  btn.title = '模板库 (Template Library)';
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="3" y="3" width="7" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="3" width="7" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="14" width="7" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="14" width="7" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="2"/></svg>' +
    '<span>模板</span>';
  btn.addEventListener('click', showTemplateBrowser);
  toolPanel.appendChild(btn);
})();
