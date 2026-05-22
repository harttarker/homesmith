// export.js - Export functions (PNG, SVG, PDF, Print)

// ====== PNG Export ======
function exportPNG() {
  const prev = new Set(selectedIds);
  selectedIds.clear();
  render();
  if (!isPro()) {
    var tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    var tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(canvas, 0, 0);
    addWatermark(tempCtx, tempCanvas.width, tempCanvas.height);
    var link = document.createElement('a');
    link.download = '平面图.png';
    link.href = tempCanvas.toDataURL('image/png');
    link.click();
  } else {
    const a = document.createElement('a');
    a.download = '平面图.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  }
  selectedIds = prev;
  render();
}

// 导出下拉菜单
document.getElementById('btnExport').addEventListener('click', function(e) {
  e.stopPropagation();
  document.getElementById('exportMenu').classList.toggle('show');
});
document.getElementById('menuExportPNG').addEventListener('click', function() {
  document.getElementById('exportMenu').classList.remove('show');
  exportPNG();
});
document.getElementById('menuExportSVG').addEventListener('click', function() {
  document.getElementById('exportMenu').classList.remove('show');
  exportSVG();
});
document.getElementById('menuExportPDF').addEventListener('click', function() {
  document.getElementById('exportMenu').classList.remove('show');
  exportPDF();
});
document.addEventListener('click', function() {
  document.getElementById('exportMenu').classList.remove('show');
});
// 打印布局
document.getElementById('btnPrint').addEventListener('click', printLayout);

// ====== SVG Export ======
function exportSVG() {
  if (!shapes.length) return;
  var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  shapes.forEach(function(s) {
    var corners = getShapeCorners(s);
    corners.forEach(function(c) {
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x > maxX) maxX = c.x;
      if (c.y > maxY) maxY = c.y;
    });
  });
  var pad = 20;
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  var svgW = maxX - minX, svgH = maxY - minY;

  var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + svgW + '" height="' + svgH + '" viewBox="' + minX + ' ' + minY + ' ' + svgW + ' ' + svgH + '">\n';
  svg += '  <rect x="' + minX + '" y="' + minY + '" width="' + svgW + '" height="' + svgH + '" fill="#ffffff"/>\n';

  shapes.forEach(function(s) {
    var hasRotation = (s.type === 'rect' || s.type === 'triangle' || s.type === 'circle' || s.type === 'text' || s.type === 'polygon') && s.rotation;
    var cx = shapeCenter(s).x, cy = shapeCenter(s).y;
    var attrs = '';
    if (hasRotation) attrs += ' transform="rotate(' + s.rotation + ' ' + cx + ' ' + cy + ')"';
    var noStroke = !s.strokeColor || s.strokeColor === 'none';
    var hasFill = s.fillColor && s.fillColor !== 'transparent';

    if (s.type === 'rect') {
      svg += '<rect x="' + s.x + '" y="' + s.y + '" width="' + s.width + '" height="' + s.height + '"';
      if (hasFill) svg += ' fill="' + escapeXml(s.fillColor) + '"';
      else svg += ' fill="none"';
      if (!noStroke) svg += ' stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + s.lineWidth + '"';
      if (s.lineStyle === 'dashed' && !noStroke) svg += ' stroke-dasharray="8,4"';
      svg += attrs + '/>\n';
    } else if (s.type === 'line') {
      if (!noStroke) {
        svg += '<line x1="' + s.x + '" y1="' + s.y + '" x2="' + s.x2 + '" y2="' + s.y2 + '"';
        svg += ' stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + s.lineWidth + '"';
        if (s.lineStyle === 'dashed') svg += ' stroke-dasharray="8,4"';
        svg += '/>\n';
      }
    } else if (s.type === 'arrow') {
      if (!noStroke) {
        svg += '<line x1="' + s.x + '" y1="' + s.y + '" x2="' + s.x2 + '" y2="' + s.y2 + '"';
        svg += ' stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + s.lineWidth + '"';
        if (s.lineStyle === 'dashed') svg += ' stroke-dasharray="8,4"';
        svg += '/>\n';
        var angle = Math.atan2(s.y2 - s.y, s.x2 - s.x);
        var hl = 12;
        var ax1 = s.x2 - hl * Math.cos(angle - Math.PI / 7), ay1 = s.y2 - hl * Math.sin(angle - Math.PI / 7);
        var ax2 = s.x2 - hl * Math.cos(angle + Math.PI / 7), ay2 = s.y2 - hl * Math.sin(angle + Math.PI / 7);
        svg += '<polygon points="' + s.x2 + ',' + s.y2 + ' ' + ax1 + ',' + ay1 + ' ' + ax2 + ',' + ay2 + '"';
        svg += ' fill="' + escapeXml(s.strokeColor) + '"/>\n';
      }
    } else if (s.type === 'triangle') {
      var tx = s.x + s.width / 2, ty = s.y;
      var bx = s.x, by2 = s.y + s.height;
      var rx = s.x + s.width, ry = s.y + s.height;
      svg += '<polygon points="' + tx + ',' + ty + ' ' + rx + ',' + ry + ' ' + bx + ',' + by2 + '"';
      if (hasFill) svg += ' fill="' + escapeXml(s.fillColor) + '"';
      else svg += ' fill="none"';
      if (!noStroke) svg += ' stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + s.lineWidth + '"';
      if (s.lineStyle === 'dashed' && !noStroke) svg += ' stroke-dasharray="8,4"';
      svg += attrs + '/>\n';
    } else if (s.type === 'circle') {
      svg += '<ellipse cx="' + s.x + '" cy="' + s.y + '" rx="' + (s.rx || 1) + '" ry="' + (s.ry || 1) + '"';
      if (hasFill) svg += ' fill="' + escapeXml(s.fillColor) + '"';
      else svg += ' fill="none"';
      if (!noStroke) svg += ' stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + s.lineWidth + '"';
      if (s.lineStyle === 'dashed' && !noStroke) svg += ' stroke-dasharray="8,4"';
      svg += attrs + '/>\n';
    } else if (s.type === 'dimension') {
      svg += '<line x1="' + s.x + '" y1="' + s.y + '" x2="' + s.x2 + '" y2="' + s.y2 + '"';
      svg += ' stroke="' + escapeXml(s.strokeColor || '#e74c3c') + '" stroke-width="' + (s.lineWidth || 1) + '"';
      if (s.lineStyle === 'dashed') svg += ' stroke-dasharray="8,4"';
      svg += '/>\n';
      var ddAngle = Math.atan2(s.y2 - s.y, s.x2 - s.x);
      var ddArr = 8;
      // Arrowheads
      svg += '<polygon points="' + s.x + ',' + s.y + ' ' + (s.x - ddArr*Math.cos(ddAngle-Math.PI/6)) + ',' + (s.y - ddArr*Math.sin(ddAngle-Math.PI/6)) + ' ' + (s.x - ddArr*Math.cos(ddAngle+Math.PI/6)) + ',' + (s.y - ddArr*Math.sin(ddAngle+Math.PI/6)) + '" fill="' + escapeXml(s.strokeColor || '#e74c3c') + '"/>\n';
      svg += '<polygon points="' + s.x2 + ',' + s.y2 + ' ' + (s.x2 + ddArr*Math.cos(ddAngle-Math.PI/6)) + ',' + (s.y2 + ddArr*Math.sin(ddAngle-Math.PI/6)) + ' ' + (s.x2 + ddArr*Math.cos(ddAngle+Math.PI/6)) + ',' + (s.y2 + ddArr*Math.sin(ddAngle+Math.PI/6)) + '" fill="' + escapeXml(s.strokeColor || '#e74c3c') + '"/>\n';
      var ddLen = Math.sqrt((s.x2-s.x)**2 + (s.y2-s.y)**2);
      var ddMx = (s.x + s.x2) / 2, ddMy = (s.y + s.y2) / 2;
      var ddText = px2m(ddLen).toFixed(2) + 'm';
      svg += '<text x="' + ddMx + '" y="' + ddMy + '" text-anchor="middle" dominant-baseline="bottom" font-family="Microsoft YaHei,sans-serif" font-size="11" fill="#c0392b" font-weight="bold">' + ddText + '</text>\n';
    } else if (s.type === 'door') {
      svg += '<line x1="' + s.x + '" y1="' + s.y + '" x2="' + s.x2 + '" y2="' + s.y2 + '"';
      svg += ' stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + s.lineWidth + '"';
      if (s.lineStyle === 'dashed') svg += ' stroke-dasharray="8,4"';
      svg += '/>\n';
      var ddx4 = s.x2 - s.x, ddy4 = s.y2 - s.y;
      var dlen4 = Math.sqrt(ddx4*ddx4 + ddy4*ddy4);
      var da = Math.atan2(ddy4, ddx4);
      var ar = dlen4 * 0.8;
      var ax3 = s.x + ar * Math.cos(da + Math.PI/2), ay3 = s.y + ar * Math.sin(da + Math.PI/2);
      svg += '<path d="M' + s.x2 + ',' + s.y2 + ' A' + ar + ',' + ar + ' 0 0 1 ' + ax3 + ',' + ay3 + '"';
      svg += ' fill="none" stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + (s.lineWidth*0.6) + '" stroke-dasharray="3,2"/>\n';
    } else if (s.type === 'window') {
      var wnoStroke = !s.strokeColor || s.strokeColor === 'none';
      var whasFill = s.fillColor && s.fillColor !== 'transparent';
      svg += '<rect x="' + s.x + '" y="' + s.y + '" width="' + s.width + '" height="' + s.height + '"';
      if (whasFill) svg += ' fill="' + escapeXml(s.fillColor) + '"';
      else svg += ' fill="none"';
      if (!wnoStroke) svg += ' stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + s.lineWidth + '"';
      if (s.lineStyle === 'dashed' && !wnoStroke) svg += ' stroke-dasharray="8,4"';
      if (s.rotation) svg += ' transform="rotate(' + s.rotation + ' ' + (s.x + s.width/2) + ' ' + (s.y + s.height/2) + ')"';
      svg += '/>\n';
      svg += '<line x1="' + (s.x + 2) + '" y1="' + (s.y + s.height/2) + '" x2="' + (s.x + s.width - 2) + '" y2="' + (s.y + s.height/2) + '"';
      svg += ' stroke="' + escapeXml(s.strokeColor || '#333') + '" stroke-width="' + (s.lineWidth * 0.5) + '"';
      if (s.rotation) svg += ' transform="rotate(' + s.rotation + ' ' + (s.x + s.width/2) + ' ' + (s.y + s.height/2) + ')"';
      svg += '/>\n';
    } else if (s.type === 'polygon' && s.points) {
      var pts = s.points.map(function(p) { return p.x + ',' + p.y; }).join(' ');
      svg += '<polygon points="' + pts + '"';
      if (hasFill) svg += ' fill="' + escapeXml(s.fillColor) + '"';
      else svg += ' fill="none"';
      if (!noStroke) svg += ' stroke="' + escapeXml(s.strokeColor) + '" stroke-width="' + s.lineWidth + '"';
      if (s.lineStyle === 'dashed' && !noStroke) svg += ' stroke-dasharray="8,4"';
      svg += attrs + '/>\n';
    } else if (s.type === 'text') {
      var fs = s.textSize;
      var tw2 = s.text || '';
      svg += '<text x="' + s.x + '" y="' + s.y + '" font-family="' + (s.fontFamily || 'Microsoft YaHei') + ',sans-serif"';
      svg += ' font-size="' + fs + '" font-weight="' + (s.bold ? 'bold' : 'normal') + '"';
      svg += ' font-style="' + (s.italic ? 'italic' : 'normal') + '"';
      svg += ' fill="' + escapeXml(s.strokeColor || '#333') + '"';
      if (hasRotation) svg += ' transform="rotate(' + s.rotation + ' ' + cx + ' ' + cy + ')"';
      var lines2 = tw2.split('\n');
      var lineH = fs * 1.4;
      svg += '>';
      lines2.forEach(function(line, i) {
        svg += '<tspan x="' + s.x + '" y="' + (s.y + (i + 1) * lineH) + '">' + escapeXml(line) + '</tspan>';
      });
      svg += '</text>\n';
    } else if (s.type === 'group') {
      svg += '<g transform="translate(' + s.x + ',' + s.y + ')">\n';
      (s.children || []).forEach(function(c) {
        var hasFill2 = c.fillColor && c.fillColor !== 'transparent';
        var noStroke2 = !c.strokeColor || c.strokeColor === 'none';
        if (c.type === 'rect') {
          svg += '<rect x="' + (c.x - s.x) + '" y="' + (c.y - s.y) + '" width="' + (c.width || 0) + '" height="' + (c.height || 0) + '"';
          svg += hasFill2 ? ' fill="' + escapeXml(c.fillColor) + '"' : ' fill="none"';
          if (!noStroke2) svg += ' stroke="' + escapeXml(c.strokeColor) + '" stroke-width="' + (c.lineWidth || 1) + '"';
          svg += '/>\n';
        } else if (c.type === 'circle') {
          svg += '<ellipse cx="' + (c.x - s.x) + '" cy="' + (c.y - s.y) + '" rx="' + (c.rx || 0) + '" ry="' + (c.ry || 0) + '"';
          svg += hasFill2 ? ' fill="' + escapeXml(c.fillColor) + '"' : ' fill="none"';
          if (!noStroke2) svg += ' stroke="' + escapeXml(c.strokeColor) + '" stroke-width="' + (c.lineWidth || 1) + '"';
          svg += '/>\n';
        } else if (c.type === 'line') {
          if (!noStroke2) svg += '<line x1="' + (c.x - s.x) + '" y1="' + (c.y - s.y) + '" x2="' + (c.x2 - s.x) + '" y2="' + (c.y2 - s.y) + '" stroke="' + escapeXml(c.strokeColor) + '" stroke-width="' + (c.lineWidth || 1) + '"/>\n';
        } else if (c.type === 'triangle') {
          svg += '<polygon points="' + (c.x + c.width/2 - s.x) + ',' + (c.y - s.y) + ' ' + (c.x + c.width - s.x) + ',' + (c.y + c.height - s.y) + ' ' + (c.x - s.x) + ',' + (c.y + c.height - s.y) + '"';
          svg += hasFill2 ? ' fill="' + escapeXml(c.fillColor) + '"' : ' fill="none"';
          if (!noStroke2) svg += ' stroke="' + escapeXml(c.strokeColor) + '" stroke-width="' + (c.lineWidth || 1) + '"';
          svg += '/>\n';
        } else if (c.type === 'polygon' && c.points) {
          var pts2 = c.points.map(function(p) { return (p.x - s.x) + ',' + (p.y - s.y); }).join(' ');
          svg += '<polygon points="' + pts2 + '"';
          svg += hasFill2 ? ' fill="' + escapeXml(c.fillColor) + '"' : ' fill="none"';
          if (!noStroke2) svg += ' stroke="' + escapeXml(c.strokeColor) + '" stroke-width="' + (c.lineWidth || 1) + '"';
          svg += '/>\n';
        }
      });
      svg += '</g>\n';
    }

    // Labels
    if (s.showLabel && s.type !== 'text' && s.type !== 'group') {
      var labelText = getLabelText(s);
      if (labelText) {
        var lx, ly;
        if (s.type === 'polygon' && s.points) {
          var pb3 = getPolygonBounds(s.points);
          lx = pb3.x + pb3.width / 2; ly = pb3.y + pb3.height / 2;
        } else if (s.type === 'circle') {
          lx = s.x; ly = s.y;
        } else if (s.type === 'line' || s.type === 'arrow') {
          lx = (s.x + s.x2) / 2; ly = (s.y + s.y2) / 2 - 8;
        } else {
          lx = s.x + (s.width || 0) / 2; ly = s.y + (s.height || 0) / 2;
        }
        svg += '<text x="' + lx + '" y="' + ly + '" text-anchor="middle" dominant-baseline="middle"';
        svg += ' font-family="Microsoft YaHei,sans-serif" font-size="11" fill="#c0392b"';
        svg += ' font-weight="bold">' + escapeXml(labelText) + '</text>\n';
      }
    }
  });

  svg += '</svg>';

  // 非Pro水印
  if (!isPro()) {
    var wmText = '房小匠 HomeSmith - 试用版';
    var wmSize = Math.max(14, Math.floor(svgW / 30));
    var wmSpacing = wmSize * 8;
    var wmStr = '';
    for (var wy2 = -wmSpacing; wy2 < svgH + wmSpacing; wy2 += wmSpacing) {
      for (var wx2 = -wmSpacing; wx2 < svgW + wmSpacing; wx2 += wmSpacing) {
        wmStr += '  <text x="' + (minX + wx2) + '" y="' + (minY + wy2) + '" transform="rotate(-25 ' + (minX + wx2) + ' ' + (minY + wy2) + ')"';
        wmStr += ' font-family="Microsoft YaHei,sans-serif" font-size="' + wmSize + '" fill="rgba(150,150,150,0.3)" text-anchor="middle" dominant-baseline="middle">';
        wmStr += escapeXml(wmText) + '</text>\n';
      }
    }
    svg = svg.replace('</svg>', wmStr + '</svg>');
  }

  var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.download = '平面图.svg';
  a.href = url;
  a.click();
  URL.revokeObjectURL(url);
}

function getShapeCorners(s) {
  if (s.type === 'rect' || s.type === 'triangle') {
    return [{x:s.x,y:s.y},{x:s.x+s.width,y:s.y},{x:s.x+s.width,y:s.y+s.height},{x:s.x,y:s.y+s.height}];
  } else if (s.type === 'circle') {
    return [{x:s.x-(s.rx||0),y:s.y-(s.ry||0)},{x:s.x+(s.rx||0),y:s.y-(s.ry||0)},{x:s.x+(s.rx||0),y:s.y+(s.ry||0)},{x:s.x-(s.rx||0),y:s.y+(s.ry||0)}];
  } else if (s.type === 'line' || s.type === 'arrow') {
    return [{x:s.x,y:s.y},{x:s.x2,y:s.y2}];
  } else if (s.type === 'text') {
    var tb = getTextBounds(s);
    return [{x:s.x,y:s.y},{x:s.x+tb.tw,y:s.y},{x:s.x+tb.tw,y:s.y+tb.th},{x:s.x,y:s.y+tb.th}];
  } else if (s.type === 'dimension') {
    return [{x:Math.min(s.x,s.x2),y:Math.min(s.y,s.y2)},{x:Math.max(s.x,s.x2),y:Math.min(s.y,s.y2)},{x:Math.max(s.x,s.x2),y:Math.max(s.y,s.y2)},{x:Math.min(s.x,s.x2),y:Math.max(s.y,s.y2)}];
  } else if (s.type === 'door') {
    return [{x:Math.min(s.x,s.x2),y:Math.min(s.y,s.y2)},{x:Math.max(s.x,s.x2),y:Math.min(s.y,s.y2)},{x:Math.max(s.x,s.x2),y:Math.max(s.y,s.y2)},{x:Math.min(s.x,s.x2),y:Math.max(s.y,s.y2)}];
  } else if (s.type === 'window') {
    var wc = [{x:s.x,y:s.y},{x:s.x+s.width,y:s.y},{x:s.x+s.width,y:s.y+s.height},{x:s.x,y:s.y+s.height}];
    if (s.rotation) return wc.map(function(c) { return localToWorld(c.x, c.y, s); });
    return wc;
  } else if (s.type === 'polygon' && s.points) {
    var pb = getPolygonBounds(s.points);
    return [{x:pb.x,y:pb.y},{x:pb.x+pb.width,y:pb.y},{x:pb.x+pb.width,y:pb.y+pb.height},{x:pb.x,y:pb.y+pb.height}];
  }
  return [{x:s.x,y:s.y}];
}

function getLabelText(s) {
  if (s.type === 'rect') {
    var wm3 = px2m(s.width).toFixed(2), hm3 = px2m(s.height).toFixed(2);
    return wm3 + '×' + hm3 + 'm  ' + (px2m(s.width) * px2m(s.height)).toFixed(2) + 'm²';
  } else if (s.type === 'line' || s.type === 'arrow') {
    var dx3 = s.x2 - s.x, dy3 = s.y2 - s.y;
    return px2m(Math.sqrt(dx3*dx3 + dy3*dy3)).toFixed(2) + 'm  ' + lineAngleDeg(s).toFixed(1) + '°';
  } else if (s.type === 'triangle') {
    var wm4 = px2m(s.width).toFixed(2), hm4 = px2m(s.height).toFixed(2);
    return wm4 + '×' + hm4 + 'm  ' + (px2m(s.width) * px2m(s.height) / 2).toFixed(2) + 'm²';
  } else if (s.type === 'circle') {
    return px2m(s.rx||0).toFixed(2) + '×' + px2m(s.ry||0).toFixed(2) + 'm  ' + (Math.PI * px2m(s.rx||0) * px2m(s.ry||0)).toFixed(2) + 'm²';
  } else if (s.type === 'dimension') {
    var dpx6 = s.x2 - s.x, dpy6 = s.y2 - s.y;
    return px2m(Math.sqrt(dpx6*dpx6 + dpy6*dpy6)).toFixed(2) + 'm';
  } else if (s.type === 'door') {
    var dpx3 = s.x2 - s.x, dpy3 = s.y2 - s.y;
    return px2m(Math.sqrt(dpx3*dpx3 + dpy3*dpy3)).toFixed(2) + 'm';
  } else if (s.type === 'window') {
    return px2m(s.width).toFixed(2) + 'm';
  } else if (s.type === 'polygon' && s.points) {
    var pb4 = getPolygonBounds(s.points);
    var area2 = (polygonArea(s.points) / pixelsPerMeter / pixelsPerMeter).toFixed(2);
    return px2m(pb4.width).toFixed(2) + '×' + px2m(pb4.height).toFixed(2) + 'm  ' + area2 + 'm²';
  }
  return '';
}

function escapeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// ============== PDF 导出 ==============
function exportPDF() {
  if (!shapes.length) return;
  var prev = new Set(selectedIds);
  selectedIds.clear();
  render();

  // 用高分辨率临时 canvas 渲染
  var scale = 2;
  var tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = canvas.width * scale;
  tmpCanvas.height = canvas.height * scale;
  var tmpCtx = tmpCanvas.getContext('2d');
  tmpCtx.scale(scale, scale);
  tmpCtx.drawImage(canvas, 0, 0);

  if (!isPro()) {
    addWatermark(tmpCtx, tmpCanvas.width, tmpCanvas.height);
  }

  var imgData = tmpCanvas.toDataURL('image/jpeg', 0.92);
  selectedIds = prev;
  render();

  // 生成简单 PDF
  var imgW = tmpCanvas.width, imgH = tmpCanvas.height;
  var pdfW = imgW, pdfH = imgH;
  // A4 比例限制
  var maxDim = 14400; // PDF 最大尺寸限制
  if (pdfW > maxDim || pdfH > maxDim) {
    var ratio = Math.min(maxDim / pdfW, maxDim / pdfH);
    pdfW = Math.floor(pdfW * ratio);
    pdfH = Math.floor(pdfH * ratio);
  }

  var pdf = '%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n';
  pdf += '2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n';
  pdf += '3 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + pdfW + ' ' + pdfH;
  pdf += ']/Contents 4 0 R/Resources<</XObject<</Img0 5 0 R>>>>>>\nendobj\n';
  pdf += '4 0 obj\n<</Length 44>>\nstream\nq\n' + pdfW + ' 0 0 ' + pdfH + ' 0 0 cm\n/Img0 Do\nQ\nendstream\nendobj\n';
  pdf += '5 0 obj\n<</Type/XObject/Subtype/Image/Width ' + imgW + '/Height ' + imgH;
  pdf += '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + imgData.length;
  pdf += '>>\nstream\n';
  // 提取 base64 数据
  var raw = imgData.split(',')[1];
  // 将 base64 解码为二进制
  var binary = atob(raw);
  var bytes = new Uint8Array(binary.length);
  for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  pdf += '\nendstream\nendobj\n';
  pdf += 'xref\n0 6\n0000000000 65535 f \n';
  var offsets = [];
  var pos = 0;
  var lines = pdf.split('\n');
  for (var li = 0; li < lines.length; li++) {
    if (li < lines.length - 1) offsets.push(pos);
    pos += lines[li].length + 1;
  }
  // 这里简化处理 —— 把 PDF header + body + binary 组合
  // PDF 需要 xref 表，简单文件还是用 Blob 直接拼接

  // 简化版 PDF：用 Blob 拼接文本和二进制
  var beforeStream = '%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n3 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + pdfW + ' ' + pdfH + ']/Contents 4 0 R/Resources<</XObject<</Img0 5 0 R>>>>>>\nendobj\n4 0 obj\n<</Length 44>>\nstream\nq\n' + pdfW + ' 0 0 ' + pdfH + ' 0 0 cm\n/Img0 Do\nQ\nendstream\nendobj\n5 0 obj\n<</Type/XObject/Subtype/Image/Width ' + imgW + '/Height ' + imgH + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + bytes.length + '>>\nstream\n';
  var afterStream = '\nendstream\nendobj\nxref\n0 6\n0000000000 65535 f \n';
  var xrefOffset = beforeStream.length + bytes.length;
  afterStream += '0000000009 00000 n \n';
  afterStream += '0000000060 00000 n \n';
  afterStream += '0000000111 00000 n \n';
  afterStream += '0000000242 00000 n \n';
  afterStream += String(xrefOffset).padStart(10, '0') + ' 00000 n \n';
  afterStream += 'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n' + xrefOffset + '\n%%EOF';

  var pdfBlob = new Blob([beforeStream, bytes, afterStream], { type: 'application/pdf' });
  var url = URL.createObjectURL(pdfBlob);
  var aEl = document.createElement('a');
  aEl.download = '平面图.pdf';
  aEl.href = url;
  aEl.click();
  URL.revokeObjectURL(url);
}

// ============== 打印布局 ==============
function printLayout() {
  if (!shapes.length) return;
  var prev = new Set(selectedIds);
  selectedIds.clear();
  render();

  var imgData = canvas.toDataURL('image/png');
  selectedIds = prev;
  render();

  var printWin = window.open('', '_blank', 'width=800,height=600');
  printWin.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>房小匠 HomeSmith - 打印</title>');
  printWin.document.write('<style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#fff;}');
  printWin.document.write('@media print{body{margin:0;}img{max-width:100%;height:auto;page-break-after:avoid;}}');
  printWin.document.write('@page{margin:10mm;size:A4 landscape;}</style></head><body>');
  printWin.document.write('<img src="' + imgData + '" style="max-width:100%;box-shadow:0 2px 8px rgba(0,0,0,0.15)" />');
  printWin.document.write('</body></html>');
  printWin.document.close();
  setTimeout(function() { printWin.print(); }, 500);
}