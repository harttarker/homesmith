// sync.js — Tencent COS cloud sync for HomeSmith
// Uses cos-js-sdk-v5 (CDN loaded in index.html)

var cosConfig = {
  bucket: 'tooldata-1415509916',
  region: 'ap-guangzhou',
  syncPath: 'homesmith/projects.json',
  backupPrefix: 'homesmith/backups/',
  maxBackups: 5
};

var syncConfig = {
  enabled: false,
  interval: 300,
  lastSync: null,
  syncStatus: 'idle'
};

// ====== Credential persistence ======
function getCredentials() {
  try {
    return JSON.parse(localStorage.getItem('hs_cos_creds') || '{}');
  } catch(e) { return {}; }
}

function saveCredentials(creds) {
  localStorage.setItem('hs_cos_creds', JSON.stringify(creds));
}

function hasCredentials() {
  var c = getCredentials();
  return !!(c.secretId && c.secretKey);
}

// ====== COS client (matches cos_service.js pattern) ======
function getCosClient() {
  var creds = getCredentials();
  if (!creds.secretId || !creds.secretKey) throw new Error('Credentials not configured');
  return new COS({
    SecretId: creds.secretId,
    SecretKey: creds.secretKey
  });
}

// ====== Core COS operations (Promise-wrapped, matching cos_service.js) ======

function listCloudObjects(prefix, maxKeys) {
  maxKeys = maxKeys || 100;
  var cos = getCosClient();
  return new Promise(function(resolve, reject) {
    cos.getBucket({
      Bucket: cosConfig.bucket,
      Region: cosConfig.region,
      Prefix: prefix || '',
      MaxKeys: maxKeys
    }, function(err, data) {
      if (err) return reject(err);
      resolve((data.Contents || []).map(function(obj) {
        return { key: obj.Key, size: parseInt(obj.Size) || 0, lastModified: obj.LastModified || '', etag: obj.ETag || '' };
      }));
    });
  });
}

function getCloudObject(key) {
  var cos = getCosClient();
  return new Promise(function(resolve, reject) {
    cos.getObject({
      Bucket: cosConfig.bucket,
      Region: cosConfig.region,
      Key: key
    }, function(err, data) {
      if (err) {
        if (err.statusCode === 404 || (err.error && err.error.Code === 'NoSuchKey')) return resolve(null);
        return reject(err);
      }
      resolve(data.Body);
    });
  });
}

function putCloudObject(key, body) {
  var cos = getCosClient();
  return new Promise(function(resolve, reject) {
    cos.putObject({
      Bucket: cosConfig.bucket,
      Region: cosConfig.region,
      Key: key,
      Body: body
    }, function(err, data) {
      if (err) return reject(err);
      resolve({ etag: data.ETag, location: data.Location });
    });
  });
}

function deleteCloudObject(key) {
  var cos = getCosClient();
  return new Promise(function(resolve, reject) {
    cos.deleteObject({
      Bucket: cosConfig.bucket,
      Region: cosConfig.region,
      Key: key
    }, function(err) {
      if (err) return reject(err);
      resolve();
    });
  });
}

function copyCloudObject(srcKey, dstKey) {
  var cos = getCosClient();
  return new Promise(function(resolve, reject) {
    cos.putObjectCopy({
      Bucket: cosConfig.bucket,
      Region: cosConfig.region,
      Key: dstKey,
      CopySource: cosConfig.bucket + '.cos.' + cosConfig.region + '.myqcloud.com/' + srcKey
    }, function(err, data) {
      if (err) return reject(err);
      resolve({ etag: data.ETag });
    });
  });
}

// ====== Version backup ======
async function createBackup() {
  try {
    var ts = new Date().toISOString().replace(/[:.]/g, '-');
    var backupKey = cosConfig.backupPrefix + 'projects-' + ts + '.json';
    await copyCloudObject(cosConfig.syncPath, backupKey);
    return backupKey;
  } catch (e) {
    console.warn('Backup creation failed (non-fatal):', e);
    return null;
  }
}

async function purgeOldBackups() {
  try {
    var files = await listCloudObjects(cosConfig.backupPrefix, 100);
    var backups = files.filter(function(o) { return o.key !== cosConfig.backupPrefix; });
    if (backups.length <= cosConfig.maxBackups) return;
    backups.sort(function(a, b) { return a.lastModified < b.lastModified ? 1 : -1; });
    var toDelete = backups.slice(cosConfig.maxBackups);
    for (var i = 0; i < toDelete.length; i++) {
      try { await deleteCloudObject(toDelete[i].key); } catch (e) { /* best-effort */ }
    }
  } catch (e) { /* non-fatal */ }
}

// ====== Pull / Push project data ======
async function pullFromCOS() {
  var text = await getCloudObject(cosConfig.syncPath);
  if (!text) return null;
  try { return JSON.parse(text); } catch (e) { return null; }
}

async function pushToCOS() {
  var payload = JSON.stringify({
    version: 1,
    projects: projects,
    activeProjectId: activeProjectId,
    clientTime: Date.now()
  });
  return putCloudObject(cosConfig.syncPath, payload);
}

// ====== Merge (timestamp-based conflict resolution) ======
function mergeProjects(local, remote) {
  var localMap = {};
  var remoteMap = {};

  local.forEach(function(p) { localMap[p.id] = p; });
  remote.forEach(function(p) { remoteMap[p.id] = p; });

  var allIds = new Set();
  local.forEach(function(p) { allIds.add(p.id); });
  remote.forEach(function(p) { allIds.add(p.id); });

  var merged = [];
  allIds.forEach(function(id) {
    var lp = localMap[id];
    var rp = remoteMap[id];
    if (!lp) { merged.push(rp); }
    else if (!rp) { merged.push(lp); }
    else {
      var lt = new Date(lp.modifiedAt || 0).getTime();
      var rt = new Date(rp.modifiedAt || 0).getTime();
      merged.push(lt >= rt ? lp : rp);
    }
  });

  return { projects: merged };
}

// ====== Full sync ======
// silent=true: only update status bar (for auto-sync). silent=false/omitted: show modal on result.
function syncNow(silent) {
  if (!hasCredentials()) {
    if (!silent) {
      showModal(t('cloudSync'), t('sync.configRequired'), [
        {text: t('sync.configure'), cls: 'btn-primary', action: function() { showSyncSettings(); }},
        {text: t('modal.cancel'), cls: '', action: function() {}}
      ]);
    }
    return;
  }

  updateSyncStatus('syncing', t('sync.syncing'));

  var hadRemote = false;
  var mergedCount = 0;

  // Step 1: verify connectivity by listing (like testList)
  listCloudObjects('homesmith/', 1).then(function() {
    // Step 2: pull remote data
    return pullFromCOS();
  }).then(function(serverData) {
    // Step 3: merge if remote exists
    if (serverData && serverData.projects && serverData.projects.length) {
      hadRemote = true;
      var localCount = projects.length;
      var merged = mergeProjects(projects, serverData.projects);
      projects = merged.projects;
      mergedCount = Math.abs(projects.length - localCount);
      if (!activeProjectId && projects.length > 0) activeProjectId = projects[0].id;
    }

    // Step 4: create backup if remote exists, then push
    return pullFromCOS().then(function(existingData) {
      if (existingData) return createBackup();
      return null;
    }).then(function() {
      return pushToCOS();
    }).then(function() {
      return purgeOldBackups();
    });
  }).then(function() {
    saveCurrentProject();
    saveProjectsToStorage();
    updateProjectUI();
    updatePropsPanel();
    render();

    syncConfig.lastSync = Date.now();
    saveSyncConfig();

    var timeStr = new Date().toLocaleTimeString();
    var statusMsg = t('sync.synced') + ' ' + timeStr;
    updateSyncStatus('success', statusMsg);

    // Show result modal for manual sync
    if (!silent) {
      var detail;
      if (!hadRemote) {
        detail = t('sync.firstSyncHint');
      } else if (mergedCount > 0) {
        detail = t('sync.merged');
      } else {
        detail = statusMsg;
      }
      showModal(t('sync.success'), detail, [
        {text: t('modal.ok'), cls: 'btn-primary', action: function() {}}
      ]);
    }
  }).catch(function(err) {
    console.warn('Sync error:', err);
    var msg = err.message || String(err);
    if (err.error) msg = err.error.Message || err.error.Code || msg;
    var failMsg = t('sync.failed') + ': ' + msg;
    updateSyncStatus('error', failMsg);

    if (!silent) {
      showModal(t('sync.failed'), msg, [
        {text: t('modal.ok'), cls: 'btn-primary', action: function() {}}
      ]);
    }
  });
}

// ====== Auto-sync ======
var syncTimer = null;
function startAutoSync() {
  stopAutoSync();
  if (!syncConfig.enabled || syncConfig.interval <= 0) return;
  syncTimer = setInterval(function() { syncNow(true); }, syncConfig.interval * 1000);
}

function stopAutoSync() {
  if (syncTimer) { clearInterval(syncTimer); syncTimer = null; }
}

// ====== Config persistence ======
function loadSyncConfig() {
  try {
    var saved = localStorage.getItem('hs_sync_config');
    if (saved) {
      var parsed = JSON.parse(saved);
      syncConfig.enabled = parsed.enabled || false;
      syncConfig.interval = parsed.interval || 300;
      syncConfig.lastSync = parsed.lastSync || null;
    }
  } catch(e) {}
}

function saveSyncConfig() {
  try {
    localStorage.setItem('hs_sync_config', JSON.stringify(syncConfig));
  } catch(e) {}
}

// ====== UI helpers ======
function updateSyncStatus(status, msg) {
  syncConfig.syncStatus = status;
  var el = document.getElementById('statusSync');
  if (!el) return;
  var icons = { idle: '☁️', syncing: '🔄', success: '☁️', error: '⚠️' };
  el.textContent = (icons[status] || '☁️') + ' ' + (msg || '云同步');
  el.title = msg || '';
  if (status === 'syncing') el.style.color = '#f0c040';
  else if (status === 'error') el.style.color = '#e74c3c';
  else el.style.color = '#ccc';
}

function escHtml(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function buildCopyBlock(title, content) {
  var wrap = document.createElement('div');
  wrap.style.cssText = 'margin:6px 0;border:1px solid #444;border-radius:3px;overflow:hidden';

  var bar = document.createElement('div');
  bar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:3px 8px;background:#333;font-size:10px;color:#aaa';
  bar.innerHTML = '<span>' + escHtml(title) + '</span>';

  var btn = document.createElement('button');
  btn.textContent = '复制';
  btn.style.cssText = 'padding:1px 8px;font-size:10px;border:1px solid #666;border-radius:2px;background:#555;color:#ccc;cursor:pointer;font-family:inherit';
  btn.onclick = function() {
    navigator.clipboard.writeText(content).then(function() {
      btn.textContent = '已复制';
      setTimeout(function() { btn.textContent = '复制'; }, 1500);
    }).catch(function() { btn.textContent = '失败'; });
  };
  bar.appendChild(btn);

  var pre = document.createElement('pre');
  pre.style.cssText = 'margin:0;padding:6px 8px;font-size:10px;font-family:Consolas,monospace;white-space:pre-wrap;word-break:break-all;background:#1e1e1e;color:#d4d4d4;max-height:200px;overflow-y:auto';
  pre.textContent = content;

  wrap.appendChild(bar);
  wrap.appendChild(pre);
  return wrap;
}

function logLine(container, msg) {
  var div = document.createElement('div');
  div.style.cssText = 'font-size:10px;font-family:Consolas,monospace;margin:2px 0';
  div.textContent = msg;
  container.appendChild(div);
}

// ====== Connection diagnostic (matches test_cos.html + cos_service.js) ======
async function runSyncTest() {
  var resultEl = document.getElementById('syncTestResult');
  if (!resultEl) return;

  // Save current form credentials before testing
  var sidEl = document.getElementById('syncSecretId');
  var skeyEl = document.getElementById('syncSecretKey');
  if (sidEl && skeyEl) {
    saveCredentials({
      secretId: sidEl.value.trim(),
      secretKey: skeyEl.value.trim()
    });
  }

  resultEl.style.display = 'block';
  resultEl.innerHTML = '';
  var frag = document.createDocumentFragment();
  function log(msg) { logLine(frag, msg); }

  log('=== 腾讯云 COS 连接测试 ===');
  log('时间: ' + new Date().toISOString());
  log('Region: ' + cosConfig.region);
  log('Bucket: ' + cosConfig.bucket);
  log('');

  // Test 1: credentials
  var creds = getCredentials();
  if (!creds.secretId || !creds.secretKey) {
    log('[FAIL] 未配置SecretId/SecretKey');
    resultEl.appendChild(frag); return;
  }
  log('[INFO] 凭证: SecretId=' + creds.secretId.slice(0, 10) + '...');

  // Test 2: SDK available
  if (typeof COS === 'undefined') {
    log('[FAIL] cos-js-sdk-v5 未加载 (检查CDN)');
    resultEl.appendChild(frag); return;
  }
  log('[INFO] cos-js-sdk-v5 已加载');

  // Test 3: list objects (like testList in test_cos.html)
  log('');
  log('--- 1. 列出存储桶文件 (testList) ---');
  try {
    var files = await listCloudObjects('homesmith/', 50);
    if (files.length === 0) {
      log('[INFO] homesmith/ 下暂无文件');
    } else {
      log('[INFO] 共 ' + files.length + ' 个文件:');
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        var sizeStr = f.size < 1024 ? f.size + ' B' : (f.size / 1024).toFixed(1) + ' KB';
        log('  ' + f.key + '  (' + sizeStr + ')');
      }
    }
    log('[OK] 连接正常 — getBucket 成功');
  } catch (e) {
    log('[FAIL] 列出文件失败: ' + (e.message || String(e)));
    if (e.error) log('[FAIL] Code: ' + (e.error.Code || 'N/A') + ' Message: ' + (e.error.Message || ''));
    resultEl.appendChild(frag); return;
  }

  // Test 4: upload string (like testUploadString)
  log('');
  log('--- 2. 上传字符串测试 (testUploadString) ---');
  var testKey = 'homesmith/_test_' + Date.now() + '.json';
  var testContent = JSON.stringify({
    version: 1,
    test: true,
    timestamp: Date.now(),
    message: 'HomeSmith connection test'
  });
  try {
    var putResult = await putCloudObject(testKey, testContent);
    log('[OK] 上传成功! ETag: ' + putResult.etag);

    // Test 5: download to verify
    log('');
    log('--- 3. 下载验证 (testGetObject) ---');
    var downloaded = await getCloudObject(testKey);
    if (downloaded === testContent) {
      log('[OK] 下载验证成功 — 内容一致');
    } else {
      log('[FAIL] 下载内容不匹配');
    }

    // Test 6: delete test file
    log('');
    log('--- 4. 删除测试文件 (testDelete) ---');
    await deleteCloudObject(testKey);
    log('[OK] 测试文件已清理');
  } catch (e) {
    log('[FAIL] 上传/下载测试失败: ' + (e.message || String(e)));
    if (e.error) log('[FAIL] Code: ' + (e.error.Code || 'N/A') + ' Message: ' + (e.error.Message || ''));
    resultEl.appendChild(frag); return;
  }

  // Test 7: GET projects.json (like testGetObject for sync file)
  log('');
  log('--- 5. 获取同步文件 ---');
  try {
    var remoteText = await getCloudObject(cosConfig.syncPath);
    if (remoteText === null) {
      log('[INFO] ' + cosConfig.syncPath + ' 尚不存在 (首次同步将自动创建)');
    } else {
      try {
        var remoteData = JSON.parse(remoteText);
        if (remoteData.projects) log('[INFO] 远程数据: ' + remoteData.projects.length + ' 个项目, clientTime=' + (remoteData.clientTime || 'N/A'));
      } catch (e) {
        log('[INFO] 文件存在但非JSON (' + remoteText.length + ' bytes)');
      }
    }
    log('[OK] getObject 成功');
  } catch (e) {
    log('[FAIL] getObject 失败: ' + (e.message || String(e)));
  }

  log('');
  log('=== 测试完成 ===');
  resultEl.appendChild(frag);
}

// ====== Cloud file browser (inline in settings) ======
async function refreshCloudFiles() {
  var container = document.getElementById('cloudFileList');
  if (!container) return;
  container.style.display = 'block';
  container.innerHTML = '<span style="color:#999;font-size:11px;">加载中...</span>';

  try {
    var files = await listCloudObjects('homesmith/', 50);
    if (files.length === 0) {
      container.innerHTML = '<span style="color:#999;font-size:11px;">(云端暂无文件)</span>';
      return;
    }
    var html = '';
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var sizeStr = f.size < 1024 ? f.size + ' B' : (f.size / 1024).toFixed(1) + ' KB';
      var isBackup = f.key.indexOf('backups/') !== -1;
      var isTest = f.key.indexOf('_test_') !== -1;
      var icon = isBackup ? '📋' : (isTest ? '🧪' : '📄');
      var cls = (!isBackup && !isTest) ? ' style="font-weight:bold"' : '';
      html += '<div' + cls + ' style="display:flex;align-items:center;gap:6px;padding:4px 6px;margin:2px 0;border-radius:2px;font-size:10px;font-family:monospace;background:#2a2a2a">' +
        '<span>' + icon + '</span>' +
        '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + escHtml(f.key) + '</span>' +
        '<span style="color:#888;white-space:nowrap">' + sizeStr + '</span>' +
        '<span style="color:#666;white-space:nowrap">' + escHtml((f.lastModified || '').slice(0, 19)) + '</span>' +
        '<button onclick="downloadCloudFile(\'' + escHtml(f.key) + '\')" style="font-size:9px;padding:1px 6px;border:1px solid #488;border-radius:2px;background:#366;color:#acc;cursor:pointer;margin-right:2px" title="下载">↓</button>' +
        '<button onclick="deleteCloudFile(\'' + escHtml(f.key) + '\')" style="font-size:9px;padding:1px 6px;border:1px solid #844;border-radius:2px;background:#633;color:#faa;cursor:pointer" title="删除">✕</button>' +
        '</div>';
    }
    container.innerHTML = html;
  } catch (e) {
    var errMsg = e.message || String(e);
    if (e.error) errMsg = e.error.Message || e.error.Code || errMsg;
    container.innerHTML = '<span style="color:#e74c3c;font-size:11px;">加载失败: ' + escHtml(errMsg) + '</span>';
  }
}

async function deleteCloudFile(key) {
  if (!confirm('确定要删除云端文件？\n' + key)) return;
  try {
    await deleteCloudObject(key);
    refreshCloudFiles();
  } catch (e) {
    var errMsg = e.message || String(e);
    if (e.error) errMsg = e.error.Message || e.error.Code || errMsg;
    alert('删除失败: ' + errMsg);
  }
}

async function downloadCloudFile(key) {
  try {
    var text = await getCloudObject(key);
    if (text === null) { alert('文件不存在'); return; }

    // Try to parse as JSON for project import
    try {
      var data = JSON.parse(text);
      if (data.projects && Array.isArray(data.projects) && data.projects.length > 0) {
        if (confirm('云端文件包含 ' + data.projects.length + ' 个项目，是否导入？\n(新项目会添加，已有项目按时间合并)')) {
          var localMap = {};
          projects.forEach(function(p) { localMap[p.id] = p; });
          var imported = 0;
          data.projects.forEach(function(p) {
            if (!localMap[p.id]) { projects.push(p); imported++; }
            else {
              var lt = new Date(localMap[p.id].modifiedAt || 0).getTime();
              var rt = new Date(p.modifiedAt || 0).getTime();
              if (rt > lt) {
                var idx = projects.indexOf(localMap[p.id]);
                if (idx >= 0) projects[idx] = p;
              }
            }
          });
          saveProjectsToStorage();
          updateProjectUI();
          if (!activeProjectId && projects.length > 0) activeProjectId = projects[0].id;
          saveCurrentProject();
          updatePropsPanel();
          render();
          alert('已导入 ' + imported + ' 个新项目');
        }
        return;
      }
    } catch(e) {}

    // Download as file
    var blob = new Blob([text], { type: 'application/octet-stream' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = key.split('/').pop();
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  } catch (e) {
    var errMsg = e.message || String(e);
    if (e.error) errMsg = e.error.Message || e.error.Code || errMsg;
    alert('下载失败: ' + errMsg);
  }
}

// ====== Sync Settings ======
function showSyncSettings() {
  var creds = getCredentials();
  var html = '' +
    '<div class="field" style="margin-bottom:10px">' +
    '<label style="font-size:11px;color:#888;display:block;margin-bottom:4px">' + t('sync.enableLabel') + '</label>' +
    '<div class="checkbox-row"><input type="checkbox" id="syncEnabled" ' + (syncConfig.enabled ? 'checked' : '') + '>' +
    '<label for="syncEnabled" style="font-size:12px;color:#333">' + t('sync.autoSyncDesc') + '</label></div>' +
    '</div>' +
    '<div class="field" style="margin-bottom:10px">' +
    '<label style="font-size:11px;color:#888;display:block;margin-bottom:4px">SecretId</label>' +
    '<input type="password" id="syncSecretId" value="' + (creds.secretId || '') + '" placeholder="AKID..." style="width:100%;padding:6px 8px;border:1px solid #ddd;border-radius:3px;font-size:12px;font-family:inherit">' +
    '</div>' +
    '<div class="field" style="margin-bottom:10px">' +
    '<label style="font-size:11px;color:#888;display:block;margin-bottom:4px">SecretKey</label>' +
    '<input type="password" id="syncSecretKey" value="' + (creds.secretKey || '') + '" placeholder="' + t('sync.secretKeyPlaceholder') + '" style="width:100%;padding:6px 8px;border:1px solid #ddd;border-radius:3px;font-size:12px;font-family:inherit">' +
    '</div>' +
    '<div class="field" style="margin-bottom:10px">' +
    '<label style="font-size:11px;color:#888;display:block;margin-bottom:4px">' + t('sync.intervalDesc') + '</label>' +
    '<input type="number" id="syncInterval" value="' + syncConfig.interval + '" min="0" max="3600" step="30" style="width:100%;padding:6px 8px;border:1px solid #ddd;border-radius:3px;font-size:12px;font-family:inherit">' +
    '</div>' +
    '<div style="margin-top:10px;display:flex;gap:6px">' +
    '<button type="button" onclick="runSyncTest()" style="flex:1;padding:6px;border:1px solid #1a73e8;border-radius:3px;background:#e8f0fe;color:#1a73e8;cursor:pointer;font-family:inherit;font-size:12px">' + t('sync.testConnBtn') + '</button>' +
    '<button type="button" onclick="refreshCloudFiles()" style="flex:1;padding:6px;border:1px solid #27ae60;border-radius:3px;background:#e8faf0;color:#27ae60;cursor:pointer;font-family:inherit;font-size:12px">' + t('sync.refreshFilesBtn') + '</button>' +
    '</div>' +
    '<div id="syncTestResult" style="margin-top:8px;max-height:250px;overflow-y:auto;background:#1e1e1e;color:#d4d4d4;padding:8px;border-radius:3px;font-family:monospace;display:none"></div>' +
    '<div id="cloudFileList" style="margin-top:8px;max-height:250px;overflow-y:auto;background:#1e1e1e;color:#d4d4d4;padding:8px;border-radius:3px;font-family:monospace;display:none"></div>';

  showModal(t('sync.settings'), html, [
    {text: t('sync.save'), cls: 'btn-primary', action: function() {
      saveCredentials({
        secretId: document.getElementById('syncSecretId').value.trim(),
        secretKey: document.getElementById('syncSecretKey').value.trim()
      });
      syncConfig.enabled = document.getElementById('syncEnabled').checked;
      syncConfig.interval = parseInt(document.getElementById('syncInterval').value) || 0;
      saveSyncConfig();
      if (syncConfig.enabled) {
        startAutoSync();
        syncNow();
      } else {
        stopAutoSync();
        updateSyncStatus('idle', t('sync.disabled'));
      }
    }},
    {text: t('sync.syncNow'), cls: '', action: function() {
      saveCredentials({
        secretId: document.getElementById('syncSecretId').value.trim(),
        secretKey: document.getElementById('syncSecretKey').value.trim()
      });
      syncConfig.enabled = true;
      syncConfig.interval = parseInt(document.getElementById('syncInterval').value) || 0;
      saveSyncConfig();
      startAutoSync();
      syncNow();
    }},
    {text: t('modal.cancel'), cls: '', action: function() {}}
  ]);
}

// ====== Init ======
function initSyncUI() {
  var syncBtn = document.getElementById('btnSync');
  if (syncBtn) {
    syncBtn.addEventListener('click', function() { syncNow(); });
    syncBtn.addEventListener('contextmenu', function(e) {
      e.preventDefault();
      showSyncSettings();
    });
  }

  var statusbar = document.querySelector('.statusbar');
  if (statusbar) {
    var el = document.createElement('span');
    el.id = 'statusSync';
    el.style.marginLeft = '12px';
    el.style.opacity = '0.8';
    statusbar.appendChild(el);
  }

  loadSyncConfig();
  updateSyncStatus('idle',
    syncConfig.enabled ? (syncConfig.lastSync ? t('sync.lastSync') + ': ' + new Date(syncConfig.lastSync).toLocaleTimeString() : t('sync.configured')) : t('sync.notConfigured'));
  if (syncConfig.enabled) startAutoSync();
}

initSyncUI();
