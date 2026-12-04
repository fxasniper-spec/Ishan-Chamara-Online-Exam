/* =====================================================================
   CLASSPRO - PDF MCQ EXAM | STUDENT SIDE (STAGE 2)
   Requires pdf-exam-stage1.sql + pdf-exam-stage2.sql and pdf-exam-admin.js.
   ===================================================================== */
(function () {
  'use strict';
  var sb = function () { return window.__classproSb; };
  var S = {
    exams: [], loading: false, attempt: null, exam: null, answers: {}, flagged: {},
    currentQ: 1, page: 1, numPages: 0, pdf: null, pdfUrl: '', pdfError: '',
    zoom: 1, zoomMode: 'fit', filter: 'all', mobileOmrOpen: false, autoNext: false,
    busy: false, seconds: 0, timer: null, review: null, result: null, message: '',
    renderSeq: 0, pageMeta: {}, pageState: {}, pageTasks: {}, observer: null
  };
  var LETTERS = 'ABCDEF';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var getState = function () { return window.__classproGetState ? window.__classproGetState() : (typeof state !== 'undefined' ? state : null); };
  var isStudent = function () { var st = getState(); return !!(st && st.currentUser && st.currentUser.role === 'student'); };
  var card = 'bg-white rounded-2xl border border-slate-200 shadow-sm';
  var primary = 'bg-red-600 hover:bg-red-700 text-white';

  function toast(msg, type) {
    if (typeof window.showToast === 'function') showToast(msg, type || 'info');
  }
  function fmtTime(n) {
    n = Math.max(0, n | 0);
    var h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = n % 60;
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function stopTimer() { if (S.timer) clearInterval(S.timer); S.timer = null; }
  function startTimer() {
    stopTimer();
    var started = new Date(S.attempt.started_at).getTime();
    var limit = Number(S.exam.duration_min) * 60;
    function tick() {
      S.seconds = Math.max(0, limit - Math.floor((Date.now() - started) / 1000));
      var el = $('pdfx-clock');
      if (el) {
        el.textContent = fmtTime(S.seconds);
        if (S.seconds <= 120) el.className = 'text-base sm:text-xl font-extrabold text-rose-600 tabular-nums animate-pulse';
        else el.className = 'text-base sm:text-xl font-extrabold text-slate-900 tabular-nums';
      }
      if (S.seconds <= 0) { stopTimer(); submit(true); }
    }
    tick();
    S.timer = setInterval(tick, 1000);
  }
  function cleanupPdfViewer() {
    S.renderSeq++;
    if (S.observer) { S.observer.disconnect(); S.observer = null; }
    Object.keys(S.pageTasks).forEach(function (k) {
      try { if (S.pageTasks[k] && S.pageTasks[k].cancel) S.pageTasks[k].cancel(); } catch (_) {}
    });
    S.pageTasks = {};
    S.pageState = {};
    S.pageMeta = {};
    S.numPages = 0;
  }

  async function loadExams() {
    S.loading = true;
    S.message = '';
    render();
    try {
      var r = await sb().from('pdf_exams').select('id,title,subject,grade,duration_min,question_count,marks_per_question,negative_marks,option_count,exam_code,starts_at,ends_at,is_published,review_mode').eq('is_published', true).order('created_at', { ascending: false });
      if (r.error) { S.message = r.error.message; S.exams = []; }
      else S.exams = r.data || [];
    } catch (err) {
      S.message = (err && err.message) || String(err);
      S.exams = [];
    } finally {
      S.loading = false;
    }
    render();
  }

  function listPage() {
    if (S.loading) {
      return '<div class="space-y-5"><div><h1 class="text-2xl font-extrabold text-slate-900">PDF MCQ Exams</h1><p class="text-sm text-slate-500 mt-1">Published question papers assigned to your exam year.</p></div>' +
        '<div class="' + card + ' p-10 text-center text-slate-400">Loading…</div></div>';
    }
    var cards = S.exams.map(function (e) {
      var now = Date.now(), upcoming = e.starts_at && now < new Date(e.starts_at).getTime();
      var closed = e.ends_at && now > new Date(e.ends_at).getTime();
      var status = upcoming ? 'Not started' : closed ? 'Closed' : 'Available';
      var disabled = upcoming || closed;
      return '<article class="' + card + ' p-5 flex flex-col gap-4">' +
        '<div class="flex items-start justify-between gap-3"><div><h2 class="font-extrabold text-slate-900 text-lg">' + esc(e.title) + '</h2><p class="text-sm text-slate-500 mt-1">' + esc([e.subject, e.grade].filter(Boolean).join(' · ')) + '</p></div>' +
        '<span class="text-xs font-bold px-3 py-1 rounded-full ' + (disabled ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700') + '">' + status + '</span></div>' +
        '<div class="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center"><div><b class="block text-slate-900">' + e.duration_min + '</b><small class="text-slate-500">Minutes</small></div><div><b class="block text-slate-900">' + e.question_count + '</b><small class="text-slate-500">Questions</small></div><div><b class="block text-slate-900">' + (Number(e.question_count) * Number(e.marks_per_question)) + '</b><small class="text-slate-500">Total marks</small></div></div>' +
        (+e.negative_marks > 0 ? '<div class="text-xs font-semibold text-amber-700 bg-amber-50 rounded-xl px-3 py-2">Negative marking: −' + +e.negative_marks + ' mark(s) per wrong answer</div>' : '') +
        '<button type="button" ' + (disabled ? 'disabled' : '') + ' onclick="pdfxStudent.start(\'' + e.id + '\')" class="w-full rounded-xl px-4 py-3 text-sm font-bold ' + (disabled ? 'bg-slate-200 text-slate-500' : primary) + '">' + (disabled ? status : 'Start / Continue Exam') + '</button></article>';
    }).join('');
    return '<div class="space-y-5"><div><h1 class="text-2xl font-extrabold text-slate-900">PDF MCQ Exams</h1><p class="text-sm text-slate-500 mt-1">Published question papers assigned to your exam year.</p></div>' +
      (S.message ? '<div class="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 p-4 text-sm">' + esc(S.message) + '</div>' : '') +
      (cards ? '<div class="grid gap-4 md:grid-cols-2">' + cards + '</div>' : '<div class="' + card + ' p-10 text-center text-slate-500">No published PDF exams are available right now.</div>') + '</div>';
  }

  async function start(id) {
    if (S.busy) return;
    S.busy = true;
    try {
      var r = await sb().rpc('pdfx_start_exam', { p_exam: id });
      if (r.error) throw r.error;
      var data = r.data;
      cleanupPdfViewer();
      if (data.submitted_at) {
        S.attempt = { id: data.attempt_id, started_at: data.started_at };
        S.exam = data.exam; S.answers = data.answers || {}; S.flagged = data.flagged || {};
        S.result = { score: data.score, correct_count: data.correct_count, wrong_count: data.wrong_count,
          skipped_count: data.skipped_count, percentage: data.percentage, auto_submitted: data.auto_submitted };
        await getReview(); render(); return;
      }
      S.attempt = { id: data.attempt_id, started_at: data.started_at };
      S.exam = data.exam; S.answers = data.answers || {}; S.flagged = data.flagged || {};
      var signed = await sb().storage.from('exam-pdfs').createSignedUrl(S.exam.pdf_path, 3600);
      if (signed.error) throw signed.error;
      S.pdfUrl = signed.data.signedUrl;
      S.pdf = null; S.pdfError = ''; S.result = null; S.review = null;
      S.page = 1; S.currentQ = 1; S.zoom = 1; S.zoomMode = 'fit'; S.filter = 'all'; S.mobileOmrOpen = false;
      render();
      await loadPdf();
      startTimer();
    } catch (e) { toast(e.message || String(e), 'error'); }
    finally { S.busy = false; }
  }

  /* ---------- High-DPI continuous-scroll PDF viewer ---------- */
  async function loadPdf() {
    var seq = S.renderSeq;
    try {
      if (!window.pdfjsLib) {
        await new Promise(function (resolve, reject) {
          var s = document.createElement('script');
          s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
          s.onload = resolve; s.onerror = reject; document.head.appendChild(s);
        });
      }
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      var doc = await window.pdfjsLib.getDocument(S.pdfUrl).promise;
      if (seq !== S.renderSeq) return;
      S.pdf = doc;
      S.numPages = doc.numPages;
      S.pdfError = '';
      await buildPdfPages(seq);
    } catch (e) {
      if (seq !== S.renderSeq) return;
      S.pdfError = (e && e.message) || String(e);
      var host = $('pdfx-pages-host');
      if (host) host.innerHTML = '<div class="p-8 text-center text-rose-600 text-sm bg-white rounded-2xl border border-rose-200 max-w-lg mx-auto">PDF could not be displayed. ' + esc(S.pdfError) + '</div>';
    }
  }

  function calcScale(baseWidth) {
    var scroller = $('pdfx-pdf-scroll');
    var avail = scroller ? Math.max(260, scroller.clientWidth - (window.innerWidth >= 1024 ? 40 : 16)) : 680;
    var fitScale = avail / baseWidth;
    if (S.zoomMode === 'fit') return Math.max(0.45, Math.min(2.6, fitScale));
    return Math.max(0.45, Math.min(3.0, fitScale * S.zoom));
  }

  async function buildPdfPages(seq) {
    if (!S.pdf || seq !== S.renderSeq) return;
    var host = $('pdfx-pages-host');
    if (!host) return;
    S.pageTasks = {};
    S.pageState = {};
    if (S.observer) { S.observer.disconnect(); S.observer = null; }

    var firstPage = await S.pdf.getPage(1);
    if (seq !== S.renderSeq) return;
    var vp1 = firstPage.getViewport({ scale: 1 });
    S.pageMeta[1] = { width: vp1.width, height: vp1.height };

    var html = '';
    for (var p = 1; p <= S.numPages; p++) {
      var meta = S.pageMeta[p] || vp1;
      var sc = calcScale(meta.width);
      var w = Math.floor(meta.width * sc), h = Math.floor(meta.height * sc);
      html += '<div id="pdfx-page-wrap-' + p + '" data-page="' + p + '" class="mx-auto bg-white rounded-xl shadow-sm border border-slate-200/80 overflow-hidden relative flex items-center justify-center" style="width:' + w + 'px;min-height:' + h + 'px">' +
        '<canvas id="pdfx-canvas-' + p + '" class="block"></canvas>' +
        '<span class="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/70 text-white text-[10px] font-bold pointer-events-none">Page ' + p + ' / ' + S.numPages + '</span>' +
        '</div>';
    }
    host.innerHTML = html;
    updatePageIndicator();

    var scroller = $('pdfx-pdf-scroll');
    if (typeof IntersectionObserver !== 'undefined' && scroller) {
      S.observer = new IntersectionObserver(function (entries) {
        var bestPage = S.page, bestRatio = -1;
        entries.forEach(function (entry) {
          var pn = Number(entry.target.getAttribute('data-page'));
          if (entry.isIntersecting) {
            renderPdfPage(pn, seq);
            if (pn > 1) renderPdfPage(pn - 1, seq);
            if (pn < S.numPages) renderPdfPage(pn + 1, seq);
            if (entry.intersectionRatio > bestRatio) { bestRatio = entry.intersectionRatio; bestPage = pn; }
          }
        });
        if (bestRatio > 0 && bestPage !== S.page) {
          S.page = bestPage;
          updatePageIndicator();
        }
      }, { root: scroller, rootMargin: '250px 0px', threshold: [0.05, 0.35, 0.7] });

      for (var i = 1; i <= S.numPages; i++) {
        var el = $('pdfx-page-wrap-' + i);
        if (el) S.observer.observe(el);
      }
    }
    renderPdfPage(S.page || 1, seq);
    if ((S.page || 1) < S.numPages) renderPdfPage((S.page || 1) + 1, seq);
  }

  async function renderPdfPage(pageNum, seq) {
    if (!S.pdf || seq !== S.renderSeq) return;
    if (S.pageState[pageNum] === 'rendering' || S.pageState[pageNum] === 'done') return;
    S.pageState[pageNum] = 'rendering';
    try {
      var page = await S.pdf.getPage(pageNum);
      if (seq !== S.renderSeq) return;
      var baseVp = page.getViewport({ scale: 1 });
      S.pageMeta[pageNum] = { width: baseVp.width, height: baseVp.height };

      var cssScale = calcScale(baseVp.width);
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var cssW = Math.floor(baseVp.width * cssScale);
      var cssH = Math.floor(baseVp.height * cssScale);

      var wrap = $('pdfx-page-wrap-' + pageNum);
      var canvas = $('pdfx-canvas-' + pageNum);
      if (!wrap || !canvas) return;
      wrap.style.width = cssW + 'px';
      wrap.style.minHeight = cssH + 'px';

      canvas.width = Math.max(1, Math.floor(cssW * dpr));
      canvas.height = Math.max(1, Math.floor(cssH * dpr));
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';

      var ctx = canvas.getContext('2d');
      var vp = page.getViewport({ scale: cssScale * dpr });
      var task = page.render({ canvasContext: ctx, viewport: vp });
      S.pageTasks[pageNum] = task;
      await task.promise;
      if (seq === S.renderSeq) S.pageState[pageNum] = 'done';
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') return;
      if (seq === S.renderSeq) S.pageState[pageNum] = 'error';
    }
  }

  function updatePageIndicator() {
    var txt = S.numPages ? (S.page + ' / ' + S.numPages) : '…';
    var el = $('pdfx-pages');
    if (el) el.textContent = txt;
    var mob = $('pdfx-pages-mob');
    if (mob) mob.textContent = txt;
    var ztxt = S.zoomMode === 'fit' ? 'Fit' : Math.round(S.zoom * 100) + '%';
    var z = $('pdfx-zoom-label');
    if (z) z.textContent = ztxt;
    var zm = $('pdfx-zoom-label-mob');
    if (zm) zm.textContent = ztxt;
  }

  function changePage(n) {
    if (!S.numPages) return;
    S.page = Math.min(S.numPages, Math.max(1, n));
    updatePageIndicator();
    var target = $('pdfx-page-wrap-' + S.page);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    renderPdfPage(S.page, S.renderSeq);
  }

  function setZoom(modeOrDelta) {
    if (!S.pdf) return;
    if (modeOrDelta === 'fit') { S.zoomMode = 'fit'; S.zoom = 1; }
    else {
      var cur = S.zoomMode === 'fit' ? 1 : S.zoom;
      S.zoomMode = 'custom';
      S.zoom = Math.max(0.6, Math.min(2.2, Math.round((cur + modeOrDelta) * 100) / 100));
    }
    S.renderSeq++;
    Object.keys(S.pageTasks).forEach(function (k) {
      try { if (S.pageTasks[k] && S.pageTasks[k].cancel) S.pageTasks[k].cancel(); } catch (_) {}
    });
    buildPdfPages(S.renderSeq);
  }

  /* ---------- Answering, Flagging & OMR Sheet ---------- */
  function answer(q, choice, fromMobileBar) {
    if (S.busy || S.result || !S.attempt) return;
    S.currentQ = q;
    S.answers[String(q)] = choice;
    syncAllAnswerUI();
    sb().rpc('pdfx_save_answer', { p_attempt: S.attempt.id, p_q_no: q, p_choice: choice })
      .then(function (r) { if (r.error) toast(r.error.message, 'error'); });

    if (fromMobileBar && S.autoNext && q < Number(S.exam.question_count)) {
      setTimeout(function () {
        if (S.attempt && !S.result && S.currentQ === q) {
          goQ(q + 1);
        }
      }, 180);
    }
  }

  function flag(q) {
    if (!S.attempt || S.result) return;
    var next = !S.flagged[String(q)];
    if (next) S.flagged[String(q)] = true;
    else delete S.flagged[String(q)];
    syncAllAnswerUI();
    sb().rpc('pdfx_toggle_flag', { p_attempt: S.attempt.id, p_q_no: q, p_flag: next })
      .then(function (r) { if (r.error) toast(r.error.message, 'error'); });
  }

  function goQ(q) {
    if (!S.exam) return;
    S.currentQ = Math.min(Number(S.exam.question_count), Math.max(1, Number(q)));
    syncAllAnswerUI();
    var row = $('pdfx-omr-row-' + S.currentQ);
    if (row && row.scrollIntoView) row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function setFilter(f) {
    S.filter = f;
    renderOmrSheet();
  }

  function toggleMobileOmr(open) {
    S.mobileOmrOpen = typeof open === 'boolean' ? open : !S.mobileOmrOpen;
    var drawer = $('pdfx-mobile-omr');
    if (!drawer) return;
    if (S.mobileOmrOpen) {
      drawer.classList.remove('hidden');
      renderOmrSheet('pdfx-mobile-omr-list');
    } else {
      drawer.classList.add('hidden');
    }
  }

  function toggleAutoNext() {
    S.autoNext = !S.autoNext;
    renderAnswerBar();
  }

  function omrListHtml() {
    if (!S.exam) return '';
    var total = Number(S.exam.question_count), optCount = Number(S.exam.option_count);
    var rows = '';
    for (var q = 1; q <= total; q++) {
      var chosen = Number(S.answers[String(q)] || 0);
      var flg = !!S.flagged[String(q)];
      if (S.filter === 'unanswered' && chosen > 0) continue;
      if (S.filter === 'flagged' && !flg) continue;
      var active = S.currentQ === q;
      var rowCls = active
        ? 'bg-red-50/70 border-red-300 ring-1 ring-red-200'
        : chosen ? 'bg-emerald-50/40 border-emerald-200/70' : 'bg-white border-slate-200/80';
      var bubbles = '';
      for (var o = 1; o <= optCount; o++) {
        var sel = chosen === o;
        bubbles += '<button type="button" onclick="pdfxStudent.answer(' + q + ',' + o + ',false)" class="h-9 flex-1 min-w-[34px] max-w-[44px] rounded-xl border text-xs font-extrabold transition ' +
          (sel ? 'bg-red-600 border-red-600 text-white shadow-sm' : 'bg-white border-slate-300 text-slate-700 hover:border-red-400 hover:bg-red-50/50') + '">' + LETTERS[o - 1] + '</button>';
      }
      rows += '<div id="pdfx-omr-row-' + q + '" onclick="pdfxStudent.focusQ(' + q + ')" class="flex items-center gap-2 px-2.5 py-2 rounded-xl border cursor-pointer transition ' + rowCls + '">' +
        '<span class="w-8 shrink-0 text-xs font-extrabold ' + (active ? 'text-red-700' : chosen ? 'text-emerald-700' : 'text-slate-500') + '">Q' + q + '</span>' +
        '<div class="flex flex-1 gap-1.5" onclick="event.stopPropagation()">' + bubbles + '</div>' +
        '<button type="button" onclick="event.stopPropagation();pdfxStudent.flag(' + q + ')" title="Flag for review" class="h-8 w-8 shrink-0 rounded-lg border flex items-center justify-center text-xs font-bold ' +
        (flg ? 'bg-amber-100 border-amber-300 text-amber-800' : 'bg-white border-slate-200 text-slate-400 hover:text-amber-600') + '">⚑</button></div>';
    }
    if (!rows) {
      return '<div class="py-10 text-center text-xs text-slate-400">No questions match this filter.</div>';
    }
    return '<div class="space-y-2">' + rows + '</div>';
  }

  function renderOmrSheet(targetId) {
    if (!S.exam) return;
    var total = Number(S.exam.question_count);
    var answered = Object.keys(S.answers).length;
    var unanswered = Math.max(0, total - answered);
    var flaggedCount = Object.keys(S.flagged).length;

    var pct = total ? Math.round((answered / total) * 100) : 0;
    var progBar = $('pdfx-omr-progress');
    if (progBar) progBar.style.width = pct + '%';

    var countBadge = $('pdfx-answered-count');
    if (countBadge) countBadge.textContent = answered + ' / ' + total;
    var mobBadge = $('pdfx-mob-omr-count');
    if (mobBadge) mobBadge.textContent = answered + '/' + total;

    ['pdfx-omr-filters', 'pdfx-mobile-omr-filters'].forEach(function (fid) {
      var fhost = $(fid);
      if (!fhost) return;
      var tab = function (id, label) {
        var on = S.filter === id;
        return '<button type="button" onclick="pdfxStudent.setFilter(\'' + id + '\')" class="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition ' +
          (on ? 'bg-red-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70') + '">' + label + '</button>';
      };
      fhost.innerHTML = tab('all', 'All (' + total + ')') +
        tab('unanswered', 'Left (' + unanswered + ')') +
        tab('flagged', 'Flag (' + flaggedCount + ')');
    });

    var listHtml = omrListHtml();
    var deskHost = $(targetId || 'pdfx-omr-list');
    if (deskHost) {
      var ds = deskHost.scrollTop;
      deskHost.innerHTML = listHtml;
      deskHost.scrollTop = ds;
    }
    var mobHost = $('pdfx-mobile-omr-list');
    if (mobHost && S.mobileOmrOpen) {
      var ms = mobHost.scrollTop;
      mobHost.innerHTML = listHtml;
      mobHost.scrollTop = ms;
    }
  }

  function renderAnswerBar() {
    var host = $('pdfx-answerbar');
    if (!host || !S.exam) return;
    var total = Number(S.exam.question_count);
    var q = Number(S.currentQ || 1);
    var chosen = Number(S.answers[String(q)] || 0);
    var flg = !!S.flagged[String(q)];

    var opts = '';
    for (var i = 1; i <= Number(S.exam.option_count); i++) {
      var sel = chosen === i;
      opts += '<button type="button" onclick="pdfxStudent.answer(' + q + ',' + i + ',true)" class="flex-1 max-w-[60px] h-11 rounded-xl border-2 text-sm font-extrabold transition ' +
        (sel ? 'bg-red-600 border-red-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-700 active:scale-95') + '">' + LETTERS[i - 1] + '</button>';
    }

    host.innerHTML =
      '<div class="flex items-center justify-between gap-2 mb-2">' +
        '<div class="flex items-center gap-1.5">' +
          '<button type="button" onclick="pdfxStudent.goQ(' + (q - 1) + ')" ' + (q <= 1 ? 'disabled' : '') + ' class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-35">‹ Prev</button>' +
          '<button type="button" onclick="pdfxStudent.toggleMobileOmr(true)" class="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-extrabold text-slate-800">Q ' + q + ' / ' + total + ' ▾</button>' +
          '<button type="button" onclick="pdfxStudent.goQ(' + (q + 1) + ')" ' + (q >= total ? 'disabled' : '') + ' class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-35">Next ›</button>' +
        '</div>' +
        '<div class="flex items-center gap-1.5">' +
          '<button type="button" onclick="pdfxStudent.toggleAutoNext()" class="px-2 py-1 rounded-lg border text-[11px] font-bold ' + (S.autoNext ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'border-slate-200 text-slate-500') + '">Auto →</button>' +
          '<button type="button" onclick="pdfxStudent.flag(' + q + ')" class="px-2.5 py-1 rounded-lg border text-xs font-bold ' + (flg ? 'bg-amber-50 border-amber-300 text-amber-800' : 'border-slate-200 text-slate-600') + '">⚑</button>' +
        '</div>' +
      '</div>' +
      '<div class="flex items-center justify-center gap-2">' + opts + '</div>';
  }

  function syncAllAnswerUI() {
    renderAnswerBar();
    renderOmrSheet();
  }

  function focusQ(q) {
    if (!S.exam) return;
    S.currentQ = Math.min(Number(S.exam.question_count), Math.max(1, Number(q)));
    syncAllAnswerUI();
  }

  function jumpUnanswered() {
    if (!S.exam) return;
    var total = Number(S.exam.question_count);
    for (var q = 1; q <= total; q++) {
      if (!S.answers[String(q)]) {
        S.filter = 'all';
        goQ(q);
        return;
      }
    }
    toast('All questions are answered! Ready to submit.', 'success');
  }

  function examPage() {
    var answered = Object.keys(S.answers).length, total = Number(S.exam.question_count);
    return '<div class="h-screen flex flex-col bg-slate-100 overflow-hidden">' +
      /* Top Bar */
      '<header class="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 z-20">' +
        '<div class="flex items-center gap-2 min-w-0">' +
          '<button type="button" onclick="pdfxStudent.back()" title="Back to exams (progress is saved)" class="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 shrink-0 text-xs font-bold">←</button>' +
          '<div class="min-w-0">' +
            '<h1 class="font-extrabold text-slate-900 text-sm sm:text-base truncate">' + esc(S.exam.title) + '</h1>' +
            '<p class="text-[11px] text-slate-500 truncate hidden sm:block">' + esc(S.exam.subject || 'PDF MCQ Exam') + ' · ' + total + ' questions</p>' +
          '</div>' +
        '</div>' +
        /* PDF Toolbar (desktop inline, mobile compact) */
        '<div class="hidden md:flex items-center gap-1.5 bg-slate-100 rounded-xl p-1 border border-slate-200/70">' +
          '<button type="button" onclick="pdfxStudent.changePage(pdfxStudent._page() - 1)" class="px-2.5 py-1 rounded-lg bg-white text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50">Prev</button>' +
          '<span id="pdfx-pages" class="px-2 text-xs font-bold text-slate-700 tabular-nums">1 / …</span>' +
          '<button type="button" onclick="pdfxStudent.changePage(pdfxStudent._page() + 1)" class="px-2.5 py-1 rounded-lg bg-white text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50">Next</button>' +
          '<span class="w-px h-4 bg-slate-300 mx-1"></span>' +
          '<button type="button" onclick="pdfxStudent.setZoom(-0.2)" class="px-2 py-1 rounded-lg bg-white text-xs font-bold text-slate-700 shadow-sm">−</button>' +
          '<button type="button" onclick="pdfxStudent.setZoom(\'fit\')" id="pdfx-zoom-label" class="px-2 py-1 rounded-lg text-xs font-bold text-slate-700">Fit</button>' +
          '<button type="button" onclick="pdfxStudent.setZoom(0.2)" class="px-2 py-1 rounded-lg bg-white text-xs font-bold text-slate-700 shadow-sm">+</button>' +
        '</div>' +
        /* Timer + Submit */
        '<div class="flex items-center gap-2 sm:gap-3 shrink-0">' +
          '<div class="text-right px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200">' +
            '<div class="text-[9px] uppercase font-bold text-slate-400 leading-none">Time left</div>' +
            '<div id="pdfx-clock" class="text-base sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">--:--</div>' +
          '</div>' +
          '<button type="button" onclick="pdfxStudent.toggleMobileOmr(true)" class="lg:hidden px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-700">OMR <span id="pdfx-mob-omr-count" class="text-red-600">' + answered + '/' + total + '</span></button>' +
          '<button type="button" onclick="pdfxStudent.submit(false)" class="rounded-xl px-3.5 sm:px-5 py-2 sm:py-2.5 font-bold text-xs sm:text-sm ' + primary + ' shadow-sm">Submit</button>' +
        '</div>' +
      '</header>' +

      /* Mobile PDF Sub-toolbar */
      '<div class="md:hidden shrink-0 bg-white border-b border-slate-200 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">' +
        '<div class="flex items-center gap-1.5">' +
          '<button type="button" onclick="pdfxStudent.changePage(pdfxStudent._page() - 1)" class="px-2.5 py-1 rounded-lg border border-slate-200 font-bold text-slate-700">‹ Page</button>' +
          '<span id="pdfx-pages-mob" class="font-bold text-slate-600 px-1 tabular-nums">PDF</span>' +
          '<button type="button" onclick="pdfxStudent.changePage(pdfxStudent._page() + 1)" class="px-2.5 py-1 rounded-lg border border-slate-200 font-bold text-slate-700">Page ›</button>' +
        '</div>' +
        '<div class="flex items-center gap-1">' +
          '<button type="button" onclick="pdfxStudent.setZoom(-0.2)" class="px-2.5 py-1 rounded-lg border border-slate-200 font-bold">−</button>' +
          '<button type="button" onclick="pdfxStudent.setZoom(\'fit\')" id="pdfx-zoom-label-mob" class="px-2 py-1 rounded-lg bg-slate-100 font-bold text-slate-700">Fit</button>' +
          '<button type="button" onclick="pdfxStudent.setZoom(0.2)" class="px-2.5 py-1 rounded-lg border border-slate-200 font-bold">+</button>' +
        '</div>' +
      '</div>' +

      /* Split Workspace: Left = PDF Paper | Right (PC) = OMR Answer Sheet */
      '<div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px]">' +
        /* PDF Scrollable Canvas Pane */
        '<div id="pdfx-pdf-scroll" class="overflow-auto bg-slate-200/75 p-2 sm:p-5 pb-36 lg:pb-8">' +
          '<div id="pdfx-pages-host" class="space-y-4"><div class="py-16 text-center text-slate-500 text-sm font-semibold">Loading question paper PDF…</div></div>' +
        '</div>' +

        /* Desktop Sticky OMR Panel */
        '<aside class="hidden lg:flex flex-col bg-white border-l border-slate-200 min-h-0">' +
          '<div class="p-4 border-b border-slate-100 space-y-3 shrink-0">' +
            '<div class="flex items-center justify-between">' +
              '<h2 class="font-extrabold text-slate-900 text-sm">Answer Sheet (OMR)</h2>' +
              '<span id="pdfx-answered-count" class="text-xs font-extrabold text-red-700 bg-red-50 px-2.5 py-1 rounded-full">' + answered + ' / ' + total + '</span>' +
            '</div>' +
            '<div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden"><div id="pdfx-omr-progress" class="h-full bg-red-600 transition-all" style="width:' + (total ? Math.round((answered / total) * 100) : 0) + '%"></div></div>' +
            '<div id="pdfx-omr-filters" class="flex gap-1.5"></div>' +
          '</div>' +
          '<div id="pdfx-omr-list" class="flex-1 overflow-y-auto p-3"></div>' +
          '<div class="p-3 border-t border-slate-100 bg-slate-50/70 flex items-center gap-2 shrink-0">' +
            '<button type="button" onclick="pdfxStudent.jumpUnanswered()" class="px-3 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700">Next blank</button>' +
            '<button type="button" onclick="pdfxStudent.submit(false)" class="flex-1 py-2.5 rounded-xl text-sm font-bold ' + primary + ' shadow-sm">Submit Exam</button>' +
          '</div>' +
        '</aside>' +
      '</div>' +

      /* Mobile Fixed Bottom Quick Answer Bar */
      '<div id="pdfx-answerbar" class="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl px-3 py-2.5"></div>' +

      /* Mobile Full OMR Sheet Drawer */
      '<div id="pdfx-mobile-omr" class="hidden lg:hidden fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs flex flex-col justify-end">' +
        '<div class="bg-white rounded-t-3xl max-h-[85vh] flex flex-col shadow-2xl">' +
          '<div class="p-4 border-b border-slate-100 space-y-3 shrink-0">' +
            '<div class="flex items-center justify-between">' +
              '<h3 class="font-extrabold text-slate-900">All Questions — OMR Sheet</h3>' +
              '<button type="button" onclick="pdfxStudent.toggleMobileOmr(false)" class="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700">Close</button>' +
            '</div>' +
            '<div id="pdfx-mobile-omr-filters" class="flex gap-1.5"></div>' +
          '</div>' +
          '<div id="pdfx-mobile-omr-list" class="flex-1 overflow-y-auto p-3"></div>' +
          '<div class="p-3 border-t border-slate-100 flex gap-2 shrink-0 bg-slate-50">' +
            '<button type="button" onclick="pdfxStudent.jumpUnanswered();pdfxStudent.toggleMobileOmr(false)" class="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700">Next blank</button>' +
            '<button type="button" onclick="pdfxStudent.submit(false)" class="flex-1 py-2.5 rounded-xl text-sm font-bold ' + primary + '">Submit Exam</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  async function performSubmit(auto) {
    if (S.busy || !S.attempt) return;
    S.busy = true;
    try {
      var r = await sb().rpc('pdfx_submit_exam', { p_attempt: S.attempt.id, p_auto: !!auto });
      if (r.error) throw r.error;
      cleanupPdfViewer();
      S.mobileOmrOpen = false;
      S.result = r.data;
      stopTimer();
      await getReview();
      render();
    } catch (e) { toast(e.message || String(e), 'error'); }
    finally { S.busy = false; }
  }

  function submit(auto) {
    if (S.busy || !S.attempt) return;
    var answered = Object.keys(S.answers).length, total = Number(S.exam.question_count);
    if (!auto && answered < total) {
      toast('Please answer every question before submitting (' + (total - answered) + ' remaining).', 'error');
      jumpUnanswered();
      return;
    }
    if (!auto) {
      if (typeof window.showConfirmDialog === 'function') {
        window.showConfirmDialog({
          title: 'Submit Exam?',
          message: 'Are you sure you want to submit your ' + total + ' answers? You cannot edit them after submitting.',
          confirmText: 'Submit Exam',
          onConfirm: function () { performSubmit(false); }
        });
        return;
      }
      if (!confirm('Are you sure you want to submit this exam?')) return;
    }
    performSubmit(!!auto);
  }

  async function getReview() {
    try {
      var r = await sb().rpc('pdfx_get_review', { p_attempt: S.attempt.id });
      if (!r.error) S.review = r.data;
    } catch (_) {}
  }

  function resultPage() {
    var r = S.result || {};
    var review = S.review ? '<div class="' + card + ' p-5"><h2 class="font-extrabold mb-3">Answer review</h2><div class="grid grid-cols-4 sm:grid-cols-8 gap-2">' +
      Object.keys(S.review.correct_answers || {}).sort(function (a, b) { return Number(a) - Number(b); }).map(function (q) {
        var your = S.review.answers[q], correct = S.review.correct_answers[q];
        return '<div class="rounded-xl p-2 text-center ' + (Number(your) === Number(correct) ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700') + '"><div class="text-[10px] font-bold">Q' + q + '</div><b>' + (your ? LETTERS[Number(your) - 1] : '—') + ' / ' + LETTERS[Number(correct) - 1] + '</b></div>';
      }).join('') + '</div></div>' : '<p class="text-sm text-slate-500">Answer review is not available yet or is disabled for this exam.</p>';
    return '<div class="max-w-3xl mx-auto space-y-5"><div class="' + card + ' p-7 text-center"><div class="text-4xl mb-2">✓</div><h1 class="text-2xl font-extrabold text-slate-900">Exam submitted</h1><p class="text-sm text-slate-500 mt-1">' + (r.auto_submitted ? 'Your time ended and the exam was submitted automatically.' : 'Your answers have been submitted successfully.') + '</p><div class="text-4xl font-extrabold text-red-700 mt-5">' + esc(r.score) + '</div><div class="text-xs text-slate-500">Score</div><div class="grid grid-cols-3 gap-3 mt-6"><div class="bg-emerald-50 rounded-xl p-3"><b class="text-xl text-emerald-700">' + (r.correct_count || 0) + '</b><div class="text-xs text-slate-500">Correct</div></div><div class="bg-rose-50 rounded-xl p-3"><b class="text-xl text-rose-700">' + (r.wrong_count || 0) + '</b><div class="text-xs text-slate-500">Wrong</div></div><div class="bg-slate-100 rounded-xl p-3"><b class="text-xl text-slate-700">' + (r.skipped_count || 0) + '</b><div class="text-xs text-slate-500">Skipped</div></div></div><div class="text-sm font-bold mt-4">' + esc(r.percentage) + '%</div></div>' + review + '<button type="button" onclick="pdfxStudent.back()" class="rounded-xl px-5 py-3 font-bold text-sm ' + primary + '">Back to exams</button></div>';
  }

  function render() {
    var root = $('app'), st = getState();
    if (!root || !isStudent() || !st || st.activeRoute !== 'pdf-exams') return;
    if (S.attempt && !S.result) {
      root.innerHTML = examPage();
      if (window.lucide) lucide.createIcons();
      syncAllAnswerUI();
      if (S.pdf) buildPdfPages(S.renderSeq);
      return;
    }
    var inner = S.result ? resultPage() : listPage();
    root.innerHTML = renderAppShell(inner);
    if (window.lucide) lucide.createIcons();
  }

  function back() {
    stopTimer();
    cleanupPdfViewer();
    S.attempt = null; S.exam = null; S.result = null; S.review = null; S.pdf = null; S.pdfUrl = ''; S.mobileOmrOpen = false;
    var st = getState();
    if (st) st.activeRoute = 'pdf-exams';
    loadExams();
  }

  var oldGetNav = window.getNavItems;
  window.getNavItems = function () {
    var items = oldGetNav ? oldGetNav() : [];
    if (isStudent() && !items.some(function (x) { return x.id === 'pdf-exams'; }))
      items.push({ id: 'pdf-exams', label: 'PDF MCQ Exams', icon: 'clipboard-check' });
    return items;
  };
  var oldNavigate = window.navigate;
  window.navigate = function (route) {
    if (isStudent() && route === 'pdf-exams') {
      var st = getState();
      st.activeRoute = route;
      st.mobileSidebarOpen = false;
      stopTimer(); cleanupPdfViewer();
      S.attempt = null; S.result = null; S.exam = null; S.mobileOmrOpen = false;
      loadExams();
      return;
    }
    return oldNavigate.apply(this, arguments);
  };
  var oldRender = window.render;
  window.render = function () {
    var st = getState();
    if (isStudent() && st && st.activeRoute === 'pdf-exams') { render(); return; }
    return oldRender.apply(this, arguments);
  };

  /* Keyboard shortcuts during active exam on PC */
  document.addEventListener('keydown', function (ev) {
    if (!S.attempt || S.result || !S.exam || !isStudent()) return;
    var tag = ev.target && ev.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var st = getState();
    if (!st || st.activeRoute !== 'pdf-exams') return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') { ev.preventDefault(); goQ(S.currentQ + 1); return; }
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') { ev.preventDefault(); goQ(S.currentQ - 1); return; }
    var upper = ev.key.toUpperCase(), optCount = Number(S.exam.option_count);
    var idx = LETTERS.indexOf(upper);
    if (idx >= 0 && idx < optCount) { answer(S.currentQ, idx + 1, false); return; }
    var num = Number(ev.key);
    if (num >= 1 && num <= optCount) { answer(S.currentQ, num, false); }
  });

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (!S.attempt || S.result || !S.pdf || S.zoomMode !== 'fit') return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (S.attempt && !S.result && S.pdf && S.zoomMode === 'fit') {
        S.renderSeq++;
        buildPdfPages(S.renderSeq);
      }
    }, 200);
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && S.attempt && !S.result) {
      sb().rpc('pdfx_record_tab_switch', { p_attempt: S.attempt.id }).then(function (r) {
        if (r.error) return;
        toast('Please stay on the exam page. Tab switch recorded.', 'warning');
      });
    }
  });

  window.pdfxStudent = {
    start: start, answer: answer, flag: flag, goQ: goQ, focusQ: focusQ,
    changePage: changePage, setZoom: setZoom, setFilter: setFilter,
    toggleMobileOmr: toggleMobileOmr, toggleAutoNext: toggleAutoNext,
    jumpUnanswered: jumpUnanswered, submit: submit, back: back,
    _page: function () { return S.page; }
  };
})();
