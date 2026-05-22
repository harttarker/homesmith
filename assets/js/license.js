// ============== 功能门控 License ==============
// 免费版 vs 专业版功能控制
// 专业版功能通过内购解锁，本地存储解锁状态
// 14天试用期，到期后未激活则限制功能

var LICENSE_KEY = 'homesmith_license';
var TRIAL_DAYS = 14;
var TRIAL_START_KEY = 'homesmith_trial_start';

// 专业版功能列表
var PRO_FEATURES = {
  layers: { name: '图层管理', nameEn: 'Layers', icon: '📑' },
  groups: { name: '编组/解组', nameEn: 'Groups', icon: '🔗' },
  templates: { name: '模板库', nameEn: 'Templates', icon: '📋' },
  wallTool: { name: '墙体工具', nameEn: 'Wall Tool', icon: '🧱' },
  doorWindow: { name: '门窗符号', nameEn: 'Doors & Windows', icon: '🚪' },
  dimensions: { name: '尺寸标注', nameEn: 'Dimensions', icon: '📏' },
  pdfExport: { name: 'PDF导出', nameEn: 'PDF Export', icon: '📄' },
  svgExport: { name: 'SVG导出', nameEn: 'SVG Export', icon: '📐' },
  imageImport: { name: '底图导入', nameEn: 'Image Import', icon: '🖼️' },
  printLayout: { name: '打印布局', nameEn: 'Print Layout', icon: '🖨️' },
};

var licenseState = {
  activated: false,
  orderId: '',
  activateDate: '',
  deviceId: '',
  trialStart: '',
  trialExpired: false
};

function initLicense() {
  try {
    var raw = localStorage.getItem(LICENSE_KEY);
    if (raw) {
      var data = JSON.parse(raw);
      licenseState = Object.assign(licenseState, data);
    }
    // 初始化或读取试用开始日期
    if (!licenseState.trialStart) {
      licenseState.trialStart = new Date().toISOString();
      saveLicense();
    }
    // 检查试用是否过期
    checkTrial();
  } catch (e) {
    console.warn('License load failed:', e);
  }
}

function checkTrial() {
  if (licenseState.activated) {
    licenseState.trialExpired = false;
    return;
  }
  var start = new Date(licenseState.trialStart);
  var now = new Date();
  var daysPassed = (now - start) / (1000 * 60 * 60 * 24);
  licenseState.trialExpired = daysPassed > TRIAL_DAYS;
}

function getTrialDaysLeft() {
  if (licenseState.activated) return -1;
  var start = new Date(licenseState.trialStart);
  var now = new Date();
  var daysPassed = (now - start) / (1000 * 60 * 60 * 24);
  return Math.max(0, Math.ceil(TRIAL_DAYS - daysPassed));
}

function isTrialActive() {
  return !licenseState.activated && !licenseState.trialExpired;
}

function isTrialExpired() {
  return !licenseState.activated && licenseState.trialExpired;
}

function isPro() {
  return licenseState.activated;
}

function isFree() {
  return !licenseState.activated;
}

function addWatermark(ctx, width, height) {
  var text = '房小匠 HomeSmith - 试用版';
  var fontSize = Math.max(16, Math.min(36, Math.floor(width / 25)));
  ctx.save();
  ctx.font = fontSize + 'px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(150, 150, 150, 0.3)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // 对角平铺水印
  var spacing = fontSize * 8;
  for (var y = -spacing; y < height + spacing; y += spacing) {
    for (var x = -spacing; x < width + spacing; x += spacing) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-25 * Math.PI / 180);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

function canUseFeature(featureId) {
  if (!PRO_FEATURES[featureId]) return true;
  return licenseState.activated;
}

function getLockedFeatures() {
  return Object.keys(PRO_FEATURES).filter(function(id) { return !licenseState.activated; });
}

function getProFeatureInfo(featureId) {
  return PRO_FEATURES[featureId] || null;
}

function activateProLicense(orderId) {
  licenseState.activated = true;
  licenseState.orderId = orderId;
  licenseState.activateDate = new Date().toISOString();
  licenseState.deviceId = 'device_' + Date.now().toString(36);
  saveLicense();
}

function getDeviceId() {
  if (!licenseState.deviceId) {
    licenseState.deviceId = 'device_' + Date.now().toString(36);
    saveLicense();
  }
  return licenseState.deviceId;
}

function saveLicense() {
  try {
    localStorage.setItem(LICENSE_KEY, JSON.stringify(licenseState));
  } catch (e) {
    console.warn('License save failed:', e);
  }
}

function markProFeature(el, featureId) {
  if (!canUseFeature(featureId)) {
    var lock = document.createElement('span');
    lock.textContent = ' 🔒';
    lock.style.cssText = 'font-size:10px;opacity:0.6';
    el.appendChild(lock);
    el.addEventListener('click', function(e) {
      if (!isPro()) {
        e.preventDefault();
        e.stopPropagation();
        showUpgradePrompt(featureId);
      }
    }, true);
  }
}

function showUpgradePrompt(featureId) {
  var info = PRO_FEATURES[featureId] || { name: featureId };
  var msg = '"' + info.name + '" 是专业版功能。\n\n升级到专业版可解锁：\n' +
    Object.keys(PRO_FEATURES).map(function(k) { return '• ' + PRO_FEATURES[k].name; }).join('\n');
  alert(msg);
}
