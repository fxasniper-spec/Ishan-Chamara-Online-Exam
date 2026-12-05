/* =====================================================================
   CLASSPRO - RANKING SYSTEM | STUDENT SIDE
   - Displays ONLY published ranking groups (enforced by RLS & RPC)
   - Shows personal rank highlight card ("Your rank: 12 / 340")
   - Top 3 Gold/Silver/Bronze Podium + Clean Responsive Table + Search + Pagination
   - Respects admin visibility flags (show_marks, show_institute, top_n, is_open)
   ===================================================================== */
(function () {
  'use strict';

  var PAGE_SIZE = 20;

  function sb() { return window.__classproSb; }
  function getState() { return window.__classproGetState ? window.__classproGetState() : (typeof state !== 'undefined' ? state : null); }
  function isStudent() { var st = getState(); return !!(st && st.currentUser && st.currentUser.role === 'student'); }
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
  function fmtMarks(score, total) {
    if (score == null) return '\u2014';
    var s = Number(score), t = Number(total);
    var sStr = Number.isInteger(s) ? String(s) : s.toFixed(1);
    if (!t || isNaN(t)) return sStr;
    var tStr = Number.isInteger(t) ? String(t) : t.toFixed(1);
    return sStr + ' / ' + tStr;
  }
  function fmtPct(pct) {
    if (pct == null) return '\u2014';
    var p = Number(pct);
    if (isNaN(p)) return '\u2014';
    return (Number.isInteger(p) ? String(p) : p.toFixed(1)) + '%';
  }

  var CARD = 'bg-white rounded-2xl border border-slate-200/80 shadow-sm';
  var INP = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#FFC907] bg-white';

  var S = {
    loaded: false,
    loading: false,
    missing: false,
    error: '',
    groups: [],
    selectedGroupId: '',
    boardLoading: false,
    board: null, // { group, total_participants, rows, my_entry, filters }
    filterInstitute: '',
    filterDistrict: '',
    search: '',
    page: 1
  };

  function redraw() {
    var st = getState();
    if (st && st.activeRoute === 'rankings' && typeof window.render === 'function') {
      window.render();
    }
  }

  async function loadGroups() {
    S.loading = true;
    S.error = '';
    try {
      var r = await resilient(function () { return sb().rpc('get_student_published_rankings'); }, 2);
      if (r.error) {
        var msg = r.error.message || '';
        if (/could not find the function|does not exist|schema cache/i.test(msg)) {
          S.missing = true;
          S.groups = [];
        } else {
          throw r.error;
        }
      } else {
        S.missing = false;
        S.groups = Array.isArray(r.data) ? r.data : [];
        if (S.groups.length && !S.groups.some(function (g) { return g.id === S.selectedGroupId; })) {
          S.selectedGroupId = S.groups[0].id;
        }
      }
    } catch (err) {
      S.error = (err && err.message) || String(err);
    } finally {
      S.loading = false;
      S.loaded = true;
    }

    if (S.selectedGroupId && !S.missing) {
      await loadBoard();
    } else {
      redraw();
    }
  }

  async function loadBoard() {
    if (!S.selectedGroupId) {
      S.board = null;
      redraw();
      return;
    }
    S.boardLoading = true;
    redraw();
    try {
      var r = await resilient(function () {
        return sb().rpc('get_ranking_group_board', {
          p_group_id: S.selectedGroupId,
          p_institute: S.filterInstitute || null,
          p_batch: null,
          p_district: S.filterDistrict || null,
          p_date_from: null,
          p_date_to: null
        });
      }, 2);
      if (r.error) throw r.error;
      S.board = r.data;
      S.page = 1;
    } catch (err) {
      toast((err && err.message) || String(err), 'error');
      S.board = null;
    } finally {
      S.boardLoading = false;
      redraw();
    }
  }

  function renderMyRankBanner(myEntry, totalParticipants, group) {
    if (!myEntry) {
      return '<div class="rounded-2xl bg-slate-100 border border-slate-200 p-4 text-sm text-slate-600 flex items-center gap-3">' +
        '<i data-lucide="info" class="w-5 h-5 text-slate-400 shrink-0"></i>' +
        '<span>You do not have a submitted result in this ranking yet.</span>' +
      '</div>';
    }
    var showMarks = group.show_marks !== false;
    return '<div class="rounded-2xl bg-gradient-to-r from-[#0B1F3F] via-[#0B6B63] to-[#0A8F5B] text-white p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">' +
      '<div>' +
        '<div class="text-[11px] font-bold uppercase tracking-wider text-[#FFC907]">Your Position</div>' +
        '<div class="text-2xl sm:text-3xl font-extrabold mt-0.5">Your rank: ' + esc(myEntry.rank) + ' / ' + esc(totalParticipants) + '</div>' +
        '<div class="text-xs text-white/80 mt-1">' + esc(myEntry.name) + (group.show_institute !== false && myEntry.institute ? ' \u2022 ' + esc(myEntry.institute) : '') + '</div>' +
      '</div>' +
      (showMarks
        ? '<div class="flex items-center gap-3 shrink-0">' +
            '<div class="bg-white/10 rounded-xl px-4 py-2.5 text-center backdrop-blur-sm">' +
              '<div class="text-[10px] uppercase font-bold text-[#FFC907]">Marks</div>' +
              '<div class="text-lg font-extrabold">' + esc(fmtMarks(myEntry.score, myEntry.total_marks)) + '</div>' +
            '</div>' +
            '<div class="bg-[#FFC907] text-[#0B1F3F] rounded-xl px-4 py-2.5 text-center">' +
              '<div class="text-[10px] uppercase font-extrabold">Percentage</div>' +
              '<div class="text-lg font-extrabold">' + esc(fmtPct(myEntry.percentage)) + '</div>' +
            '</div>' +
          '</div>'
        : '') +
    '</div>';
  }

  function renderPodium(top3, group) {
    if (!top3 || !top3.length) return '';
    var showInst = group.show_institute !== false;
    var showMarks = group.show_marks !== false;
    var ordered = [];
    if (top3[1]) ordered.push({ r: top3[1], label: '2nd Place', border: 'border-slate-300', badge: 'bg-slate-200 text-slate-800', lift: '' });
    if (top3[0]) ordered.push({ r: top3[0], label: '1st Place', border: 'border-[#FFC907] ring-2 ring-[#FDF0B8]', badge: 'bg-[#FFC907] text-[#0B1F3F]', lift: 'md:-translate-y-1.5' });
    if (top3[2]) ordered.push({ r: top3[2], label: '3rd Place', border: 'border-amber-300', badge: 'bg-amber-100 text-amber-900', lift: '' });

    return '<div class="grid grid-cols-1 md:grid-cols-3 gap-4">' + ordered.map(function (item) {
      var r = item.r;
      return '<div class="bg-white rounded-2xl border-2 ' + item.border + ' p-4 shadow-sm ' + item.lift + '">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold ' + item.badge + '">#' + esc(r.rank) + ' \u2022 ' + item.label + '</span>' +
          (showMarks ? '<span class="text-lg font-extrabold text-[#0A8F5B]">' + esc(fmtPct(r.percentage)) + '</span>' : '') +
        '</div>' +
        '<div class="mt-3 font-extrabold text-slate-900 text-base break-words">' + esc(r.name) + (r.is_me ? ' <span class="ml-1 px-2 py-0.5 rounded-full bg-[#FFC907] text-[#0B1F3F] text-[10px]">YOU</span>' : '') + '</div>' +
        (showInst ? '<div class="text-xs text-slate-500 mt-0.5">' + esc(r.institute || r.batch || '\u2014') + '</div>' : '') +
        (showMarks ? '<div class="mt-2.5 pt-2 border-t border-slate-100 flex justify-between text-xs"><span class="text-slate-500">Marks</span><strong class="text-[#0A8F5B]">' + esc(fmtMarks(r.score, r.total_marks)) + '</strong></div>' : '') +
      '</div>';
    }).join('') + '</div>';
  }

  function renderStudentRankingsPage() {
    if (S.loading) return '<div class="py-20 text-center text-slate-400 text-sm">Loading rankings\u2026</div>';
    if (S.missing) {
      return '<div class="' + CARD + ' p-10 text-center text-slate-500 text-sm">Rankings are not enabled yet. Please check back later.</div>';
    }
    if (S.error) {
      return '<div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">' + esc(S.error) + '</div>';
    }
    if (!S.groups.length) {
      return '<div class="' + CARD + ' p-12 text-center space-y-2">' +
        '<div class="w-12 h-12 mx-auto rounded-2xl bg-[#FFF9DB] text-[#0A8F5B] flex items-center justify-center"><i data-lucide="trophy" class="w-6 h-6"></i></div>' +
        '<h2 class="text-lg font-extrabold text-slate-900">No Published Rankings Yet</h2>' +
        '<p class="text-sm text-slate-500">Rankings will appear here as soon as your teacher publishes them.</p>' +
      '</div>';
    }

    var bd = S.board;
    var g = (bd && bd.group) || S.groups.find(function (x) { return x.id === S.selectedGroupId; }) || {};
    var showInst = g.show_institute !== false;
    var showMarks = g.show_marks !== false;
    var filters = (bd && bd.filters) || { institutes: [], districts: [] };
    var rows = (bd && bd.rows) || [];
    var q = S.search.toLowerCase().trim();
    var filtered = rows.filter(function (r) {
      if (!q) return true;
      return String(r.name || '').toLowerCase().includes(q) || (showInst && String(r.institute || '').toLowerCase().includes(q));
    });
    var totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (S.page > totalPages) S.page = totalPages;
    var pageRows = filtered.slice((S.page - 1) * PAGE_SIZE, S.page * PAGE_SIZE);

    return '<div class="space-y-6">' +
      '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">' +
        '<div>' +
          '<h1 class="text-2xl font-extrabold text-slate-900">Exam Rankings</h1>' +
          '<p class="text-sm text-slate-500 mt-0.5">See published rankings and your position across batches and institutes.</p>' +
        '</div>' +
        '<select onchange="rkStudent.selectGroup(this.value)" class="' + INP + ' sm:w-80 font-bold">' +
          S.groups.map(function (grp) {
            return '<option value="' + esc(grp.id) + '"' + (S.selectedGroupId === grp.id ? ' selected' : '') + '>' + esc(grp.title) + '</option>';
          }).join('') +
        '</select>' +
      '</div>' +

      (S.boardLoading
        ? '<div class="py-16 text-center text-slate-400 text-sm">Loading ranking board\u2026</div>'
        : !bd
          ? '<div class="' + CARD + ' p-10 text-center text-slate-400 text-sm">Could not load this ranking.</div>'
          : '<div class="space-y-5">' +
              renderMyRankBanner(bd.my_entry, bd.total_participants || 0, g) +

              // Search & Filter bar
              '<div class="' + CARD + ' p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">' +
                '<input type="text" value="' + esc(S.search) + '" oninput="rkStudent.setSearch(this.value)" placeholder="Search by student name\u2026" class="' + INP + '" />' +
                (showInst
                  ? '<select onchange="rkStudent.setFilter(\'filterInstitute\',this.value)" class="' + INP + '">' +
                      '<option value="">All Institutes</option>' +
                      (filters.institutes || []).map(function (i) { return '<option value="' + esc(i) + '"' + (S.filterInstitute === i ? ' selected' : '') + '>' + esc(i) + '</option>'; }).join('') +
                    '</select>' +
                    '<select onchange="rkStudent.setFilter(\'filterDistrict\',this.value)" class="' + INP + '">' +
                      '<option value="">All Districts</option>' +
                      (filters.districts || []).map(function (d) { return '<option value="' + esc(d) + '"' + (S.filterDistrict === d ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('') +
                    '</select>'
                  : '') +
              '</div>' +

              renderPodium(filtered.slice(0, 3), g) +

              '<div class="' + CARD + ' overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-left border-collapse min-w-[540px]">' +
                '<thead><tr class="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">' +
                  '<th class="py-3.5 px-4 w-20 text-center">Rank</th>' +
                  '<th class="py-3.5 px-4">Name</th>' +
                  (showInst ? '<th class="py-3.5 px-4">Institute</th>' : '') +
                  (showMarks ? '<th class="py-3.5 px-4 text-right">Marks</th><th class="py-3.5 px-4 text-right">%</th>' : '') +
                '</tr></thead>' +
                '<tbody class="divide-y divide-slate-100 text-sm">' +
                  (pageRows.length ? pageRows.map(function (r) {
                    var rk = Number(r.rank || 0);
                    var badgeCls = rk === 1 ? 'bg-[#FFC907] text-[#0B1F3F]' : rk === 2 ? 'bg-slate-200 text-slate-800' : rk === 3 ? 'bg-amber-200 text-amber-900' : 'bg-[#FFF9DB] text-[#0B1F3F] border border-[#F3DE8A]';
                    return '<tr class="' + (r.is_me ? 'bg-[#FFF9DB] ring-1 ring-inset ring-[#FFC907]' : 'hover:bg-slate-50') + '">' +
                      '<td class="py-3 px-4 text-center"><span class="inline-flex items-center justify-center w-8 h-8 rounded-full font-extrabold text-xs ' + badgeCls + '">' + esc(r.rank) + '</span></td>' +
                      '<td class="py-3 px-4 font-bold text-slate-900">' + esc(r.name) + (r.is_me ? ' <span class="ml-1.5 px-2 py-0.5 rounded-full bg-[#FFC907] text-[#0B1F3F] text-[10px] font-extrabold">YOU</span>' : '') + '</td>' +
                      (showInst ? '<td class="py-3 px-4 text-xs text-slate-600">' + esc(r.institute || r.batch || '\u2014') + '</td>' : '') +
                      (showMarks ? '<td class="py-3 px-4 text-right font-extrabold text-[#0A8F5B]">' + esc(fmtMarks(r.score, r.total_marks)) + '</td><td class="py-3 px-4 text-right font-extrabold text-slate-900">' + esc(fmtPct(r.percentage)) + '</td>' : '') +
                    '</tr>';
                  }).join('') : '<tr><td colspan="5" class="py-10 text-center text-slate-400">No students match your search.</td></tr>') +
                '</tbody></table></div></div>' +

              (totalPages > 1
                ? '<div class="flex items-center justify-between gap-2">' +
                    '<button type="button" onclick="rkStudent.setPage(' + (S.page - 1) + ')" ' + (S.page <= 1 ? 'disabled' : '') + ' class="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40">\u2190 Previous</button>' +
                    '<span class="text-xs font-bold text-slate-500">Page ' + S.page + ' of ' + totalPages + '</span>' +
                    '<button type="button" onclick="rkStudent.setPage(' + (S.page + 1) + ')" ' + (S.page >= totalPages ? 'disabled' : '') + ' class="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40">Next \u2192</button>' +
                  '</div>'
                : '') +
            '</div>') +
    '</div>';
  }

  /* ---------- Hook cleanly into existing student portal ---------- */
  var oldGetNav = window.getNavItems;
  window.getNavItems = function () {
    var items = oldGetNav ? oldGetNav() : [];
    if (isStudent() && !items.some(function (x) { return x.id === 'rankings'; })) {
      items.push({ id: 'rankings', label: 'Rankings', icon: 'trophy' });
    }
    return items;
  };

  var oldNavigate = window.navigate;
  window.navigate = function (route) {
    if (isStudent() && route === 'rankings') {
      var st = getState();
      st.activeRoute = 'rankings';
      st.mobileSidebarOpen = false;
      st.profileMenuOpen = false;
      loadGroups();
      return;
    }
    return oldNavigate.apply(this, arguments);
  };

  var oldRender = window.render;
  window.render = function () {
    var st = getState();
    if (isStudent() && st && st.currentUser && st.activeRoute === 'rankings') {
      var root = $('app');
      if (root && typeof window.renderAppShell === 'function') {
        root.innerHTML = window.renderAppShell(renderStudentRankingsPage());
        if (window.lucide) lucide.createIcons();
        window.dispatchEvent(new CustomEvent('classpro-rendered', { detail: { route: 'rankings' } }));
        return;
      }
    }
    return oldRender.apply(this, arguments);
  };

  window.rkStudent = {
    selectGroup: function (gid) { S.selectedGroupId = gid; S.filterInstitute = ''; S.filterDistrict = ''; loadBoard(); },
    setFilter: function (k, v) { S[k] = v; loadBoard(); },
    setSearch: function (val) {
      S.search = val;
      S.page = 1;
      redraw();
      var el = document.querySelector('input[oninput*="rkStudent.setSearch"]');
      if (el) { el.focus(); el.setSelectionRange(val.length, val.length); }
    },
    setPage: function (p) { S.page = Math.max(1, p); redraw(); }
  };
})();
