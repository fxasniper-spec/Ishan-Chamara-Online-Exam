/* =====================================================================
   CLASSPRO - RANKING SYSTEM | ADMIN SIDE
   - Manage Ranking Groups (combine multiple MCQ & PDF exams/sittings)
   - Live Single-Exam Rankings (any MCQ or PDF exam)
   - Filters: Institute, Batch, District, Date Range, Search, Pagination
   - Bulk & Inline Student Institute / District Manager
   - Sample 30-Student Preview Mode + PDF / PNG WhatsApp Export
   ===================================================================== */
(function () {
  'use strict';

  var PAGE_SIZE = 20;

  function sb() { return window.__classproSb; }
  function getState() { return window.__classproGetState ? window.__classproGetState() : (typeof state !== 'undefined' ? state : null); }
  function isAdmin() { var st = getState(); return !!(st && st.currentUser && st.currentUser.role === 'admin'); }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function $(id) { return document.getElementById(id); }
  function toast(msg, type) { if (typeof window.showToast === 'function') window.showToast(msg, type || 'info'); }
  function resilient(fn, retries) {
    if (typeof window.__classproResilientCall === 'function') return window.__classproResilientCall(fn, retries || 2);
    return fn();
  }
  function mmss(s) {
    s = Math.max(0, Number(s) || 0);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
    return m + ':' + String(sec).padStart(2, '0');
  }
  function fmtMarks(score, total) {
    var s = Number(score), t = Number(total);
    var sStr = Number.isInteger(s) ? String(s) : s.toFixed(1);
    if (!t || isNaN(t)) return sStr;
    var tStr = Number.isInteger(t) ? String(t) : t.toFixed(1);
    return sStr + ' / ' + tStr;
  }
  function fmtPct(pct) {
    var p = Number(pct);
    if (isNaN(p)) return '\u2014';
    return (Number.isInteger(p) ? String(p) : p.toFixed(1)) + '%';
  }

  var CARD = 'bg-white rounded-2xl border border-slate-200/80 shadow-sm';
  var INP = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#FFC907] bg-white';
  var LAB = 'block text-xs font-bold uppercase text-slate-600 mb-1';
  var BTN_PRIMARY = 'px-4 py-2.5 rounded-xl text-sm font-bold bg-[#FFC907] hover:bg-[#E5B000] text-[#0B1F3F] shadow-sm transition';
  var BTN_GREEN = 'px-4 py-2.5 rounded-xl text-sm font-bold bg-[#0A8F5B] hover:bg-[#087449] text-white shadow-sm transition';
  var BTN_OUTLINE = 'px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 transition';

  var S = {
    tab: 'groups', // 'groups' | 'board' | 'institutes'
    loaded: false,
    loading: false,
    setupMissing: false,
    error: '',
    groups: [],
    groupExams: {}, // groupId -> []
    pdfExams: [],
    // Board state
    boardSource: 'group', // 'group' | 'mcq' | 'pdf' | 'sample'
    selectedGroupId: '',
    selectedMcqId: '',
    selectedPdfId: '',
    singleStrategy: 'best',
    singleTieBreaker: true,
    boardLoading: false,
    boardData: null, // { title, dateLabel, group, total_participants, rows, filters }
    filterInstitute: '',
    filterBatch: '',
    filterDistrict: '',
    filterDateFrom: '',
    filterDateTo: '',
    searchQuery: '',
    page: 1,
    exportRespectVisibility: true,
    // Student institute manager state
    instStudents: [],
    instLoading: false,
    instSearch: '',
    instBatchFilter: '',
    instEdits: {}, // studentId -> { institute, district }
    instSelected: {} // studentId -> true
  };

  /* ---------- Sample 30-student preview dataset (3 institutes, Sinhala + English, ties) ---------- */
  function buildSampleBoardData() {
    var names = [
      '\u0d9a\u0dc0\u0dd2\u0db3\u0dd4 \u0db4\u0dd9\u0dbb\u0dda\u0dbb\u0dcf', '\u0db1\u0dd9\u0dad\u0dca\u0db8\u0dd2 \u0dc3\u0dd2\u0dbd\u0dca\u0dc0\u0dcf', '\u0dad\u0dcf\u0dbb\u0dd4\u0d9a \u0da2\u0dba\u0dc3\u0dd2\u0d82\u0dc4',
      '\u0dc3\u0db3\u0dd4\u0db1\u0dd2 \u0dbb\u0dad\u0dca\u0db1\u0dcf\u0dba\u0d9a', '\u0daf\u0dd2\u0dbd\u0dca\u0dc2\u0dcf\u0db1\u0dca \u0db4\u0dca\u200d\u0dbb\u0db1\u0dcf\u0db1\u0dca\u0daf\u0dd4',
      'Kavindu Jayawardena', 'Nethmi Wickramasinghe', 'Tharindu Rajapaksa', 'Sithumi Fernando', 'Ravindu Perera',
      '\u0db8\u0dbd\u0dd2\u0dad\u0dd2 \u0dc0\u0dd2\u0da2\u0dda\u0dc3\u0dd2\u0d82\u0dc4', '\u0d85\u0dc1\u0dcf\u0db1\u0dca \u0db6\u0dab\u0dca\u0da9\u0dcf\u0dbb', '\u0dc4\u0dd2\u0dbb\u0dd4\u0dab\u0dd2 \u0d9c\u0dd4\u0dab\u0dc0\u0dbb\u0dca\u0db0\u0db1',
      'Dinithi Karunaratne', 'Pasindu Bandara', 'Oshadi Herath', 'Shehan Gamage', 'Amaya Samarasinghe',
      '\u0da0\u0db8\u0ddd\u0daf\u0dca \u0dc3\u0dda\u0db1\u0dcf\u0db1\u0dcf\u0dba\u0d9a', '\u0d89\u0dc3\u0dd4\u0dbb\u0dd2 \u0daf\u0dd2\u0dc3\u0dcf\u0db1\u0dcf\u0dba\u0d9a',
      'Kasun Wijeratne', 'Malsha De Silva', 'Janith Liyanage', 'Harini Abeysekera', 'Chamath Ranasinghe',
      '\u0dbd\u0dc4\u0dd2\u0dbb\u0dd4 \u0d9a\u0dd4\u0db8\u0dcf\u0dbb', '\u0db4\u0dd6\u0da2\u0db1\u0dd3 \u0dc4\u0dda\u0dbb\u0dad\u0dca', 'Dinesh Madushanka', 'Nipun Wickrama', 'Shashikala Rajapaksa'
    ];
    var insts = ['Susipwan Institute - Nugegoda', 'Rotary Hall - Kandy', 'Sipwin Academy - Kurunegala'];
    var dists = ['Colombo', 'Kandy', 'Kurunegala'];
    var scores = [98, 95, 95, 92, 90, 89, 88, 86, 85, 84, 83, 82, 81, 80, 79, 78, 76, 75, 74, 72, 71, 70, 68, 66, 65, 63, 61, 59, 56, 54];
    var times = [1420, 1510, 1510, 1600, 1490, 1710, 1680, 1820, 1750, 1900, 1840, 1950, 2010, 1980, 2100, 2050, 2120, 2190, 2240, 2300, 2180, 2260, 2310, 2400, 2380, 2450, 2500, 2520, 2580, 2600];

    var raw = names.map(function (name, i) {
      return {
        student_id: 'STU-' + (2001 + i),
        name: name,
        institute: insts[i % 3],
        batch: '2028 A/L',
        district: dists[i % 3],
        score: scores[i],
        total_marks: 100,
        percentage: scores[i],
        time_taken_sec: times[i],
        attempts_count: i < 5 ? 2 : 1,
        submitted_at: new Date(Date.now() - (30 - i) * 3600000).toISOString(),
        is_me: false
      };
    });

    // Apply current filters to sample data too
    var filtered = raw.filter(function (r) {
      if (S.filterInstitute && r.institute !== S.filterInstitute) return false;
      if (S.filterBatch && r.batch !== S.filterBatch) return false;
      if (S.filterDistrict && r.district !== S.filterDistrict) return false;
      return true;
    });

    // Standard competition rank (1, 2, 2, 4)
    filtered.sort(function (a, b) {
      return b.percentage - a.percentage || b.score - a.score || (S.singleTieBreaker ? a.time_taken_sec - b.time_taken_sec : 0);
    });
    filtered.forEach(function (r, idx) {
      if (idx === 0) {
        r.rank = 1;
      } else {
        var prev = filtered[idx - 1];
        var sameMarks = r.percentage === prev.percentage && r.score === prev.score;
        var sameTime = !S.singleTieBreaker || r.time_taken_sec === prev.time_taken_sec;
        r.rank = (sameMarks && sameTime) ? prev.rank : (idx + 1);
      }
    });

    return {
      title: '2028 A/L \u2013 Unit 1 Paper (Sample Preview)',
      dateLabel: new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' }),
      group: { show_marks: true, show_institute: true, is_open: true, is_published: true },
      total_participants: filtered.length,
      rows: filtered,
      filters: {
        institutes: insts,
        batches: ['2028 A/L'],
        districts: dists
      }
    };
  }

  /* ---------- Load Admin Ranking Metadata ---------- */
  async function loadGroupsAndExams(silent) {
    if (!silent) S.loading = true;
    S.error = '';
    try {
      var client = sb();
      if (!client) throw new Error('Supabase client is not ready yet.');

      var res = await Promise.all([
        resilient(function () { return client.from('ranking_groups').select('*').order('created_at', { ascending: false }); }, 2),
        resilient(function () { return client.from('ranking_group_exams').select('*').order('position', { ascending: true }); }, 2),
        resilient(function () { return client.from('pdf_exams').select('id,title,subject,grade,question_count,marks_per_question,is_published,exam_year_id').order('created_at', { ascending: false }); }, 2)
      ]);

      if (res[0].error) {
        var msg = res[0].error.message || '';
        if (/does not exist|schema cache|relation/i.test(msg)) {
          S.setupMissing = true;
          S.groups = [];
          S.groupExams = {};
        } else {
          throw res[0].error;
        }
      } else {
        S.setupMissing = false;
        S.groups = res[0].data || [];
        var map = {};
        (res[1].data || []).forEach(function (ge) {
          if (!map[ge.group_id]) map[ge.group_id] = [];
          map[ge.group_id].push(ge);
        });
        S.groupExams = map;
      }

      if (!res[2].error) {
        S.pdfExams = res[2].data || [];
      }

      if (!S.selectedGroupId && S.groups.length) {
        S.selectedGroupId = S.groups[0].id;
      }
      var st = getState();
      if (!S.selectedMcqId && st && st.data && st.data.papers && st.data.papers.length) {
        S.selectedMcqId = st.data.papers[0].id;
      }
      if (!S.selectedPdfId && S.pdfExams.length) {
        S.selectedPdfId = S.pdfExams[0].id;
      }
    } catch (err) {
      S.error = (err && err.message) || String(err);
    } finally {
      S.loading = false;
      S.loaded = true;
    }
    redraw();
  }

  async function loadBoard() {
    if (S.boardSource === 'sample') {
      S.boardData = buildSampleBoardData();
      S.page = 1;
      redraw();
      return;
    }
    S.boardLoading = true;
    S.error = '';
    redraw();
    try {
      var client = sb();
      var dFrom = S.filterDateFrom ? new Date(S.filterDateFrom + 'T00:00:00').toISOString() : null;
      var dTo = S.filterDateTo ? new Date(S.filterDateTo + 'T23:59:59.999').toISOString() : null;

      if (S.boardSource === 'group') {
        if (!S.selectedGroupId) {
          S.boardData = null;
          return;
        }
        var r = await resilient(function () {
          return client.rpc('get_ranking_group_board', {
            p_group_id: S.selectedGroupId,
            p_institute: S.filterInstitute || null,
            p_batch: S.filterBatch || null,
            p_district: S.filterDistrict || null,
            p_date_from: dFrom,
            p_date_to: dTo
          });
        }, 2);
        if (r.error) throw r.error;
        var g = r.data.group || {};
        S.boardData = {
          title: g.title || 'Ranking Group',
          dateLabel: g.display_date || '',
          group: g,
          total_participants: r.data.total_participants || 0,
          rows: r.data.rows || [],
          filters: r.data.filters || { institutes: [], batches: [], districts: [] }
        };
      } else if (S.boardSource === 'mcq' || S.boardSource === 'pdf') {
        var examId = S.boardSource === 'mcq' ? S.selectedMcqId : S.selectedPdfId;
        if (!examId) {
          S.boardData = null;
          return;
        }
        var sr = await resilient(function () {
          return client.rpc('get_single_exam_ranking', {
            p_exam_type: S.boardSource === 'mcq' ? 'MCQ' : 'PDF',
            p_exam_id: String(examId),
            p_attempt_strategy: S.singleStrategy,
            p_tie_breaker_time: !!S.singleTieBreaker,
            p_institute: S.filterInstitute || null,
            p_batch: S.filterBatch || null,
            p_district: S.filterDistrict || null,
            p_date_from: dFrom,
            p_date_to: dTo
          });
        }, 2);
        if (sr.error) throw sr.error;
        S.boardData = {
          title: sr.data.title || 'Exam Ranking',
          dateLabel: '',
          group: { show_marks: true, show_institute: true, is_open: true, is_published: true },
          total_participants: sr.data.total_participants || 0,
          rows: sr.data.rows || [],
          filters: sr.data.filters || { institutes: [], batches: [], districts: [] }
        };
      }
      S.page = 1;
    } catch (err) {
      var msg = (err && err.message) || String(err);
      if (/could not find the function|does not exist|schema cache/i.test(msg)) {
        S.setupMissing = true;
      } else {
        toast(msg, 'error');
      }
      S.boardData = null;
    } finally {
      S.boardLoading = false;
      redraw();
    }
  }

  async function loadInstituteStudents() {
    S.instLoading = true;
    redraw();
    try {
      var r = await resilient(function () { return sb().rpc('admin_list_student_institutes'); }, 2);
      if (r.error) {
        if (/could not find the function|does not exist|schema cache|column.*institute/i.test(r.error.message || '')) {
          S.setupMissing = true;
          S.instStudents = [];
        } else {
          throw r.error;
        }
      } else {
        S.instStudents = r.data || [];
        S.instEdits = {};
      }
    } catch (err) {
      toast((err && err.message) || String(err), 'error');
    } finally {
      S.instLoading = false;
      redraw();
    }
  }

  function redraw() {
    var st = getState();
    if (st && st.activeRoute === 'rankings' && typeof window.render === 'function') {
      window.render();
    }
  }

  /* ---------- Group CRUD Modals ---------- */
  function openGroupModal(groupId) {
    var g = groupId ? S.groups.find(function (x) { return x.id === groupId; }) : null;
    var attached = g ? (S.groupExams[g.id] || []) : [];
    var attachedMap = {};
    attached.forEach(function (ge) {
      attachedMap[ge.exam_type + ':' + ge.exam_id] = ge;
    });

    var st = getState();
    var mcqPapers = (st && st.data && st.data.papers) || [];
    var examYears = (st && st.data && st.data.examYears) || [];

    var yearOpts = '<option value="">All Exam Years</option>' + examYears.map(function (y) {
      return '<option value="' + esc(y.id) + '"' + (g && g.exam_year_id === y.id ? ' selected' : '') + '>' + esc(y.label || (y.year + ' A/L')) + '</option>';
    }).join('');

    function examRow(type, id, title, meta) {
      var key = type + ':' + id;
      var ex = attachedMap[key];
      var checked = !!ex;
      var weight = ex ? ex.weight : 100;
      var badgeCls = type === 'MCQ' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200';
      return '<div class="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50/70">' +
        '<input type="checkbox" class="rk-exam-chk w-4 h-4 accent-[#0A8F5B]" data-type="' + type + '" data-id="' + esc(id) + '" data-title="' + esc(title) + '" ' + (checked ? 'checked' : '') + ' />' +
        '<div class="flex-1 min-w-0">' +
          '<div class="flex items-center gap-2">' +
            '<span class="px-2 py-0.5 rounded-md border text-[10px] font-extrabold ' + badgeCls + '">' + type + '</span>' +
            '<span class="font-bold text-sm text-slate-900 truncate">' + esc(title) + '</span>' +
          '</div>' +
          (meta ? '<div class="text-[11px] text-slate-500 mt-0.5">' + esc(meta) + '</div>' : '') +
        '</div>' +
        '<div class="w-24 shrink-0">' +
          '<input type="number" min="1" max="1000" step="0.5" value="' + esc(weight) + '" data-weight-for="' + esc(key) + '" title="Weight" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-right" />' +
        '</div>' +
      '</div>';
    }

    var examsHtml = '';
    if (mcqPapers.length) {
      examsHtml += '<div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mt-2 mb-1">Standard MCQ Exams</div>' +
        mcqPapers.map(function (p) {
          return examRow('MCQ', p.id, p.title, [p.subject, (p.targetBatches || []).join(', '), p.status].filter(Boolean).join(' \u00b7 '));
        }).join('');
    }
    if (S.pdfExams.length) {
      examsHtml += '<div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mt-3 mb-1">PDF MCQ Exams</div>' +
        S.pdfExams.map(function (pe) {
          return examRow('PDF', pe.id, pe.title, [pe.subject, pe.grade, pe.question_count + ' Qs', pe.is_published ? 'Published' : 'Draft'].filter(Boolean).join(' \u00b7 '));
        }).join('');
    }
    if (!examsHtml) {
      examsHtml = '<div class="p-4 text-center text-xs text-slate-400">No MCQ or PDF exams created yet.</div>';
    }

    var attemptStrat = g ? g.attempt_strategy : 'best';
    var combineMode = g ? g.combine_mode : 'best_sitting';
    var topNVal = g && g.top_n != null ? String(g.top_n) : '';

    openCustomModal(
      '<div class="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto">' +
        '<div class="flex items-center justify-between pb-4 border-b border-slate-100">' +
          '<h3 class="text-lg font-extrabold text-slate-900">' + (g ? 'Edit Ranking Group' : 'Create Ranking Group') + '</h3>' +
          '<button type="button" onclick="closeCustomModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><i data-lucide="x" class="w-5 h-5"></i></button>' +
        '</div>' +
        '<form onsubmit="rkAdmin.saveGroup(event,\'' + esc(g ? g.id : '') + '\')" class="space-y-4 mt-4">' +
          '<div class="grid grid-cols-1 sm:grid-cols-3 gap-4">' +
            '<div class="sm:col-span-2"><label class="' + LAB + '">Ranking Group Title *</label>' +
              '<input id="rk-title" required maxlength="200" value="' + esc(g ? g.title : '') + '" placeholder="e.g. 2028 A/L \u2013 Unit 1 Paper" class="' + INP + '" /></div>' +
            '<div><label class="' + LAB + '">Display Date</label>' +
              '<input id="rk-date" maxlength="40" value="' + esc(g ? (g.display_date || '') : '') + '" placeholder="e.g. 2026 Dec 04" class="' + INP + '" /></div>' +
          '</div>' +
          '<div><label class="' + LAB + '">Description / Note (optional)</label>' +
            '<input id="rk-desc" maxlength="300" value="' + esc(g ? (g.description || '') : '') + '" placeholder="Combined ranking across 5 institutes" class="' + INP + '" /></div>' +

          '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">' +
            '<div><label class="' + LAB + '">Exam Year Scope</label><select id="rk-year" class="' + INP + '">' + yearOpts + '</select></div>' +
            '<div><label class="' + LAB + '">Multiple Attempts</label><select id="rk-attempt" class="' + INP + '">' +
              '<option value="best"' + (attemptStrat === 'best' ? ' selected' : '') + '>Best Mark</option>' +
              '<option value="first"' + (attemptStrat === 'first' ? ' selected' : '') + '>First Attempt</option>' +
              '<option value="latest"' + (attemptStrat === 'latest' ? ' selected' : '') + '>Latest Attempt</option>' +
            '</select></div>' +
            '<div><label class="' + LAB + '">Combine Exams</label><select id="rk-combine" class="' + INP + '">' +
              '<option value="best_sitting"' + (combineMode === 'best_sitting' ? ' selected' : '') + '>Same Exam Sittings (Deduplicate)</option>' +
              '<option value="sum"' + (combineMode === 'sum' ? ' selected' : '') + '>Sum of Marks</option>' +
              '<option value="average"' + (combineMode === 'average' ? ' selected' : '') + '>Average %</option>' +
              '<option value="weighted"' + (combineMode === 'weighted' ? ' selected' : '') + '>Weighted (Custom %)</option>' +
            '</select></div>' +
            '<div><label class="' + LAB + '">Student View Top N</label><select id="rk-topn" class="' + INP + '">' +
              '<option value=""' + (topNVal === '' ? ' selected' : '') + '>All Students</option>' +
              '<option value="10"' + (topNVal === '10' ? ' selected' : '') + '>Top 10</option>' +
              '<option value="20"' + (topNVal === '20' ? ' selected' : '') + '>Top 20</option>' +
              '<option value="50"' + (topNVal === '50' ? ' selected' : '') + '>Top 50</option>' +
            '</select></div>' +
          '</div>' +

          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-sm">' +
            '<label class="flex items-center gap-2 font-semibold text-slate-700"><input type="checkbox" id="rk-tie" ' + (!g || g.tie_breaker_time ? 'checked' : '') + ' class="w-4 h-4 accent-[#0A8F5B]" /> Tie-breaker: Less time taken ranks higher</label>' +
            '<label class="flex items-center gap-2 font-semibold text-slate-700"><input type="checkbox" id="rk-open" ' + (!g || g.is_open ? 'checked' : '') + ' class="w-4 h-4 accent-[#0A8F5B]" /> Ranking Open (Active)</label>' +
            '<label class="flex items-center gap-2 font-semibold text-slate-700"><input type="checkbox" id="rk-pub" ' + (g && g.is_published ? 'checked' : '') + ' class="w-4 h-4 accent-[#0A8F5B]" /> Publish to Students</label>' +
            '<label class="flex items-center gap-2 font-semibold text-slate-700"><input type="checkbox" id="rk-showmarks" ' + (!g || g.show_marks ? 'checked' : '') + ' class="w-4 h-4 accent-[#0A8F5B]" /> Show Marks & % Column</label>' +
            '<label class="flex items-center gap-2 font-semibold text-slate-700"><input type="checkbox" id="rk-showinst" ' + (!g || g.show_institute ? 'checked' : '') + ' class="w-4 h-4 accent-[#0A8F5B]" /> Show Institute Column</label>' +
          '</div>' +

          '<div>' +
            '<div class="flex items-center justify-between mb-1.5">' +
              '<label class="' + LAB + ' mb-0">Attach Exams / Sittings (MCQ & PDF)</label>' +
              '<span class="text-[11px] font-semibold text-slate-500">Right box = Weight (for Weighted mode, e.g. 40 & 60)</span>' +
            '</div>' +
            '<div class="max-h-60 overflow-y-auto space-y-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70">' + examsHtml + '</div>' +
          '</div>' +

          '<div class="pt-4 flex justify-end gap-2.5 border-t border-slate-100">' +
            '<button type="button" onclick="closeCustomModal()" class="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>' +
            '<button type="submit" id="rk-save-btn" class="' + BTN_PRIMARY + '">' + (g ? 'Save Changes' : 'Create Ranking Group') + '</button>' +
          '</div>' +
        '</form>' +
      '</div>'
    );
    if (window.lucide) lucide.createIcons();
  }

  async function saveGroup(e, groupId) {
    e.preventDefault();
    var title = $('rk-title').value.trim();
    if (!title) { toast('Title is required.', 'error'); return; }

    var chks = document.querySelectorAll('.rk-exam-chk:checked');
    var exams = [];
    Array.prototype.forEach.call(chks, function (chk, idx) {
      var type = chk.getAttribute('data-type');
      var eid = chk.getAttribute('data-id');
      var etitle = chk.getAttribute('data-title');
      var wEl = document.querySelector('[data-weight-for="' + type + ':' + eid + '"]');
      var w = wEl ? parseFloat(wEl.value) : 100;
      if (!w || w <= 0) w = 100;
      exams.push({ exam_type: type, exam_id: eid, exam_title: etitle, weight: w, position: idx });
    });

    if (!exams.length) {
      toast('Please attach at least one MCQ or PDF exam to this Ranking Group.', 'error');
      return;
    }

    var topNStr = $('rk-topn').value;
    var payload = {
      title: title,
      description: $('rk-desc').value.trim() || null,
      display_date: $('rk-date').value.trim() || null,
      exam_year_id: $('rk-year').value || null,
      attempt_strategy: $('rk-attempt').value,
      combine_mode: $('rk-combine').value,
      top_n: topNStr ? parseInt(topNStr, 10) : null,
      tie_breaker_time: $('rk-tie').checked,
      is_open: $('rk-open').checked,
      is_published: $('rk-pub').checked,
      show_marks: $('rk-showmarks').checked,
      show_institute: $('rk-showinst').checked,
      updated_at: new Date().toISOString()
    };

    var btn = $('rk-save-btn');
    btn.disabled = true;
    btn.textContent = 'Saving\u2026';

    try {
      var client = sb();
      var gid = groupId;
      if (gid) {
        var upd = await client.from('ranking_groups').update(payload).eq('id', gid);
        if (upd.error) throw upd.error;
        var del = await client.from('ranking_group_exams').delete().eq('group_id', gid);
        if (del.error) throw del.error;
      } else {
        var ins = await client.from('ranking_groups').insert(payload).select().single();
        if (ins.error) throw ins.error;
        gid = ins.data.id;
      }

      var rows = exams.map(function (x) {
        return Object.assign({ group_id: gid }, x);
      });
      var insEx = await client.from('ranking_group_exams').insert(rows);
      if (insEx.error) throw insEx.error;

      S.selectedGroupId = gid;
      closeCustomModal();
      toast(groupId ? 'Ranking group updated.' : 'Ranking group created.', 'success');
      await loadGroupsAndExams(true);
    } catch (err) {
      toast((err && err.message) || String(err), 'error');
      btn.disabled = false;
      btn.textContent = groupId ? 'Save Changes' : 'Create Ranking Group';
    }
  }

  async function toggleGroupFlag(groupId, field) {
    var g = S.groups.find(function (x) { return x.id === groupId; });
    if (!g) return;
    var nextVal = !g[field];
    var patch = { updated_at: new Date().toISOString() };
    patch[field] = nextVal;
    try {
      var r = await sb().from('ranking_groups').update(patch).eq('id', groupId);
      if (r.error) throw r.error;
      g[field] = nextVal;
      toast(
        field === 'is_published'
          ? (nextVal ? 'Ranking published to students.' : 'Ranking unpublished (hidden from students).')
          : (nextVal ? 'Ranking opened.' : 'Ranking closed.'),
        'success'
      );
      redraw();
    } catch (err) {
      toast((err && err.message) || String(err), 'error');
    }
  }

  function deleteGroup(groupId) {
    var g = S.groups.find(function (x) { return x.id === groupId; });
    if (!g) return;
    showConfirmDialog({
      title: 'Delete Ranking Group?',
      message: 'Delete "' + g.title + '"? Student exam results are NOT deleted.',
      confirmText: 'Delete',
      danger: true,
      onConfirm: async function () {
        try {
          var r = await sb().from('ranking_groups').delete().eq('id', groupId);
          if (r.error) throw r.error;
          if (S.selectedGroupId === groupId) S.selectedGroupId = '';
          toast('Ranking group deleted.', 'info');
          await loadGroupsAndExams(true);
        } catch (err) {
          toast((err && err.message) || String(err), 'error');
        }
      }
    });
  }

  /* ---------- Institute & District Manager Actions ---------- */
  function setInstEdit(studentId, field, value) {
    if (!S.instEdits[studentId]) {
      var orig = S.instStudents.find(function (x) { return x.id === studentId; }) || {};
      S.instEdits[studentId] = { institute: orig.institute || '', district: orig.district || '' };
    }
    S.instEdits[studentId][field] = value;
  }

  function filteredInstStudents() {
    var q = S.instSearch.toLowerCase().trim();
    return S.instStudents.filter(function (s) {
      if (S.instBatchFilter && s.batch !== S.instBatchFilter) return false;
      if (!q) return true;
      return String(s.name || '').toLowerCase().includes(q) ||
        String(s.id || '').toLowerCase().includes(q) ||
        String(s.institute || '').toLowerCase().includes(q) ||
        String(s.district || '').toLowerCase().includes(q);
    });
  }

  function toggleInstSelect(studentId, checked) {
    if (checked) S.instSelected[studentId] = true;
    else delete S.instSelected[studentId];
  }

  function toggleInstSelectAll(checked) {
    filteredInstStudents().forEach(function (s) {
      if (checked) S.instSelected[s.id] = true;
      else delete S.instSelected[s.id];
    });
    redraw();
  }

  async function bulkApplyInst() {
    var instVal = ($('rk-bulk-inst') && $('rk-bulk-inst').value || '').trim();
    var distVal = ($('rk-bulk-dist') && $('rk-bulk-dist').value || '').trim();
    var targetIds = Object.keys(S.instSelected).filter(function (k) { return S.instSelected[k]; });
    if (!targetIds.length) {
      toast('Select at least one student checkbox first.', 'error');
      return;
    }
    if (!instVal && !distVal) {
      toast('Enter an Institute or District to apply.', 'error');
      return;
    }
    var updates = targetIds.map(function (id) {
      var u = { id: id };
      if (instVal) u.institute = instVal;
      if (distVal) u.district = distVal;
      return u;
    });
    await saveInstUpdates(updates);
    S.instSelected = {};
  }

  async function saveSingleInst(studentId) {
    var orig = S.instStudents.find(function (x) { return x.id === studentId; }) || {};
    var ed = S.instEdits[studentId] || { institute: orig.institute || '', district: orig.district || '' };
    await saveInstUpdates([{ id: studentId, institute: ed.institute, district: ed.district }]);
  }

  async function saveAllDirtyInst() {
    var keys = Object.keys(S.instEdits);
    if (!keys.length) { toast('No unsaved changes.', 'info'); return; }
    var updates = keys.map(function (id) {
      return { id: id, institute: S.instEdits[id].institute, district: S.instEdits[id].district };
    });
    await saveInstUpdates(updates);
  }

  async function saveInstUpdates(updates) {
    try {
      var r = await resilient(function () { return sb().rpc('admin_update_student_meta', { p_updates: updates }); }, 2);
      if (r.error) throw r.error;
      toast('Updated ' + (r.data || updates.length) + ' student record(s).', 'success');
      await loadInstituteStudents();
    } catch (err) {
      toast((err && err.message) || String(err), 'error');
    }
  }

  /* ---------- UI Renderers ---------- */
  function setupBanner() {
    return '<div class="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-sm font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
      '<span>Ranking database tables are not installed yet. Run <code class="font-mono bg-white px-1.5 py-0.5 rounded">public/portal/sql/ranking-system.sql</code> in Supabase &rarr; SQL Editor, then click Reload. Meanwhile you can test the <strong>Sample 30-Student Preview</strong>!</span>' +
      '<div class="flex gap-2 shrink-0">' +
        '<button type="button" onclick="rkAdmin.openSample()" class="' + BTN_PRIMARY + '">Preview 30-Student Sample</button>' +
        '<button type="button" onclick="rkAdmin.reload()" class="' + BTN_OUTLINE + '">Reload</button>' +
      '</div></div>';
  }

  function renderTabsHeader() {
    function tabBtn(id, label, icon) {
      var active = S.tab === id;
      return '<button type="button" onclick="rkAdmin.setTab(\'' + id + '\')" class="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition ' +
        (active ? 'bg-[#FFC907] text-[#0B1F3F] shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50') + '">' +
        '<i data-lucide="' + icon + '" class="w-4 h-4"></i><span>' + label + '</span></button>';
    }
    return '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">' +
      '<div>' +
        '<h1 class="text-2xl font-extrabold text-slate-900">Exam Rankings &amp; Groups</h1>' +
        '<p class="text-sm text-slate-500 mt-0.5">Combine MCQ &amp; PDF exam sittings, manage student institutes, and export branded PDF / WhatsApp PNG sheets.</p>' +
      '</div>' +
      '<button type="button" onclick="rkAdmin.openGroupModal()" class="self-start flex items-center gap-2 ' + BTN_PRIMARY + '">' +
        '<i data-lucide="plus" class="w-4 h-4"></i><span>New Ranking Group</span>' +
      '</button>' +
    '</div>' +
    '<div class="flex flex-wrap gap-2">' +
      tabBtn('groups', 'Ranking Groups', 'layers') +
      tabBtn('board', 'Ranking Board & Export', 'trophy') +
      tabBtn('institutes', 'Student Institutes', 'building-2') +
    '</div>';
  }

  function renderGroupsTab() {
    if (S.loading) return '<div class="py-16 text-center text-slate-400 text-sm">Loading ranking groups\u2026</div>';
    if (S.error) return '<div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">' + esc(S.error) + '</div>';

    if (!S.groups.length) {
      return '<div class="' + CARD + ' p-10 text-center space-y-3">' +
        '<div class="w-12 h-12 mx-auto rounded-2xl bg-[#FFF9DB] text-[#0A8F5B] flex items-center justify-center"><i data-lucide="trophy" class="w-6 h-6"></i></div>' +
        '<h3 class="text-lg font-extrabold text-slate-900">No Ranking Groups Yet</h3>' +
        '<p class="text-sm text-slate-500 max-w-md mx-auto">Create a Ranking Group to combine multiple sittings of an exam across different dates/institutes or blend MCQ + PDF papers with custom weights.</p>' +
        '<div class="flex flex-wrap justify-center gap-2.5 pt-2">' +
          '<button type="button" onclick="rkAdmin.openGroupModal()" class="' + BTN_PRIMARY + '">+ Create First Ranking Group</button>' +
          '<button type="button" onclick="rkAdmin.openSample()" class="' + BTN_OUTLINE + '">Preview 30-Student Sample</button>' +
        '</div>' +
      '</div>';
    }

    var combineLabels = {
      best_sitting: 'Deduplicated Sittings',
      sum: 'Sum of Marks',
      average: 'Average %',
      weighted: 'Weighted %'
    };
    var attemptLabels = { best: 'Best Attempt', first: 'First Attempt', latest: 'Latest Attempt' };

    return '<div class="grid gap-4 lg:grid-cols-2">' + S.groups.map(function (g) {
      var exs = S.groupExams[g.id] || [];
      return '<div class="' + CARD + ' p-5 space-y-3.5">' +
        '<div class="flex items-start justify-between gap-3">' +
          '<div class="min-w-0">' +
            '<h3 class="font-extrabold text-slate-900 text-base truncate">' + esc(g.title) + '</h3>' +
            (g.description ? '<p class="text-xs text-slate-500 mt-0.5">' + esc(g.description) + '</p>' : '') +
          '</div>' +
          '<div class="flex items-center gap-1.5 shrink-0">' +
            '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ' + (g.is_open ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600') + '">' + (g.is_open ? 'Open' : 'Closed') + '</span>' +
            '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ' + (g.is_published ? 'bg-[#FFF9DB] text-[#0A8F5B] border border-[#F3DE8A]' : 'bg-slate-100 text-slate-500') + '">' + (g.is_published ? 'Published' : 'Hidden') + '</span>' +
          '</div>' +
        '</div>' +

        '<div class="flex flex-wrap gap-1.5 text-[11px] font-bold">' +
          '<span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">' + exs.length + ' Exam(s)</span>' +
          '<span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">' + esc(combineLabels[g.combine_mode] || g.combine_mode) + '</span>' +
          '<span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">' + esc(attemptLabels[g.attempt_strategy] || g.attempt_strategy) + '</span>' +
          '<span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">' + (g.top_n ? 'Top ' + g.top_n : 'All Students') + '</span>' +
          (g.tie_breaker_time ? '<span class="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700">Time Tie-Breaker</span>' : '') +
        '</div>' +

        (exs.length ? '<div class="text-xs text-slate-600 bg-slate-50 rounded-xl p-2.5 space-y-1">' +
          exs.map(function (ge) {
            return '<div class="flex items-center justify-between gap-2"><span class="truncate"><strong class="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 mr-1">' + esc(ge.exam_type) + '</strong> ' + esc(ge.exam_title || ge.exam_id) + '</span>' +
              (g.combine_mode === 'weighted' ? '<span class="font-mono font-bold text-[#0A8F5B] shrink-0">' + esc(ge.weight) + '%</span>' : '') + '</div>';
          }).join('') +
        '</div>' : '') +

        '<div class="flex flex-wrap gap-2 pt-1">' +
          '<button type="button" onclick="rkAdmin.viewGroupBoard(\'' + esc(g.id) + '\')" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#FFC907] hover:bg-[#E5B000] text-[#0B1F3F]">View Ranking &amp; Export</button>' +
          '<button type="button" onclick="rkAdmin.toggleFlag(\'' + esc(g.id) + '\',\'is_published\')" class="' + BTN_OUTLINE + '">' + (g.is_published ? 'Unpublish' : 'Publish to Students') + '</button>' +
          '<button type="button" onclick="rkAdmin.toggleFlag(\'' + esc(g.id) + '\',\'is_open\')" class="' + BTN_OUTLINE + '">' + (g.is_open ? 'Close' : 'Open') + '</button>' +
          '<button type="button" onclick="rkAdmin.openGroupModal(\'' + esc(g.id) + '\')" class="' + BTN_OUTLINE + '">Edit</button>' +
          '<button type="button" onclick="rkAdmin.deleteGroup(\'' + esc(g.id) + '\')" class="px-3 py-2 rounded-xl text-xs font-bold border border-rose-200 text-rose-600 hover:bg-rose-50">Delete</button>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  function buildExportPayload(rowsForExport) {
    var bd = S.boardData || {};
    var g = bd.group || {};
    var parts = [];
    if (S.filterInstitute) parts.push(S.filterInstitute);
    if (S.filterBatch) parts.push(S.filterBatch);
    if (S.filterDistrict) parts.push(S.filterDistrict);

    var showInst = S.exportRespectVisibility && g.show_institute === false ? false : true;
    var showMarks = S.exportRespectVisibility && g.show_marks === false ? false : true;
    var list = rowsForExport;
    if (S.exportRespectVisibility && g.top_n && list.length > g.top_n) {
      list = list.slice(0, g.top_n);
    }

    return {
      title: bd.title || 'Exam Ranking',
      dateLabel: bd.dateLabel || '',
      filterSummary: parts.join(' \u2022 '),
      totalParticipants: bd.total_participants != null ? bd.total_participants : rowsForExport.length,
      showInstitute: showInst,
      showMarks: showMarks,
      rows: list
    };
  }

  function renderPodiumHtml(top3) {
    if (!top3 || !top3.length) return '';
    var ordered = [];
    if (top3[1]) ordered.push({ r: top3[1], medal: '2nd', ring: 'border-slate-300', badge: 'bg-slate-200 text-slate-800', lift: '' });
    if (top3[0]) ordered.push({ r: top3[0], medal: '1st', ring: 'border-[#FFC907] ring-2 ring-[#FDF0B8]', badge: 'bg-[#FFC907] text-[#0B1F3F]', lift: 'md:-translate-y-1.5' });
    if (top3[2]) ordered.push({ r: top3[2], medal: '3rd', ring: 'border-amber-300', badge: 'bg-amber-100 text-amber-900', lift: '' });

    return '<div class="grid grid-cols-1 md:grid-cols-3 gap-4">' + ordered.map(function (item) {
      var r = item.r;
      return '<div class="bg-white rounded-2xl border-2 ' + item.ring + ' p-4 shadow-sm ' + item.lift + '">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold ' + item.badge + '">#' + esc(r.rank) + ' \u2022 ' + item.medal + ' Place</span>' +
          '<span class="text-lg font-extrabold text-[#0A8F5B]">' + esc(fmtPct(r.percentage)) + '</span>' +
        '</div>' +
        '<div class="mt-3 font-extrabold text-slate-900 text-base break-words">' + esc(r.name) + '</div>' +
        '<div class="text-xs text-slate-500 mt-0.5">' + esc(r.institute || r.batch || '\u2014') + (r.district ? ' \u00b7 ' + esc(r.district) : '') + '</div>' +
        '<div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">' +
          '<span class="text-slate-500">Marks: <strong class="text-[#0A8F5B]">' + esc(fmtMarks(r.score, r.total_marks)) + '</strong></span>' +
          '<span class="text-slate-400 font-mono">' + esc(mmss(r.time_taken_sec)) + '</span>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  function renderBoardTab() {
    var st = getState();
    var mcqPapers = (st && st.data && st.data.papers) || [];

    var sourceSelectHtml = '';
    if (S.boardSource === 'group') {
      sourceSelectHtml = '<select onchange="rkAdmin.setSourceId(\'group\',this.value)" class="' + INP + '">' +
        (S.groups.length
          ? S.groups.map(function (g) { return '<option value="' + esc(g.id) + '"' + (S.selectedGroupId === g.id ? ' selected' : '') + '>' + esc(g.title) + '</option>'; }).join('')
          : '<option value="">No Ranking Groups yet</option>') +
      '</select>';
    } else if (S.boardSource === 'mcq') {
      sourceSelectHtml = '<select onchange="rkAdmin.setSourceId(\'mcq\',this.value)" class="' + INP + '">' +
        (mcqPapers.length
          ? mcqPapers.map(function (p) { return '<option value="' + esc(p.id) + '"' + (S.selectedMcqId === p.id ? ' selected' : '') + '>' + esc(p.title) + '</option>'; }).join('')
          : '<option value="">No MCQ Papers</option>') +
      '</select>';
    } else if (S.boardSource === 'pdf') {
      sourceSelectHtml = '<select onchange="rkAdmin.setSourceId(\'pdf\',this.value)" class="' + INP + '">' +
        (S.pdfExams.length
          ? S.pdfExams.map(function (pe) { return '<option value="' + esc(pe.id) + '"' + (S.selectedPdfId === pe.id ? ' selected' : '') + '>' + esc(pe.title) + '</option>'; }).join('')
          : '<option value="">No PDF Exams</option>') +
      '</select>';
    } else {
      sourceSelectHtml = '<div class="px-3.5 py-2.5 rounded-xl bg-[#FFF9DB] border border-[#F3DE8A] text-xs font-bold text-[#0B1F3F]">Sample Preview Mode (30 Students \u2022 3 Institutes)</div>';
    }

    var bd = S.boardData;
    var filters = (bd && bd.filters) || { institutes: [], batches: [], districts: [] };
    var allRows = (bd && bd.rows) || [];
    var q = S.searchQuery.toLowerCase().trim();
    var searched = allRows.filter(function (r) {
      if (!q) return true;
      return String(r.name || '').toLowerCase().includes(q) ||
        String(r.student_id || '').toLowerCase().includes(q) ||
        String(r.institute || '').toLowerCase().includes(q);
    });

    var totalPages = Math.max(1, Math.ceil(searched.length / PAGE_SIZE));
    if (S.page > totalPages) S.page = totalPages;
    var pageRows = searched.slice((S.page - 1) * PAGE_SIZE, S.page * PAGE_SIZE);

    return '<div class="space-y-5">' +
      // Controls & Source Switcher
      '<div class="' + CARD + ' p-4 sm:p-5 space-y-4">' +
        '<div class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">' +
          '<div>' +
            '<label class="' + LAB + '">Ranking Source</label>' +
            '<select onchange="rkAdmin.setBoardSource(this.value)" class="' + INP + '">' +
              '<option value="group"' + (S.boardSource === 'group' ? ' selected' : '') + '>Ranking Group (Combined)</option>' +
              '<option value="mcq"' + (S.boardSource === 'mcq' ? ' selected' : '') + '>Single MCQ Exam</option>' +
              '<option value="pdf"' + (S.boardSource === 'pdf' ? ' selected' : '') + '>Single PDF MCQ Exam</option>' +
              '<option value="sample"' + (S.boardSource === 'sample' ? ' selected' : '') + '>Sample 30-Student Preview</option>' +
            '</select>' +
          '</div>' +
          '<div class="md:col-span-2">' +
            '<label class="' + LAB + '">Select Exam / Group</label>' +
            sourceSelectHtml +
          '</div>' +
        '</div>' +

        // Filters
        '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">' +
          '<div>' +
            '<label class="' + LAB + '">Search Name / ID</label>' +
            '<input type="text" value="' + esc(S.searchQuery) + '" oninput="rkAdmin.setSearch(this.value)" placeholder="Search student\u2026" class="' + INP + '" />' +
          '</div>' +
          '<div>' +
            '<label class="' + LAB + '">Institute</label>' +
            '<select onchange="rkAdmin.setFilter(\'filterInstitute\',this.value)" class="' + INP + '">' +
              '<option value="">All Institutes</option>' +
              (filters.institutes || []).map(function (i) { return '<option value="' + esc(i) + '"' + (S.filterInstitute === i ? ' selected' : '') + '>' + esc(i) + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div>' +
            '<label class="' + LAB + '">Batch</label>' +
            '<select onchange="rkAdmin.setFilter(\'filterBatch\',this.value)" class="' + INP + '">' +
              '<option value="">All Batches</option>' +
              (filters.batches || []).map(function (b) { return '<option value="' + esc(b) + '"' + (S.filterBatch === b ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div>' +
            '<label class="' + LAB + '">District</label>' +
            '<select onchange="rkAdmin.setFilter(\'filterDistrict\',this.value)" class="' + INP + '">' +
              '<option value="">All Districts</option>' +
              (filters.districts || []).map(function (d) { return '<option value="' + esc(d) + '"' + (S.filterDistrict === d ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div class="grid grid-cols-2 gap-1.5">' +
            '<div><label class="' + LAB + '">From</label><input type="date" value="' + esc(S.filterDateFrom) + '" onchange="rkAdmin.setFilter(\'filterDateFrom\',this.value)" class="' + INP + ' px-2" /></div>' +
            '<div><label class="' + LAB + '">To</label><input type="date" value="' + esc(S.filterDateTo) + '" onchange="rkAdmin.setFilter(\'filterDateTo\',this.value)" class="' + INP + ' px-2" /></div>' +
          '</div>' +
        '</div>' +

        // Single-exam options + Export buttons
        '<div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">' +
          '<div class="flex flex-wrap items-center gap-3 text-xs">' +
            (S.boardSource === 'mcq' || S.boardSource === 'pdf'
              ? '<select onchange="rkAdmin.setSingleOpt(\'strategy\',this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 font-semibold bg-white">' +
                  '<option value="best"' + (S.singleStrategy === 'best' ? ' selected' : '') + '>Attempt: Best</option>' +
                  '<option value="first"' + (S.singleStrategy === 'first' ? ' selected' : '') + '>Attempt: First</option>' +
                  '<option value="latest"' + (S.singleStrategy === 'latest' ? ' selected' : '') + '>Attempt: Latest</option>' +
                '</select>' +
                '<label class="flex items-center gap-1.5 font-semibold text-slate-600"><input type="checkbox" ' + (S.singleTieBreaker ? 'checked' : '') + ' onchange="rkAdmin.setSingleOpt(\'tie\',this.checked)" class="accent-[#0A8F5B]" /> Less time ranks higher</label>'
              : '<label class="flex items-center gap-1.5 font-semibold text-slate-600"><input type="checkbox" ' + (S.exportRespectVisibility ? 'checked' : '') + ' onchange="rkAdmin.setExportVis(this.checked)" class="accent-[#0A8F5B]" /> Apply Group Top-N &amp; Hide/Show settings to PDF/PNG</label>') +
          '</div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" onclick="rkAdmin.resetFilters()" class="' + BTN_OUTLINE + '">Reset Filters</button>' +
            '<button type="button" onclick="rkAdmin.exportPDF()" ' + (!searched.length ? 'disabled' : '') + ' class="flex items-center gap-2 ' + BTN_PRIMARY + ' disabled:opacity-40"><i data-lucide="file-down" class="w-4 h-4"></i><span>Download Ranking PDF</span></button>' +
            '<button type="button" onclick="rkAdmin.exportPNG()" ' + (!searched.length ? 'disabled' : '') + ' class="flex items-center gap-2 ' + BTN_GREEN + ' disabled:opacity-40"><i data-lucide="image" class="w-4 h-4"></i><span>Download as Image (PNG)</span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      (S.boardLoading
        ? '<div class="py-16 text-center text-slate-400 text-sm">Calculating ranking\u2026</div>'
        : !bd
          ? '<div class="' + CARD + ' p-10 text-center text-slate-400 text-sm">Select a Ranking Group, Exam, or Sample Preview above.</div>'
          : !searched.length
            ? '<div class="' + CARD + ' p-10 text-center text-slate-400 text-sm">No ranked student results match the selected filters.</div>'
            : '<div class="space-y-5">' +
                '<div class="flex items-center justify-between text-xs font-bold text-slate-500 px-1">' +
                  '<span>' + esc(bd.title) + ' \u2022 Showing ' + searched.length + ' of ' + (bd.total_participants || searched.length) + ' student(s)</span>' +
                  '<span>Page ' + S.page + ' of ' + totalPages + '</span>' +
                '</div>' +
                renderPodiumHtml(searched.slice(0, 3)) +
                '<div class="' + CARD + ' overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-left border-collapse min-w-[640px]">' +
                  '<thead><tr class="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">' +
                    '<th class="py-3.5 px-4 w-20 text-center">Rank</th><th class="py-3.5 px-4">Student Name</th><th class="py-3.5 px-4">Institute / Batch</th><th class="py-3.5 px-4 text-right">Marks</th><th class="py-3.5 px-4 text-right">%</th><th class="py-3.5 px-4 text-right">Time</th>' +
                  '</tr></thead>' +
                  '<tbody class="divide-y divide-slate-100 text-sm">' +
                    pageRows.map(function (r) {
                      var rk = Number(r.rank || 0);
                      var badgeCls = rk === 1 ? 'bg-[#FFC907] text-[#0B1F3F]' : rk === 2 ? 'bg-slate-200 text-slate-800' : rk === 3 ? 'bg-amber-200 text-amber-900' : 'bg-[#FFF9DB] text-[#0B1F3F] border border-[#F3DE8A]';
                      return '<tr class="hover:bg-[#FFF9DB]/60">' +
                        '<td class="py-3 px-4 text-center"><span class="inline-flex items-center justify-center w-8 h-8 rounded-full font-extrabold text-xs ' + badgeCls + '">' + esc(r.rank) + '</span></td>' +
                        '<td class="py-3 px-4"><div class="font-bold text-slate-900">' + esc(r.name) + '</div><div class="text-[11px] text-slate-400 font-mono">' + esc(r.student_id || '') + (r.attempts_count > 1 ? ' \u00b7 ' + r.attempts_count + ' attempts' : '') + '</div></td>' +
                        '<td class="py-3 px-4 text-xs"><div class="font-semibold text-slate-700">' + esc(r.institute || '\u2014') + '</div><div class="text-slate-400">' + esc([r.batch, r.district].filter(Boolean).join(' \u00b7 ')) + '</div></td>' +
                        '<td class="py-3 px-4 text-right font-extrabold text-[#0A8F5B]">' + esc(fmtMarks(r.score, r.total_marks)) + '</td>' +
                        '<td class="py-3 px-4 text-right font-extrabold text-slate-900">' + esc(fmtPct(r.percentage)) + '</td>' +
                        '<td class="py-3 px-4 text-right font-mono text-xs text-slate-500">' + esc(mmss(r.time_taken_sec)) + '</td>' +
                      '</tr>';
                    }).join('') +
                  '</tbody></table></div></div>' +
                (totalPages > 1
                  ? '<div class="flex items-center justify-between gap-2">' +
                      '<button type="button" onclick="rkAdmin.setPage(' + (S.page - 1) + ')" ' + (S.page <= 1 ? 'disabled' : '') + ' class="' + BTN_OUTLINE + ' disabled:opacity-40">\u2190 Previous</button>' +
                      '<span class="text-xs font-bold text-slate-500">Page ' + S.page + ' of ' + totalPages + '</span>' +
                      '<button type="button" onclick="rkAdmin.setPage(' + (S.page + 1) + ')" ' + (S.page >= totalPages ? 'disabled' : '') + ' class="' + BTN_OUTLINE + ' disabled:opacity-40">Next \u2192</button>' +
                    '</div>'
                  : '') +
              '</div>') +
    '</div>';
  }

  function renderInstitutesTab() {
    if (S.instLoading) return '<div class="py-16 text-center text-slate-400 text-sm">Loading students\u2026</div>';
    var list = filteredInstStudents();
    var batches = [];
    S.instStudents.forEach(function (s) { if (s.batch && batches.indexOf(s.batch) === -1) batches.push(s.batch); });
    var dirtyCount = Object.keys(S.instEdits).length;
    var selectedCount = Object.keys(S.instSelected).filter(function (k) { return S.instSelected[k]; }).length;

    return '<div class="space-y-4">' +
      '<div class="' + CARD + ' p-4 space-y-3">' +
        '<div class="flex flex-col sm:flex-row gap-3">' +
          '<input type="text" value="' + esc(S.instSearch) + '" oninput="rkAdmin.setInstSearch(this.value)" placeholder="Search student name, ID, institute, or district\u2026" class="' + INP + ' flex-1" />' +
          '<select onchange="rkAdmin.setInstBatch(this.value)" class="' + INP + ' sm:w-48">' +
            '<option value="">All Batches</option>' +
            batches.map(function (b) { return '<option value="' + esc(b) + '"' + (S.instBatchFilter === b ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') +
          '</select>' +
          (dirtyCount ? '<button type="button" onclick="rkAdmin.saveAllInst()" class="' + BTN_PRIMARY + ' shrink-0">Save ' + dirtyCount + ' Change(s)</button>' : '') +
        '</div>' +

        '<div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">' +
          '<span class="text-xs font-bold text-slate-500">Bulk assign (' + selectedCount + ' selected):</span>' +
          '<input id="rk-bulk-inst" type="text" placeholder="Institute name (e.g. Rotary Hall - Kandy)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs flex-1 min-w-[200px]" />' +
          '<input id="rk-bulk-dist" type="text" placeholder="District (e.g. Kandy)" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs w-40" />' +
          '<button type="button" onclick="rkAdmin.bulkApplyInst()" class="' + BTN_GREEN + ' py-1.5 px-3 text-xs">Apply to Selected</button>' +
        '</div>' +
      '</div>' +

      '<div class="' + CARD + ' overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-left border-collapse min-w-[680px]">' +
        '<thead><tr class="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">' +
          '<th class="py-3 px-4 w-10"><input type="checkbox" onchange="rkAdmin.toggleSelectAllInst(this.checked)" class="accent-[#0A8F5B]" /></th>' +
          '<th class="py-3 px-4">Student</th><th class="py-3 px-4">Batch</th><th class="py-3 px-4">Institute</th><th class="py-3 px-4">District</th><th class="py-3 px-4 text-right">Save</th>' +
        '</tr></thead>' +
        '<tbody class="divide-y divide-slate-100 text-sm">' +
          (list.length ? list.map(function (s) {
            var ed = S.instEdits[s.id] || { institute: s.institute || '', district: s.district || '' };
            var isDirty = !!S.instEdits[s.id];
            return '<tr>' +
              '<td class="py-2.5 px-4"><input type="checkbox" ' + (S.instSelected[s.id] ? 'checked' : '') + ' onchange="rkAdmin.toggleSelectInst(\'' + esc(s.id) + '\',this.checked)" class="accent-[#0A8F5B]" /></td>' +
              '<td class="py-2.5 px-4"><div class="font-bold text-slate-900">' + esc(s.name) + '</div><div class="text-[11px] text-slate-400 font-mono">' + esc(s.id) + '</div></td>' +
              '<td class="py-2.5 px-4 text-xs text-slate-600">' + esc(s.batch) + '</td>' +
              '<td class="py-2.5 px-4"><input type="text" value="' + esc(ed.institute) + '" oninput="rkAdmin.setInstEdit(\'' + esc(s.id) + '\',\'institute\',this.value)" placeholder="Institute / Class" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" /></td>' +
              '<td class="py-2.5 px-4"><input type="text" value="' + esc(ed.district) + '" oninput="rkAdmin.setInstEdit(\'' + esc(s.id) + '\',\'district\',this.value)" placeholder="District" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" /></td>' +
              '<td class="py-2.5 px-4 text-right"><button type="button" onclick="rkAdmin.saveSingleInst(\'' + esc(s.id) + '\')" class="px-3 py-1.5 rounded-lg text-xs font-bold ' + (isDirty ? 'bg-[#FFC907] text-[#0B1F3F]' : 'border border-slate-200 text-slate-600 hover:bg-slate-50') + '">Save</button></td>' +
            '</tr>';
          }).join('') : '<tr><td colspan="6" class="py-10 text-center text-slate-400">No students found.</td></tr>') +
        '</tbody></table></div></div>' +
    '</div>';
  }

  function renderAdminRankingsPage() {
    if (!isAdmin()) return '<div class="p-6 rounded-2xl bg-white border text-rose-700">Admin access required.</div>';
    if (!S.loaded && !S.loading) loadGroupsAndExams();

    var body = '';
    if (S.tab === 'groups') body = renderGroupsTab();
    else if (S.tab === 'board') body = renderBoardTab();
    else body = renderInstitutesTab();

    return '<div class="space-y-6">' +
      renderTabsHeader() +
      (S.setupMissing ? setupBanner() : '') +
      body +
    '</div>';
  }

  /* ---------- Hook into existing portal router without modifying working routes ---------- */
  var oldGetNav = window.getNavItems;
  window.getNavItems = function () {
    var items = oldGetNav ? oldGetNav() : [];
    if (isAdmin() && !items.some(function (x) { return x.id === 'rankings'; })) {
      var resIdx = items.findIndex(function (x) { return x.id === 'results'; });
      var navItem = { id: 'rankings', label: 'Rankings', icon: 'trophy' };
      if (resIdx >= 0) items.splice(resIdx + 1, 0, navItem);
      else items.push(navItem);
    }
    return items;
  };

  var oldNavigate = window.navigate;
  window.navigate = function (route) {
    if (isAdmin() && route === 'rankings') {
      var st = getState();
      st.activeRoute = 'rankings';
      st.mobileSidebarOpen = false;
      st.profileMenuOpen = false;
      if (!S.loaded && !S.loading) loadGroupsAndExams();
      else if (S.tab === 'board' && !S.boardData && !S.boardLoading) loadBoard();
      else if (S.tab === 'institutes' && !S.instStudents.length && !S.instLoading) loadInstituteStudents();
      else redraw();
      return;
    }
    return oldNavigate.apply(this, arguments);
  };

  var oldRender = window.render;
  window.render = function () {
    var st = getState();
    if (isAdmin() && st && st.currentUser && st.activeRoute === 'rankings') {
      var root = $('app');
      if (root && typeof window.renderAppShell === 'function') {
        root.innerHTML = window.renderAppShell(renderAdminRankingsPage());
        if (window.lucide) lucide.createIcons();
        window.dispatchEvent(new CustomEvent('classpro-rendered', { detail: { route: 'rankings' } }));
        return;
      }
    }
    return oldRender.apply(this, arguments);
  };

  /* ---------- Public Controller ---------- */
  window.rkAdmin = {
    reload: function () { S.loaded = false; loadGroupsAndExams(); },
    setTab: function (tab) {
      S.tab = tab;
      if (tab === 'board' && !S.boardData && !S.boardLoading) { loadBoard(); return; }
      if (tab === 'institutes' && !S.instStudents.length && !S.instLoading) { loadInstituteStudents(); return; }
      redraw();
    },
    openGroupModal: openGroupModal,
    saveGroup: saveGroup,
    toggleFlag: toggleGroupFlag,
    deleteGroup: deleteGroup,
    viewGroupBoard: function (gid) {
      S.tab = 'board';
      S.boardSource = 'group';
      S.selectedGroupId = gid;
      loadBoard();
    },
    openSample: function () {
      S.tab = 'board';
      S.boardSource = 'sample';
      loadBoard();
    },
    setBoardSource: function (src) {
      S.boardSource = src;
      loadBoard();
    },
    setSourceId: function (kind, val) {
      if (kind === 'group') S.selectedGroupId = val;
      else if (kind === 'mcq') S.selectedMcqId = val;
      else if (kind === 'pdf') S.selectedPdfId = val;
      loadBoard();
    },
    setFilter: function (key, val) {
      S[key] = val;
      loadBoard();
    },
    resetFilters: function () {
      S.filterInstitute = '';
      S.filterBatch = '';
      S.filterDistrict = '';
      S.filterDateFrom = '';
      S.filterDateTo = '';
      S.searchQuery = '';
      loadBoard();
    },
    setSearch: function (val) {
      S.searchQuery = val;
      S.page = 1;
      redraw();
      var el = document.querySelector('input[oninput*="rkAdmin.setSearch"]');
      if (el) { el.focus(); el.setSelectionRange(val.length, val.length); }
    },
    setPage: function (p) {
      S.page = Math.max(1, p);
      redraw();
    },
    setSingleOpt: function (k, v) {
      if (k === 'strategy') S.singleStrategy = v;
      if (k === 'tie') S.singleTieBreaker = !!v;
      loadBoard();
    },
    setExportVis: function (v) {
      S.exportRespectVisibility = !!v;
    },
    exportPDF: function () {
      if (!window.RankingExporter || !S.boardData) return;
      var q = S.searchQuery.toLowerCase().trim();
      var rows = (S.boardData.rows || []).filter(function (r) {
        if (!q) return true;
        return String(r.name || '').toLowerCase().includes(q) || String(r.student_id || '').toLowerCase().includes(q) || String(r.institute || '').toLowerCase().includes(q);
      });
      window.RankingExporter.downloadPDF(buildExportPayload(rows));
    },
    exportPNG: function () {
      if (!window.RankingExporter || !S.boardData) return;
      var q = S.searchQuery.toLowerCase().trim();
      var rows = (S.boardData.rows || []).filter(function (r) {
        if (!q) return true;
        return String(r.name || '').toLowerCase().includes(q) || String(r.student_id || '').toLowerCase().includes(q) || String(r.institute || '').toLowerCase().includes(q);
      });
      window.RankingExporter.downloadPNG(buildExportPayload(rows));
    },
    setInstSearch: function (val) {
      S.instSearch = val;
      redraw();
      var el = document.querySelector('input[oninput*="rkAdmin.setInstSearch"]');
      if (el) { el.focus(); el.setSelectionRange(val.length, val.length); }
    },
    setInstBatch: function (val) { S.instBatchFilter = val; redraw(); },
    setInstEdit: setInstEdit,
    toggleSelectInst: toggleInstSelect,
    toggleSelectAllInst: toggleInstSelectAll,
    bulkApplyInst: bulkApplyInst,
    saveSingleInst: saveSingleInst,
    saveAllInst: saveAllDirtyInst
  };
})();
