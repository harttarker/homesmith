// ============== i18n 多语言 ==============
var I18N_KEY = 'homesmith_lang';

function detectSystemLang() {
  var lang = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
  // zh-CN, zh-TW, zh-HK, zh-SG, zh-MO, zh-* → zh; everything else → en
  if (lang.indexOf('zh') === 0) return 'zh';
  return 'en';
}

var currentLang = localStorage.getItem(I18N_KEY) || detectSystemLang();
var translations = {};

// Inline translation data — no network fetch required
var I18N_DATA = {
  zh: {
    "app.title": "房小匠 HomeSmith",
    "app.toolbar.scale": "比例尺",
    "app.toolbar.gridUnit": "1格=",
    "app.toolbar.meter": "米",
    "app.toolbar.grid": "网格",
    "app.toolbar.px": "px",
    "app.toolbar.zoom": "缩放",
    "app.toolbar.zoomReset": "重置缩放",
    "app.toolbar.center": "居中",
    "app.toolbar.snap": "吸附",
    "app.toolbar.snapOn": "开",
    "app.toolbar.snapOff": "关",
    "app.toolbar.undo": "撤销",
    "app.toolbar.redo": "重做",
    "app.toolbar.clear": "清空",
    "app.toolbar.exportPNG": "导出PNG",
    "app.toolbar.export": "导出",
    "app.toolbar.exportSVG": "导出SVG",
    "app.toolbar.exportPDF": "导出PDF",
    "app.toolbar.print": "打印",
    "app.toolbar.wallThickness": "墙厚(m)",
    "app.toolbar.guide": "📖 操作指南",
    "app.toolbar.about": "关于",
    "tool.select": "选择",
    "tool.rect": "矩形",
    "tool.line": "线条",
    "tool.arrow": "箭头",
    "tool.circle": "椭圆",
    "tool.triangle": "三角形",
    "tool.polygon": "多边形",
    "tool.text": "文字",
    "tool.measure": "测距",
    "tool.dimension": "标注",
    "tool.wall": "墙体",
    "tool.door": "门",
    "tool.window": "窗户",
    "cloudSync": "云同步",
    "cloudService": "云配置",
    "sync.success": "同步成功",
    "sync.failed": "同步失败",
    "sync.synced": "已同步",
    "sync.syncing": "同步中...",
    "sync.disabled": "同步已关闭",
    "sync.notConfigured": "未配置",
    "sync.configured": "已配置",
    "sync.configure": "配置",
    "sync.settings": "云同步设置",
    "sync.save": "保存",
    "sync.syncNow": "立即同步",
    "sync.lastSync": "上次",
    "sync.configRequired": "请先配置腾讯云COS的SecretId和SecretKey。",
    "sync.firstSyncHint": "首次同步，本地数据已上传至云端。",
    "sync.merged": "已与云端数据合并。",
    "sync.enableLabel": "启用云同步",
    "sync.autoSyncDesc": "开启自动同步到腾讯云COS",
    "sync.secretKeyPlaceholder": "输入SecretKey",
    "sync.intervalDesc": "自动同步间隔 (秒, 0=仅手动)",
    "sync.bucketLabel": "存储桶：",
    "sync.regionLabel": "地域：",
    "sync.pathLabel": "路径：",
    "sync.backupLabel": "备份：",
    "sync.backupKeep": "保留最近 {n} 个版本",
    "sync.credentialNote": "凭证仅保存在本地浏览器，不会上传。",
    "sync.testConnBtn": "测试连接",
    "sync.refreshFilesBtn": "刷新云端文件",
    "props.title": "属性",
    "props.noSelect": "选中图形后可编辑属性<br>拖拽空白处可框选多个",
    "props.fillColor": "填充颜色",
    "props.strokeColor": "边框颜色",
    "props.lineWidth": "线宽",
    "props.lineStyle": "线条样式",
    "props.showLabel": "显示标注",
    "props.locked": "锁定",
    "props.position": "位置 (米)",
    "props.size": "尺寸 (米)",
    "props.angle": "角度 (度)",
    "props.rotation": "旋转角度 (度)",
    "props.textSize": "文字大小 (px)",
    "props.textFont": "字体",
    "props.textBold": "加粗",
    "props.textItalic": "斜体",
    "props.textBoxSize": "文本框尺寸 (px, 0=自动)",
    "props.editText": "编辑文字内容",
    "props.customColor": "自定义",
    "props.solid": "实线",
    "props.dashed": "虚线",
    "status.tool": "工具",
    "status.coord": "坐标",
    "status.zoom": "缩放",
    "status.count": "图形",
    "project.title": "项目",
    "project.new": "新建项目",
    "project.export": "导出项目",
    "project.import": "导入项目",
    "project.empty": "暂无项目",
    "project.defaultName": "我的设计",
    "project.importedName": "导入的项目",
    "project.invalidFile": "无效的项目文件：缺少 shapes 数据",
    "project.parseError": "解析项目文件失败",
    "project.deleteConfirm": "确定要删除项目",
    "project.deleteWarn": "此操作不可恢复。",
    "canvas.doubleClick": "双击输入文字",
    "canvas.editText": "编辑文字内容",
    "guide.title": "操作指南",
    "guide.close": "知道了",
    "about.title": "关于 房小匠 HomeSmith",
    "about.version": "版本",
    "about.build": "构建",
    "about.description": "房小匠 HomeSmith 是一款专业的户型平面图设计工具，帮助您轻松绘制和编辑房间布局。",
    "about.tech": "技术栈",
    "about.techDetail": "Tauri v2 + Canvas 2D + Vanilla JS",
    "about.copyright": "Copyright",
    "about.license": "Apache-2.0 许可证",
    "trial.daysLeft": "试用剩余",
    "trial.day": "天",
    "trial.expired": "试用已过期，请激活专业版",
    "trial.buyNow": "立即购买",
    "trial.activate": "激活专业版",
    "trial.enterOrderId": "请输入订单号激活专业版：",
    "storage.quotaWarn": "存储空间不足！请导出项目备份后清理旧项目。",
    "storage.warn": "存储空间即将用尽，请导出项目备份。",
    "legal.eula": "最终用户许可协议 (EULA)",
    "legal.privacy": "隐私政策",
    "legal.eulaContent": "房小匠 HomeSmith 最终用户许可协议\n\n1. 授权许可：本软件按\"现状\"提供，不提供任何明示或暗示的保证。\n2. 使用限制：您不得对本软件进行逆向工程、反编译或反汇编。\n3. 知识产权：本软件及其所有知识产权归 HomeSmith 所有。\n4. 责任限制：在任何情况下，HomeSmith 均不对因使用本软件而产生的任何损害承担责任。\n5. 终止：如果您违反本协议的任何条款，您的许可将自动终止。\n\n使用本软件即表示您同意以上条款。",
    "legal.privacyContent": "房小匠 HomeSmith 隐私政策\n\n1. 数据收集：本应用所有项目数据仅存储在您的本地浏览器中，不会上传到任何服务器。\n2. 个人信息：我们不收集、不存储、不分享您的任何个人信息。\n3. 本地存储：您的设计数据以 localStorage 形式保存在您的设备上。\n4. 第三方服务：本应用不使用任何第三方分析或追踪服务。\n5. 数据安全：您的数据完全由您自己掌控，清除浏览器数据将永久删除您的设计项目。\n\n如有疑问，请联系我们。",
    "modal.ok": "确定",
    "modal.cancel": "取消",
    "modal.newProject": "请输入新项目名称",
    "modal.rename": "重命名项目",
    "modal.defaultName": "新房设计",
    "menu.copy": "📋 复制",
    "menu.paste": "📄 粘贴",
    "menu.bringToFront": "🡅 置于顶层",
    "menu.moveUp": "🡄 上移一层",
    "menu.moveDown": "🡆 下移一层",
    "menu.sendToBack": "🡇 置于底层",
    "menu.group": "⊞ 编组",
    "menu.ungroup": "⊟ 取消编组",
    "proj.switchTo": "☑ 切换到此项目",
    "proj.details": "📋 详情",
    "proj.detailsTitle": "项目详情",
    "proj.detailsContent": "名称：{name}\n图形数量：{count}\n创建时间：{created}\n修改时间：{modified}",
    "proj.unknownTime": "未知",
    "proj.rename": "✎ 重命名",
    "proj.exportProject": "📤 导出项目",
    "proj.importProject": "📥 导入项目",
    "proj.delete": "🗑 删除",
    "proj.deleteTitle": "删除项目",
    "proj.deleteConfirm": "确定要删除项目\"{name}\"吗？此操作不可恢复。",
    "proj.cancel": "取消",
    "proj.deleteBtn": "删除",
    "app.shortcutName": "房小匠"
  },
  en: {
    "app.title": "HomeSmith",
    "app.toolbar.scale": "Scale",
    "app.toolbar.gridUnit": "1 grid=",
    "app.toolbar.meter": "m",
    "app.toolbar.grid": "Grid",
    "app.toolbar.px": "px",
    "app.toolbar.zoom": "Zoom",
    "app.toolbar.zoomReset": "Reset Zoom",
    "app.toolbar.center": "Center",
    "app.toolbar.snap": "Snap",
    "app.toolbar.snapOn": "ON",
    "app.toolbar.snapOff": "OFF",
    "app.toolbar.undo": "Undo",
    "app.toolbar.redo": "Redo",
    "app.toolbar.clear": "Clear",
    "app.toolbar.exportPNG": "Export PNG",
    "app.toolbar.export": "Export",
    "app.toolbar.exportSVG": "Export SVG",
    "app.toolbar.exportPDF": "Export PDF",
    "app.toolbar.print": "Print",
    "app.toolbar.wallThickness": "Wall(m)",
    "app.toolbar.guide": "📖 Guide",
    "app.toolbar.about": "About",
    "tool.select": "Select",
    "tool.rect": "Rectangle",
    "tool.line": "Line",
    "tool.arrow": "Arrow",
    "tool.circle": "Ellipse",
    "tool.triangle": "Triangle",
    "tool.polygon": "Polygon",
    "tool.text": "Text",
    "tool.measure": "Measure",
    "tool.dimension": "Dimension",
    "tool.wall": "Wall",
    "tool.door": "Door",
    "tool.window": "Window",
    "cloudSync": "Cloud Sync",
    "cloudService": "Cloud Config",
    "sync.success": "Sync Successful",
    "sync.failed": "Sync Failed",
    "sync.synced": "Synced",
    "sync.syncing": "Syncing...",
    "sync.disabled": "Sync Disabled",
    "sync.notConfigured": "Not Configured",
    "sync.configured": "Configured",
    "sync.configure": "Configure",
    "sync.lastSync": "Last",
    "sync.configRequired": "Please configure Tencent COS SecretId and SecretKey first.",
    "sync.firstSyncHint": "First sync complete. Local data uploaded to cloud.",
    "sync.merged": "Merged with cloud data.",
    "sync.enableLabel": "Enable Cloud Sync",
    "sync.autoSyncDesc": "Enable auto-sync to Tencent COS",
    "sync.secretKeyPlaceholder": "Enter SecretKey",
    "sync.intervalDesc": "Auto-sync interval (seconds, 0=manual only)",
    "sync.bucketLabel": "Bucket:",
    "sync.regionLabel": "Region:",
    "sync.pathLabel": "Path:",
    "sync.backupLabel": "Backups:",
    "sync.backupKeep": "Keep last {n} versions",
    "sync.credentialNote": "Credentials are stored only in your local browser and are never uploaded.",
    "sync.testConnBtn": "Test Connection",
    "sync.refreshFilesBtn": "Refresh Cloud Files",
    "sync.settings": "Cloud Sync Settings",
    "sync.save": "Save",
    "sync.syncNow": "Sync Now",
    "props.title": "Properties",
    "props.noSelect": "Select shapes to edit properties<br>Drag on empty area for multi-select",
    "props.fillColor": "Fill Color",
    "props.strokeColor": "Stroke Color",
    "props.lineWidth": "Line Width",
    "props.lineStyle": "Line Style",
    "props.showLabel": "Show Label",
    "props.locked": "Locked",
    "props.position": "Position (m)",
    "props.size": "Size (m)",
    "props.angle": "Angle (deg)",
    "props.rotation": "Rotation (deg)",
    "props.textSize": "Font Size (px)",
    "props.textFont": "Font",
    "props.textBold": "Bold",
    "props.textItalic": "Italic",
    "props.textBoxSize": "Text Box Size (px, 0=auto)",
    "props.editText": "Edit Text Content",
    "props.customColor": "Custom",
    "props.solid": "Solid",
    "props.dashed": "Dashed",
    "status.tool": "Tool",
    "status.coord": "Coord",
    "status.zoom": "Zoom",
    "status.count": "Shapes",
    "project.title": "Projects",
    "project.new": "New Project",
    "project.export": "Export Project",
    "project.import": "Import Project",
    "project.empty": "No projects",
    "project.defaultName": "New Design",
    "project.importedName": "Imported Project",
    "project.invalidFile": "Invalid project file: missing shapes data",
    "project.parseError": "Failed to parse project file",
    "project.deleteConfirm": "Delete project",
    "project.deleteWarn": "This action cannot be undone.",
    "canvas.doubleClick": "Double-click to type",
    "canvas.editText": "Edit Text Content",
    "guide.title": "User Guide",
    "guide.close": "Got it",
    "about.title": "About HomeSmith",
    "about.version": "Version",
    "about.build": "Build",
    "about.description": "HomeSmith is a professional floor plan design tool that helps you easily draw and edit room layouts.",
    "about.tech": "Tech Stack",
    "about.techDetail": "Tauri v2 + Canvas 2D + Vanilla JS",
    "about.copyright": "Copyright",
    "about.license": "Apache-2.0 License",
    "trial.daysLeft": "Trial",
    "trial.day": "days left",
    "trial.expired": "Trial expired, please activate Pro",
    "trial.buyNow": "Buy Now",
    "trial.activate": "Activate Pro",
    "trial.enterOrderId": "Enter order ID to activate Pro:",
    "storage.quotaWarn": "Storage full! Please export projects and clean up old data.",
    "storage.warn": "Storage almost full, please export projects as backup.",
    "legal.eula": "End User License Agreement (EULA)",
    "legal.privacy": "Privacy Policy",
    "legal.eulaContent": "HomeSmith End User License Agreement\n\n1. License Grant: This software is provided \"AS IS\" without warranty of any kind.\n2. Restrictions: You may not reverse engineer, decompile, or disassemble the software.\n3. Intellectual Property: All intellectual property rights belong to HomeSmith.\n4. Limitation of Liability: HomeSmith shall not be liable for any damages arising from use of this software.\n5. Termination: Your license terminates automatically if you violate any terms.\n\nBy using this software, you agree to these terms.",
    "legal.privacyContent": "HomeSmith Privacy Policy\n\n1. Data Collection: All project data is stored locally in your browser only.\n2. Personal Information: We do not collect, store, or share any personal information.\n3. Local Storage: Your design data is saved as localStorage on your device.\n4. Third-Party Services: This app uses no third-party analytics or tracking.\n5. Data Security: You have full control over your data. Clearing browser data permanently deletes your projects.\n\nContact us with any questions.",
    "modal.ok": "OK",
    "modal.cancel": "Cancel",
    "modal.newProject": "Enter new project name",
    "modal.rename": "Rename project",
    "modal.defaultName": "New Design",
    "menu.copy": "📋 Copy",
    "menu.paste": "📄 Paste",
    "menu.bringToFront": "🡅 Bring to Front",
    "menu.moveUp": "🡄 Move Up",
    "menu.moveDown": "🡆 Move Down",
    "menu.sendToBack": "🡇 Send to Back",
    "menu.group": "⊞ Group",
    "menu.ungroup": "⊟ Ungroup",
    "proj.switchTo": "☑ Switch to Project",
    "proj.details": "📋 Details",
    "proj.detailsTitle": "Project Details",
    "proj.detailsContent": "Name: {name}\nShape Count: {count}\nCreated: {created}\nModified: {modified}",
    "proj.unknownTime": "Unknown",
    "proj.rename": "✎ Rename",
    "proj.exportProject": "📤 Export Project",
    "proj.importProject": "📥 Import Project",
    "proj.delete": "🗑 Delete",
    "proj.deleteTitle": "Delete Project",
    "proj.deleteConfirm": "Delete project \"{name}\"? This action cannot be undone.",
    "proj.cancel": "Cancel",
    "proj.deleteBtn": "Delete",
    "app.shortcutName": "HomeSmith"
  }
};

function initI18n(lang) {
  if (lang) currentLang = lang;
  // Use inline data first (instant), then try to refresh from JSON
  var data = I18N_DATA[currentLang];
  if (data) {
    translations = data;
    applyTranslations();
  }
  // Also try to load from server for latest updates (non-blocking)
  try {
    fetch('/i18n/' + currentLang + '.json', { cache: 'reload' })
      .then(function(resp) { return resp.json(); })
      .then(function(data) {
        // Merge server data over inline (server takes priority)
        for (var k in data) { translations[k] = data[k]; }
        applyTranslations();
      })
      .catch(function() { /* ignore, inline data already loaded */ });
  } catch(e) { /* ignore */ }
  localStorage.setItem(I18N_KEY, currentLang);
}

function t(key) {
  return translations[key] || key;
}

function setLang(lang) {
  currentLang = lang;
  initI18n(lang);
  // Return resolved promise for backward compat
  return Promise.resolve();
}

function getLang() {
  return currentLang;
}

async function checkInstallerLang() {
  try {
    if (window.__TAURI__ && window.__TAURI__.invoke) {
      var lang = await window.__TAURI__.invoke('getInstallerLang');
      if (lang && (lang === 'zh' || lang === 'en') && !localStorage.getItem(I18N_KEY)) {
        currentLang = lang;
      }
    }
  } catch(e) { /* ignore, use currentLang from detectSystemLang */ }
}

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach(function(el) {
    var key = el.getAttribute('data-i18n');
    if (!key) return;
    if (el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
    el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-title]').forEach(function(el) {
    var key = el.getAttribute('data-i18n-title');
    if (!key) return;
    el.title = t(key);
  });
  document.querySelectorAll('.tool-btn span').forEach(function(span) {
    var btn = span.parentElement;
    if (btn && btn.dataset.tool) {
      var toolKey = 'tool.' + btn.dataset.tool;
      if (translations[toolKey]) span.textContent = translations[toolKey];
    }
  });
}
