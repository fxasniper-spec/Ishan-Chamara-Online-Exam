/* =====================================================================
   CLASSPRO - RANKING PDF & PNG EXPORTER (Dasun Kumara Brand Template)
   Matches the Business Studies Hero Design (Yellow #FFC800, Green #12875A,
   Navy #0B1F4B, Cream #FFF8D6 diamond pattern, B & S watermarks, teacher cutout).
   Supports Sinhala + English Unicode via Google Fonts + html2canvas + jsPDF.
   ===================================================================== */
(function () {
  'use strict';

  /* -------------------------------------------------------------------
     REUSABLE DESIGN CONFIGURATION (Edit colors, photo, texts easily here)
     ------------------------------------------------------------------- */
  window.RANKING_TEMPLATE_CONFIG = {
    brandTitle: 'Business Studies',
    teacherName: 'DASUN KUMARA',
    qualification: 'B.Sc (Business Management) Sp',
    teacherPhotoUrl: '../assets/aistudio/IMG_3095_e5ea9e2f.jpeg',
    fallbackPhotoUrl: '../assets/teacher.webp',
    removePhotoWhiteBg: true,
    websiteUrl: 'dasunkumara.lk',
    whatsappContact: '+94 70 000 0000',
    colors: {
      cream: '#FFF8D6',
      creamAlt: '#FFFDF2',
      yellow: '#FFC800',
      yellowLight: '#FFF1B8',
      green: '#12875A',
      navy: '#0B1F4B',
      white: '#FFFFFF',
      border: '#EDE3B4',
      muted: '#4B5563'
    },
    rowsFirstPage: 15, // + Top 3 podium = 18 students on Page 1
    rowsPerPage: 20,   // 20 students per continuation page (15-20 per page)
    captureScale: 2.2
  };

  var _processedPhotoCache = {};

  function cfg() {
    return window.RANKING_TEMPLATE_CONFIG;
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg, type) {
    if (typeof window.showToast === 'function') window.showToast(msg, type || 'info');
  }

  function fmtMarks(score, total) {
    var s = Number(score);
    var t = Number(total);
    var sStr = Number.isInteger(s) ? String(s) : s.toFixed(1);
    if (!t || isNaN(t)) return sStr;
    var tStr = Number.isInteger(t) ? String(t) : t.toFixed(1);
    return sStr + ' / ' + tStr;
  }

  function fmtPct(pct) {
    var p = Number(pct);
    if (isNaN(p)) return '—';
    return (Number.isInteger(p) ? String(p) : p.toFixed(1)) + '%';
  }

  function fmtDateLabel(dateStr) {
    if (dateStr && String(dateStr).trim()) return String(dateStr).trim();
    return new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' });
  }

  function diamondPatternSvg(strokeColor) {
    var svg =
      "<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'>" +
      "<path d='M18 0 L36 18 L18 36 L0 18 Z' fill='none' stroke='" + strokeColor + "' stroke-width='0.9' stroke-opacity='0.22'/>" +
      '</svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  /* Convert white studio backdrop on IMG_3095.jpeg into clean transparency */
  function loadCutoutPhoto(url, removeWhite) {
    var key = url + '|' + (removeWhite ? '1' : '0');
    if (_processedPhotoCache[key]) return Promise.resolve(_processedPhotoCache[key]);

    return new Promise(function (resolve) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        if (!removeWhite) {
          _processedPhotoCache[key] = url;
          resolve(url);
          return;
        }
        try {
          var maxW = 720;
          var scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
          var w = Math.max(1, Math.round(img.naturalWidth * scale));
          var h = Math.max(1, Math.round(img.naturalHeight * scale));
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          var im = ctx.getImageData(0, 0, w, h);
          var d = im.data;
          for (var i = 0; i < d.length; i += 4) {
            var r = d[i], g = d[i + 1], b = d[i + 2];
            var minC = Math.min(r, g, b);
            var maxC = Math.max(r, g, b);
            // White / near-white neutral studio background
            if (minC > 240 && (maxC - minC) < 16) {
              d[i + 3] = 0;
            } else if (minC > 220 && (maxC - minC) < 18) {
              var alpha = Math.round(255 * (1 - (minC - 220) / 22));
              d[i + 3] = Math.max(0, Math.min(255, alpha));
            }
          }
          ctx.putImageData(im, 0, 0);
          var out = canvas.toDataURL('image/png');
          _processedPhotoCache[key] = out;
          resolve(out);
        } catch (_) {
          _processedPhotoCache[key] = url;
          resolve(url);
        }
      };
      img.onerror = function () {
        resolve('');
      };
      img.src = url;
    });
  }

  async function resolveTeacherPhoto() {
    var c = cfg();
    var primary = await loadCutoutPhoto(c.teacherPhotoUrl, c.removePhotoWhiteBg);
    if (primary) return primary;
    if (c.fallbackPhotoUrl) {
      return await loadCutoutPhoto(c.fallbackPhotoUrl, false);
    }
    return '';
  }

  function buildPodiumCardsHtml(top3, opts) {
    var c = cfg();
    var showInst = opts.showInstitute !== false;
    var showMarks = opts.showMarks !== false;

    // Order visually as 2nd, 1st, 3rd when 3 exist for classic podium feel
    var ordered = [];
    if (top3[1]) ordered.push({ row: top3[1], slot: 2 });
    if (top3[0]) ordered.push({ row: top3[0], slot: 1 });
    if (top3[2]) ordered.push({ row: top3[2], slot: 3 });

    if (!ordered.length) return '';

    var palettes = {
      1: {
        border: '#FFC800',
        bg: '#FFFFFF',
        badgeBg: '#FFC800',
        badgeText: '#0B1F4B',
        label: '1ST PLACE',
        elevate: 'transform:translateY(-6px);box-shadow:0 12px 26px rgba(11,31,75,0.12);'
      },
      2: {
        border: '#CBD5E1',
        bg: '#FFFFFF',
        badgeBg: '#E2E8F0',
        badgeText: '#0B1F4B',
        label: '2ND PLACE',
        elevate: 'box-shadow:0 6px 18px rgba(11,31,75,0.07);'
      },
      3: {
        border: '#FDBA74',
        bg: '#FFFFFF',
        badgeBg: '#FFEDD5',
        badgeText: '#9A3412',
        label: '3RD PLACE',
        elevate: 'box-shadow:0 6px 18px rgba(11,31,75,0.07);'
      }
    };

    return (
      '<div style="display:flex;gap:12px;align-items:flex-end;margin:10px 0 14px 0;position:relative;z-index:2;">' +
      ordered
        .map(function (item) {
          var r = item.row;
          var p = palettes[item.slot] || palettes[3];
          var rankLabel = '#' + r.rank + ' \u2022 ' + p.label;
          return (
            '<div style="flex:1;min-width:0;background:' + p.bg + ';border:2px solid ' + p.border + ';border-radius:16px;padding:11px 12px;' + p.elevate + '">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">' +
                '<span style="display:inline-block;background:' + p.badgeBg + ';color:' + p.badgeText + ';font-family:Montserrat,sans-serif;font-weight:800;font-size:10px;padding:3px 9px;border-radius:999px;letter-spacing:0.04em;">' + rankLabel + '</span>' +
                (showMarks
                  ? '<span style="font-family:Montserrat,sans-serif;font-weight:900;font-size:14px;color:' + c.colors.green + ';">' + esc(fmtPct(r.percentage)) + '</span>'
                  : '') +
              '</div>' +
              '<div style="font-family:\'Plus Jakarta Sans\',\'Noto Sans Sinhala\',sans-serif;font-weight:800;font-size:13px;color:' + c.colors.navy + ';line-height:1.3;word-break:break-word;">' +
                esc(r.name || 'Student') +
              '</div>' +
              (showInst
                ? '<div style="font-family:\'Plus Jakarta Sans\',\'Noto Sans Sinhala\',sans-serif;font-size:10.5px;font-weight:600;color:' + c.colors.muted + ';margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
                    esc(r.institute || r.batch || '\u2014') +
                  '</div>'
                : '') +
              (showMarks
                ? '<div style="margin-top:6px;padding-top:5px;border-top:1px solid #F3F4F6;display:flex;justify-content:space-between;align-items:center;font-size:10.5px;">' +
                    '<span style="color:#6B7280;font-weight:600;">Marks</span>' +
                    '<span style="color:' + c.colors.green + ';font-weight:800;">' + esc(fmtMarks(r.score, r.total_marks)) + '</span>' +
                  '</div>'
                : '') +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function buildTableHtml(rows, opts) {
    var c = cfg();
    var showInst = opts.showInstitute !== false;
    var showMarks = opts.showMarks !== false;

    if (!rows.length) {
      return '';
    }

    var thStyle = 'padding:8px 10px;font-family:Montserrat,sans-serif;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#FFFFFF;text-align:left;';

    var headerRow =
      '<tr style="background:' + c.colors.navy + ';">' +
        '<th style="' + thStyle + 'width:58px;text-align:center;border-top-left-radius:10px;">Rank</th>' +
        '<th style="' + thStyle + '">Student Name</th>' +
        (showInst ? '<th style="' + thStyle + 'width:190px;">Institute / Batch</th>' : '') +
        (showMarks ? '<th style="' + thStyle + 'width:92px;text-align:right;">Marks</th>' : '') +
        (showMarks ? '<th style="' + thStyle + 'width:68px;text-align:right;border-top-right-radius:10px;">%</th>' : '') +
      '</tr>';

    var bodyRows = rows
      .map(function (r, idx) {
        var rowBg = idx % 2 === 0 ? '#FFFFFF' : c.colors.creamAlt;
        var rankNum = Number(r.rank || 0);
        var circleBg = rankNum === 1 ? '#FFC800' : rankNum === 2 ? '#E2E8F0' : rankNum === 3 ? '#FDBA74' : c.colors.yellow;
        return (
          '<tr style="background:' + rowBg + ';border-bottom:1px solid ' + c.colors.border + ';">' +
            '<td style="padding:6.5px 10px;text-align:center;">' +
              '<span style="display:inline-flex;align-items:center;justify-content:center;width:25px;height:25px;border-radius:999px;background:' + circleBg + ';color:' + c.colors.navy + ';font-family:Montserrat,sans-serif;font-weight:900;font-size:11px;">' +
                esc(r.rank) +
              '</span>' +
            '</td>' +
            '<td style="padding:6.5px 10px;font-family:\'Plus Jakarta Sans\',\'Noto Sans Sinhala\',sans-serif;font-weight:700;font-size:12px;color:' + c.colors.navy + ';line-height:1.25;">' +
              esc(r.name || 'Student') +
              (r.student_id ? '<span style="margin-left:6px;font-size:9.5px;font-weight:600;color:#9CA3AF;font-family:\'JetBrains Mono\',monospace;">' + esc(r.student_id) + '</span>' : '') +
            '</td>' +
            (showInst
              ? '<td style="padding:6.5px 10px;font-family:\'Plus Jakarta Sans\',\'Noto Sans Sinhala\',sans-serif;font-size:11px;font-weight:600;color:' + c.colors.muted + ';">' +
                  esc(r.institute || r.batch || '\u2014') +
                '</td>'
              : '') +
            (showMarks
              ? '<td style="padding:6.5px 10px;text-align:right;font-family:\'Plus Jakarta Sans\',sans-serif;font-weight:800;font-size:12px;color:' + c.colors.green + ';">' +
                  esc(fmtMarks(r.score, r.total_marks)) +
                '</td>'
              : '') +
            (showMarks
              ? '<td style="padding:6.5px 10px;text-align:right;font-family:Montserrat,sans-serif;font-weight:800;font-size:11.5px;color:' + c.colors.navy + ';">' +
                  esc(fmtPct(r.percentage)) +
                '</td>'
              : '') +
          '</tr>'
        );
      })
      .join('');

    return (
      '<div style="background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid ' + c.colors.border + ';box-shadow:0 8px 22px rgba(11,31,75,0.06);position:relative;z-index:2;">' +
        '<table style="width:100%;border-collapse:collapse;table-layout:fixed;">' +
          '<thead>' + headerRow + '</thead>' +
          '<tbody>' + bodyRows + '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  function buildPageElement(opts) {
    var c = cfg();
    var isFirst = opts.pageIndex === 0;
    var pageNum = opts.pageIndex + 1;
    var totalPages = opts.totalPages;
    var generatedStr = new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' });
    var patternUrl = diamondPatternSvg('#C8B450');

    var el = document.createElement('div');
    el.style.cssText =
      'width:794px;height:1123px;position:relative;overflow:hidden;' +
      'background-color:' + c.colors.cream + ';' +
      'background-image:' + patternUrl + ';' +
      'font-family:"Plus Jakarta Sans","Noto Sans Sinhala",sans-serif;' +
      'color:' + c.colors.navy + ';box-sizing:border-box;padding:26px 32px 58px 32px;display:flex;flex-direction:column;';

    // Big faded watermark B & S behind content
    var watermarkHtml =
      '<div style="position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0;">' +
        '<div style="position:absolute;left:-24px;bottom:64px;font-family:Montserrat,sans-serif;font-weight:900;font-size:320px;line-height:0.85;color:' + c.colors.yellow + ';opacity:0.14;">B</div>' +
        '<div style="position:absolute;right:-16px;bottom:52px;font-family:Montserrat,sans-serif;font-weight:900;font-size:320px;line-height:0.85;color:' + c.colors.green + ';opacity:0.11;">S</div>' +
      '</div>';

    // Header
    var headerHtml = '';
    if (isFirst) {
      headerHtml =
        '<div style="position:relative;z-index:2;display:flex;align-items:stretch;justify-content:space-between;gap:16px;min-height:178px;border-bottom:2px solid rgba(18,135,90,0.18);padding-bottom:12px;margin-bottom:8px;">' +
          '<div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;">' +
            '<div style="font-family:Montserrat,sans-serif;font-weight:900;font-size:34px;line-height:1.05;color:' + c.colors.green + ';letter-spacing:-0.03em;">' +
              esc(c.brandTitle) +
            '</div>' +
            '<div style="margin-top:8px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;">' +
              '<span style="display:inline-block;background:' + c.colors.yellow + ';color:' + c.colors.navy + ';font-family:Montserrat,sans-serif;font-weight:800;font-size:12px;padding:6px 14px;border-radius:999px;box-shadow:0 4px 12px rgba(255,200,0,0.35);">' +
                esc(opts.title || 'Exam Ranking') +
              '</span>' +
            '</div>' +
            '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:11px;font-weight:700;color:' + c.colors.navy + ';">' +
              '<span style="background:#FFFFFF;border:1px solid ' + c.colors.border + ';padding:4px 10px;border-radius:999px;">Date: ' + esc(fmtDateLabel(opts.dateLabel)) + '</span>' +
              '<span style="background:#FFFFFF;border:1px solid ' + c.colors.border + ';padding:4px 10px;border-radius:999px;">Total Students: ' + esc(opts.totalStudents) + '</span>' +
              (opts.filterSummary
                ? '<span style="background:#ECFDF5;border:1px solid #A7F3D0;color:' + c.colors.green + ';padding:4px 10px;border-radius:999px;">' + esc(opts.filterSummary) + '</span>'
                : '') +
            '</div>' +
            '<div style="margin-top:11px;">' +
              '<div style="font-family:Montserrat,sans-serif;font-weight:900;font-size:20px;color:' + c.colors.navy + ';letter-spacing:0.01em;line-height:1.1;">' +
                esc(c.teacherName) +
              '</div>' +
              '<div style="font-family:\'Plus Jakarta Sans\',sans-serif;font-weight:700;font-size:11.5px;color:' + c.colors.green + ';margin-top:2px;">' +
                esc(c.qualification) +
              '</div>' +
            '</div>' +
          '</div>' +

          // Right side: Giant B & S behind cropped teacher photo
          '<div style="width:248px;flex-shrink:0;position:relative;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;">' +
            '<div style="position:absolute;left:12px;top:6px;font-family:Montserrat,sans-serif;font-weight:900;font-size:150px;line-height:0.82;color:' + c.colors.yellow + ';z-index:1;user-select:none;">B</div>' +
            '<div style="position:absolute;right:4px;bottom:-6px;font-family:Montserrat,sans-serif;font-weight:900;font-size:150px;line-height:0.82;color:' + c.colors.green + ';z-index:1;user-select:none;">S</div>' +
            (opts.photoDataUrl
              ? '<img src="' + opts.photoDataUrl + '" alt="Teacher" style="position:relative;z-index:2;height:178px;width:auto;max-width:240px;object-fit:contain;object-position:bottom center;display:block;" />'
              : '') +
          '</div>' +
        '</div>';
    } else {
      headerHtml =
        '<div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:10px;margin-bottom:12px;border-bottom:2px solid rgba(18,135,90,0.18);">' +
          '<div>' +
            '<div style="font-family:Montserrat,sans-serif;font-weight:900;font-size:18px;color:' + c.colors.green + ';">' + esc(c.brandTitle) + ' \u2022 ' + esc(c.teacherName) + '</div>' +
            '<div style="font-size:12px;font-weight:700;color:' + c.colors.navy + ';margin-top:2px;">' + esc(opts.title || 'Exam Ranking') + '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;">' +
            '<span style="background:' + c.colors.yellow + ';color:' + c.colors.navy + ';font-family:Montserrat,sans-serif;font-weight:800;font-size:11px;padding:5px 12px;border-radius:999px;">Page ' + pageNum + ' of ' + totalPages + '</span>' +
          '</div>' +
        '</div>';
    }

    var podiumHtml = isFirst && opts.top3 && opts.top3.length ? buildPodiumCardsHtml(opts.top3, opts) : '';
    var tableHtml = buildTableHtml(opts.pageRows || [], opts);

    // Footer pinned at bottom
    var footerHtml =
      '<div style="position:absolute;left:32px;right:32px;bottom:18px;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:9px;border-top:1.5px solid rgba(11,31,75,0.14);font-size:10px;font-weight:700;color:' + c.colors.navy + ';">' +
        '<div style="display:flex;align-items:center;gap:12px;">' +
          '<span style="color:' + c.colors.green + ';font-weight:800;">' + esc(c.websiteUrl) + '</span>' +
          '<span>WhatsApp: ' + esc(c.whatsappContact) + '</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
          '<span style="color:' + c.colors.muted + ';">Generated on ' + esc(generatedStr) + '</span>' +
          '<span style="background:' + c.colors.yellow + ';color:' + c.colors.navy + ';font-family:Montserrat,sans-serif;font-weight:800;padding:3px 10px;border-radius:999px;">Page ' + pageNum + ' of ' + totalPages + '</span>' +
        '</div>' +
      '</div>';

    el.innerHTML = watermarkHtml + headerHtml + podiumHtml + '<div style="flex:1;position:relative;z-index:2;">' + tableHtml + '</div>' + footerHtml;
    return el;
  }

  function paginateRows(allRows) {
    var c = cfg();
    var top3 = allRows.slice(0, 3);
    var remaining = allRows.slice(3);
    var pages = [];

    // Page 1 gets Top 3 podium + first N rows
    var firstSlice = remaining.slice(0, c.rowsFirstPage);
    pages.push({ top3: top3, pageRows: firstSlice });

    var offset = c.rowsFirstPage;
    while (offset < remaining.length) {
      pages.push({ top3: [], pageRows: remaining.slice(offset, offset + c.rowsPerPage) });
      offset += c.rowsPerPage;
    }
    return pages;
  }

  async function renderPagesToCanvases(payload) {
    if (!window.html2canvas) {
      throw new Error('html2canvas library is not loaded. Check your internet connection and refresh.');
    }
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (!rows.length) {
      throw new Error('There are no ranked students to export.');
    }

    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }

    var photoDataUrl = await resolveTeacherPhoto();
    var pages = paginateRows(rows);
    var c = cfg();

    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;z-index:-1;pointer-events:none;';
    document.body.appendChild(host);

    var canvases = [];
    try {
      for (var i = 0; i < pages.length; i++) {
        var pageEl = buildPageElement({
          pageIndex: i,
          totalPages: pages.length,
          title: payload.title,
          dateLabel: payload.dateLabel,
          filterSummary: payload.filterSummary,
          totalStudents: payload.totalParticipants != null ? payload.totalParticipants : rows.length,
          showInstitute: payload.showInstitute !== false,
          showMarks: payload.showMarks !== false,
          top3: pages[i].top3,
          pageRows: pages[i].pageRows,
          photoDataUrl: photoDataUrl
        });
        host.appendChild(pageEl);

        // Wait for images inside pageEl
        var imgs = pageEl.querySelectorAll('img');
        for (var j = 0; j < imgs.length; j++) {
          if (imgs[j].decode) {
            try { await imgs[j].decode(); } catch (_) {}
          }
        }

        var canvas = await window.html2canvas(pageEl, {
          scale: c.captureScale || 2.2,
          useCORS: true,
          allowTaint: false,
          backgroundColor: c.colors.cream,
          width: 794,
          height: 1123,
          windowWidth: 794
        });
        canvases.push(canvas);
        host.removeChild(pageEl);
      }
    } finally {
      host.remove();
    }

    return canvases;
  }

  function safeFilename(title) {
    return (String(title || 'Ranking').replace(/[^\w\-\u0D80-\u0DFF]+/g, '_').replace(/^_+|_+$/g, '') || 'Ranking');
  }

  async function downloadPDF(payload) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      toast('jsPDF library is not loaded. Check your internet connection and refresh.', 'error');
      return;
    }
    toast('Generating high-resolution PDF\u2026', 'info');
    try {
      var canvases = await renderPagesToCanvases(payload);
      var jsPDF = window.jspdf.jsPDF;
      var pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      canvases.forEach(function (canvas, idx) {
        if (idx > 0) pdf.addPage('a4', 'portrait');
        var imgData = canvas.toDataURL('image/jpeg', 0.94);
        pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      });
      pdf.save(safeFilename(payload.title) + '_Ranking.pdf');
      toast('Ranking PDF downloaded (' + canvases.length + ' page' + (canvases.length > 1 ? 's' : '') + ').', 'success');
    } catch (err) {
      console.error(err);
      toast((err && err.message) || 'Could not generate PDF.', 'error');
    }
  }

  async function downloadPNG(payload) {
    toast('Generating WhatsApp-ready PNG image(s)\u2026', 'info');
    try {
      var canvases = await renderPagesToCanvases(payload);
      var base = safeFilename(payload.title);
      for (var i = 0; i < canvases.length; i++) {
        await new Promise(function (resolve) {
          canvases[i].toBlob(function (blob) {
            if (blob) {
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = url;
              a.download = canvases.length === 1 ? (base + '_Ranking.png') : (base + '_Ranking_Page_' + (i + 1) + '.png');
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
            }
            setTimeout(resolve, 350);
          }, 'image/png');
        });
      }
      toast('Downloaded ' + canvases.length + ' PNG image' + (canvases.length > 1 ? 's' : '') + ' for WhatsApp.', 'success');
    } catch (err) {
      console.error(err);
      toast((err && err.message) || 'Could not generate PNG image.', 'error');
    }
  }

  window.RankingExporter = {
    downloadPDF: downloadPDF,
    downloadPNG: downloadPNG
  };
})();
