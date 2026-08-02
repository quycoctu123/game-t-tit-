/* =========================================================
 * app.js — Bộ điều khiển chính
 *
 * Kết nối store (dữ liệu) với các view (giao diện), xử lý sự kiện
 * người dùng, phím tắt, hộp thoại và điều hướng. Toàn bộ trạng
 * thái nằm trong `store`; app chỉ giữ trạng thái giao diện tạm
 * thời (tab đang mở, thẻ đang chọn, bộ lọc, thu gọn nhánh).
 * ========================================================= */
(function (global) {
  'use strict';

  var U = global.FTUtils;
  var Views = global.FTViews;
  var Tree = global.FTTree;
  var Kinship = global.FTKinship;

  var store = new global.FTStore();

  // Trạng thái giao diện (không lưu vào dữ liệu gia phả).
  var ui = {
    view: 'tree',
    selectedId: null,
    table: { sortKey: 'generation', sortDir: 'asc', q: '', generation: '', gender: '', status: '', tag: '' },
    tree: { focusId: '', focusMode: 'all', collapsed: new Set() },
    fileMode: 'import',   // 'import' | 'merge'
    treeDirty: true,
    viewport: null,
    lastModel: null
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* =====================================================
   *  Khởi động
   * ===================================================== */

  function init() {
    // Nạp dữ liệu đã lưu; nếu chưa có gì thì mời nạp mẫu.
    var hadData = store.load();
    applyTheme(store.settings.theme || 'dark');

    ui.viewport = Tree.attachViewport($('#treeViewport'), $('#treeCanvas'));

    bindHeader();
    bindTabs();
    bindTreeToolbar();
    bindTableFilters();
    bindDetailPanel();
    bindForm();
    bindRelationModal();
    bindModals();
    bindGlobalSearch();
    bindKeyboard();

    store.subscribe(onStoreChange);

    refreshAll();

    if (!hadData || !store.members.length) {
      showFirstRun();
    } else {
      requestAnimationFrame(fitTree);
    }
  }

  /* =====================================================
   *  Phản ứng khi dữ liệu đổi
   * ===================================================== */

  function onStoreChange(reason) {
    ui.treeDirty = true;
    if (reason === 'storage-error') {
      toast('Không lưu được — dung lượng trình duyệt đã đầy. Hãy xuất tệp JSON để sao lưu.', 'error', 6000);
    }
    refreshAll();
  }

  /** Vẽ lại toàn bộ giao diện phụ thuộc dữ liệu. */
  function refreshAll() {
    $('#clanName').value = store.clanName;
    updateBrandSub();
    updateUndoRedo();
    populateGenerationFilter();
    populateTagFilter();
    populateFocusSelect();
    updatePills();
    renderActiveView();

    // Nếu thẻ đang chọn đã bị xoá thì đóng bảng chi tiết.
    if (ui.selectedId && !store.has(ui.selectedId)) {
      ui.selectedId = null;
      closeDetail();
    } else if (ui.selectedId) {
      renderDetail(ui.selectedId);
    }
  }

  function updateBrandSub() {
    var s = store.stats();
    var sub = s.total
      ? s.total + ' thành viên · ' + s.generations + ' đời'
      : 'Chưa có dữ liệu';
    $('#brandSub').textContent = sub;
  }

  function updateUndoRedo() {
    var undo = $('#btnUndo'), redo = $('#btnRedo');
    undo.disabled = !store.canUndo();
    redo.disabled = !store.canRedo();
    undo.title = store.canUndo() ? 'Hoàn tác: ' + store.undoLabel() + ' (Ctrl+Z)' : 'Hoàn tác (Ctrl+Z)';
  }

  function updatePills() {
    $('#pillTable').textContent = store.members.length;
    var anniv = store.upcomingAnniversaries(180).length;
    var annivPill = $('#pillAnniv');
    annivPill.textContent = anniv;
    annivPill.classList.toggle('is-alert', store.upcomingAnniversaries(14).length > 0);

    var issues = store.validate();
    var errors = issues.filter(function (i) { return i.level === 'error'; }).length;
    var checkPill = $('#pillCheck');
    checkPill.textContent = issues.length;
    checkPill.classList.toggle('is-alert', errors > 0);
  }

  /* =====================================================
   *  Điều hướng tab
   * ===================================================== */

  function bindTabs() {
    $$('.view-tab').forEach(function (tab) {
      tab.addEventListener('click', function () { switchView(tab.dataset.view); });
    });
  }

  function switchView(view) {
    ui.view = view;
    $$('.view-tab').forEach(function (t) {
      t.setAttribute('aria-selected', t.dataset.view === view ? 'true' : 'false');
    });
    $$('.view').forEach(function (v) {
      v.classList.toggle('is-active', v.id === 'view-' + view);
    });
    renderActiveView();
    if (view === 'tree') requestAnimationFrame(fitTree);
  }

  function renderActiveView() {
    switch (ui.view) {
      case 'tree': renderTree(); break;
      case 'table': renderTable(); break;
      case 'cards': renderCards(); break;
      case 'stats': Views.renderStats($('#statsHost'), store); break;
      case 'anniv': Views.renderAnniversaries($('#annivHost'), store, 180); break;
      case 'check': Views.renderIssues($('#checkHost'), store); break;
    }
  }

  /* =====================================================
   *  Sơ đồ cây
   * ===================================================== */

  /** Tập id được phép hiển thị khi đang "xem nhánh" của một người. */
  function computeVisible() {
    var focusId = ui.tree.focusId;
    if (!focusId || !store.has(focusId)) return null;

    var set = new Set([focusId]);
    var mode = ui.tree.focusMode;

    if (mode === 'all' || mode === 'anc') {
      store.ancestorsOf(focusId).forEach(function (_, id) { set.add(id); });
    }
    if (mode === 'all' || mode === 'desc') {
      store.descendantsOf(focusId).forEach(function (_, id) { set.add(id); });
    }
    // Kéo theo vợ/chồng của mọi người đang hiển thị để cặp đôi không bị tách.
    Array.from(set).forEach(function (id) {
      store.spousesOf(id).forEach(function (r) { set.add(r.member.id); });
    });
    return set;
  }

  function renderTree() {
    var canvas = $('#treeCanvas');
    if (!store.members.length) {
      canvas.innerHTML = '';
      $('#treeViewport').setAttribute('data-empty', '1');
      showTreeEmpty();
      return;
    }
    removeTreeEmpty();

    ui.lastModel = Tree.render(canvas, store, {
      selectedId: ui.selectedId,
      collapsed: ui.tree.collapsed,
      visible: computeVisible()
    });
    ui.treeDirty = false;
    updateZoomLabel();
  }

  function showTreeEmpty() {
    var vp = $('#treeViewport');
    if ($('#treeEmpty')) return;
    var div = document.createElement('div');
    div.id = 'treeEmpty';
    div.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none';
    div.innerHTML = '<div style="pointer-events:auto">' + Views.emptyState(
      '🌳', 'Chưa có ai trong gia phả',
      'Thêm người đầu tiên hoặc nạp dữ liệu mẫu để bắt đầu dựng cây.',
      '<button class="btn btn-gold" data-first="add">Thêm người đầu tiên</button>' +
      '<button class="btn btn-ghost" data-first="sample">Nạp dữ liệu mẫu</button>'
    ) + '</div>';
    vp.appendChild(div);
    $$('[data-first]', div).forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.first === 'add') openForm(null);
        else loadSample();
      });
    });
  }

  function removeTreeEmpty() {
    var e = $('#treeEmpty');
    if (e) e.remove();
  }

  function bindTreeToolbar() {
    $('#zoomIn').addEventListener('click', function () { ui.viewport.zoomIn(); updateZoomLabel(); });
    $('#zoomOut').addEventListener('click', function () { ui.viewport.zoomOut(); updateZoomLabel(); });
    $('#zoomFit').addEventListener('click', fitTree);

    $('#focusSelect').addEventListener('change', function () {
      ui.tree.focusId = this.value;
      renderTree();
      requestAnimationFrame(fitTree);
    });
    $('#focusMode').addEventListener('change', function () {
      ui.tree.focusMode = this.value;
      renderTree();
      requestAnimationFrame(fitTree);
    });

    $('#collapseAll').addEventListener('click', function () {
      // Thu gọn mọi hộ có con.
      Tree.buildUnits(store, computeVisible()).units.forEach(function (u) {
        if (u.children.length) ui.tree.collapsed.add(u.anchor.id);
      });
      renderTree();
      requestAnimationFrame(fitTree);
    });
    $('#expandAll').addEventListener('click', function () {
      ui.tree.collapsed.clear();
      renderTree();
      requestAnimationFrame(fitTree);
    });

    // Click / bàn phím trên thẻ và nút bung nhánh.
    var canvas = $('#treeCanvas');
    canvas.addEventListener('click', function (e) {
      var expand = e.target.closest('[data-expand]');
      if (expand) {
        ui.tree.collapsed.delete(expand.getAttribute('data-expand'));
        renderTree();
        return;
      }
      var card = e.target.closest('.tree-card');
      if (card) selectMember(card.dataset.member, { fromTree: true });
    });
    canvas.addEventListener('dblclick', function (e) {
      var card = e.target.closest('.tree-card');
      if (card) openForm(card.dataset.member);
    });
    canvas.addEventListener('keydown', function (e) {
      var card = e.target.closest('.tree-card');
      if (!card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectMember(card.dataset.member, { fromTree: true });
      }
    });
  }

  function fitTree() {
    if (ui.treeDirty) renderTree();
    if (ui.lastModel) ui.viewport.fit(ui.lastModel.width, ui.lastModel.height);
    updateZoomLabel();
  }

  function updateZoomLabel() {
    $('#zoomLevel').textContent = Math.round(ui.viewport.get().scale * 100) + '%';
  }

  /* =====================================================
   *  Danh sách & thẻ
   * ===================================================== */

  function currentFilter() {
    var t = ui.table;
    return { q: t.q, generation: t.generation, gender: t.gender, status: t.status, tag: t.tag };
  }

  function renderTable() {
    var members = store.search(currentFilter());
    Views.renderTable($('#dataTable'), store, {
      members: members,
      sortKey: ui.table.sortKey,
      sortDir: ui.table.sortDir,
      selectedId: ui.selectedId,
      groupByGeneration: ui.table.sortKey === 'generation'
    });
    $('#tableCount').textContent = members.length + ' / ' + store.members.length + ' người';
  }

  function renderCards() {
    var members = store.search(currentFilter());
    Views.renderCards($('#cardGrid'), store, { members: members });
  }

  function bindTableFilters() {
    var onFilter = U.debounce(function () {
      ui.table.q = $('#tableSearch').value.trim();
      ui.table.generation = $('#filterGeneration').value;
      ui.table.gender = $('#filterGender').value;
      ui.table.status = $('#filterStatus').value;
      ui.table.tag = $('#filterTag').value;
      renderTable();
      if (ui.view === 'cards') renderCards();
    }, 160);

    ['#tableSearch', '#filterGeneration', '#filterGender', '#filterStatus', '#filterTag'].forEach(function (sel) {
      var el = $(sel);
      el.addEventListener('input', onFilter);
      el.addEventListener('change', onFilter);
    });

    $('#dataTable').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-sort]');
      if (th) {
        var key = th.dataset.sort;
        if (ui.table.sortKey === key) {
          ui.table.sortDir = ui.table.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          ui.table.sortKey = key;
          ui.table.sortDir = 'asc';
        }
        renderTable();
        return;
      }
      var row = e.target.closest('tr[data-member]');
      if (row) selectMember(row.dataset.member);
    });

    $('#cardGrid').addEventListener('click', function (e) {
      var card = e.target.closest('[data-member]');
      if (card) selectMember(card.dataset.member);
    });

    // Bấm vào một mục trong các view khác (thống kê, giỗ, kiểm tra).
    ['#statsHost', '#annivHost', '#checkHost'].forEach(function (sel) {
      $(sel).addEventListener('click', function (e) {
        var el = e.target.closest('[data-member]');
        if (el && el.dataset.member) selectMember(el.dataset.member);
      });
    });
  }

  function populateGenerationFilter() {
    var sel = $('#filterGeneration');
    var current = sel.value;
    var gens = Array.from(new Set(store.members.map(function (m) { return m.generation; })))
      .sort(function (a, b) { return a - b; });
    sel.innerHTML = '<option value="">Mọi đời</option>' +
      gens.map(function (g) { return '<option value="' + g + '">Đời ' + g + '</option>'; }).join('');
    sel.value = current;
  }

  function populateTagFilter() {
    var sel = $('#filterTag');
    var current = sel.value;
    var tags = store.allTags();
    sel.innerHTML = '<option value="">Mọi thẻ</option>' +
      tags.map(function (t) { return '<option value="' + U.escAttr(t) + '">' + U.esc(t) + '</option>'; }).join('');
    sel.value = current;
    sel.parentNode && (sel.style.display = tags.length ? '' : 'none');
  }

  function populateFocusSelect() {
    var sel = $('#focusSelect');
    var current = ui.tree.focusId;
    var sorted = store.members.slice().sort(function (a, b) {
      return a.generation - b.generation || U.compareName(a.name, b.name);
    });
    sel.innerHTML = '<option value="">Toàn bộ dòng họ</option>' +
      sorted.map(function (m) {
        return '<option value="' + U.escAttr(m.id) + '">' + U.esc(m.name) + ' (đời ' + m.generation + ')</option>';
      }).join('');
    sel.value = store.has(current) ? current : '';
    if (!store.has(current)) ui.tree.focusId = '';
  }

  /* =====================================================
   *  Chọn thành viên & bảng chi tiết
   * ===================================================== */

  function selectMember(id, opts) {
    opts = opts || {};
    if (!store.has(id)) return;
    ui.selectedId = id;
    renderDetail(id);
    openDetail();

    // Đồng bộ highlight ở view hiện tại.
    if (ui.view === 'tree') {
      renderTree();
      var card = $('#treeCanvas [data-member="' + cssEscape(id) + '"]');
      if (card && !opts.fromTree) ui.viewport.centerOn(card);
    } else if (ui.view === 'table') {
      $$('#dataTable tr.is-selected').forEach(function (r) { r.classList.remove('is-selected'); });
      var row = $('#dataTable tr[data-member="' + cssEscape(id) + '"]');
      if (row) { row.classList.add('is-selected'); row.scrollIntoView({ block: 'nearest' }); }
    }
  }

  function renderDetail(id) {
    var member = store.get(id);
    if (!member) return;
    Views.renderDetail($('#detailHead'), $('#detailBody'), $('#detailActions'), store, member);
  }

  function bindDetailPanel() {
    $('#detailClose').addEventListener('click', closeDetail);

    $('#detailBody').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-member]');
      if (chip) selectMember(chip.dataset.member);
    });

    $('#detailActions').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-detail-action]');
      if (!btn || !ui.selectedId) return;
      var m = store.get(ui.selectedId);
      switch (btn.dataset.detailAction) {
        case 'edit': openForm(ui.selectedId); break;
        case 'add-child': openForm(null, { childOf: m }); break;
        case 'add-spouse': openForm(null, { spouseOf: m }); break;
        case 'focus':
          ui.tree.focusId = ui.selectedId;
          $('#focusSelect').value = ui.selectedId;
          switchView('tree');
          renderTree();
          requestAnimationFrame(fitTree);
          break;
        case 'relation': openRelationModal(ui.selectedId); break;
        case 'delete': confirmDelete(ui.selectedId); break;
      }
    });
  }

  function openDetail() {
    var p = $('#detailPanel');
    p.classList.add('is-open');
    p.setAttribute('aria-hidden', 'false');
  }

  function closeDetail() {
    var p = $('#detailPanel');
    p.classList.remove('is-open');
    p.setAttribute('aria-hidden', 'true');
    ui.selectedId = null;
    if (ui.view === 'tree' && !ui.treeDirty) renderTree();
    $$('#dataTable tr.is-selected').forEach(function (r) { r.classList.remove('is-selected'); });
  }

  function confirmDelete(id) {
    var m = store.get(id);
    if (!m) return;
    var kids = store.childrenOf(id).length;
    var warn = kids
      ? ' Người này có ' + kids + ' người con — quan hệ cha/mẹ của họ sẽ bị gỡ (không xoá theo).'
      : '';
    confirmDialog('Xoá "' + m.name + '"?', 'Hành động này có thể hoàn tác bằng Ctrl+Z.' + warn, function () {
      store.removeMember(id);
      closeDetail();
      toast('Đã xoá "' + m.name + '". Nhấn Ctrl+Z để hoàn tác.', 'success');
    });
  }

  /* =====================================================
   *  Biểu mẫu thêm / sửa
   * ===================================================== */

  var FIELDS = [
    { section: 'Thông tin cơ bản' },
    { key: 'name', label: 'Họ và tên', type: 'text', required: true, full: true, placeholder: 'VD: Nguyễn Văn An' },
    { key: 'aka', label: 'Tên gọi khác / tự / hiệu', type: 'text' },
    { key: 'gender', label: 'Giới tính', type: 'select', options: [['male', 'Nam'], ['female', 'Nữ'], ['other', 'Khác']] },
    { key: 'generation', label: 'Đời thứ', type: 'number', min: 1, max: 99 },
    { key: 'title', label: 'Chức danh / học vị', type: 'text', placeholder: 'VD: Tiến sĩ, Đại tá' },
    { key: 'birth', label: 'Ngày sinh', type: 'date' },
    { key: 'death', label: 'Ngày mất (để trống nếu còn sống)', type: 'date' },

    { section: 'Quan hệ' },
    { key: 'father', label: 'Cha', type: 'person', filter: 'male' },
    { key: 'mother', label: 'Mẹ', type: 'person', filter: 'female' },
    { key: 'spouses', label: 'Vợ / chồng', type: 'spouses', full: true },

    { section: 'Chi tiết thêm' },
    { key: 'occupation', label: 'Nghề nghiệp', type: 'text' },
    { key: 'homeTown', label: 'Nguyên quán', type: 'text' },
    { key: 'address', label: 'Địa chỉ hiện tại', type: 'text' },
    { key: 'phone', label: 'Điện thoại', type: 'text' },
    { key: 'email', label: 'Email', type: 'text' },
    { key: 'burial', label: 'Nơi an táng', type: 'text' },
    { key: 'tags', label: 'Thẻ (phân cách bằng dấu phẩy)', type: 'text', full: true, placeholder: 'VD: Trưởng chi, Đích tôn' },
    { key: 'photo', label: 'Ảnh đại diện', type: 'photo', full: true },
    { key: 'note', label: 'Ghi chú / tiểu sử', type: 'textarea', full: true }
  ];

  var formState = { id: null, photo: '', spouses: [] };

  function personOptions(selectedId, excludeId, preferGender) {
    var list = store.members
      .filter(function (m) { return m.id !== excludeId; })
      .sort(function (a, b) {
        // Ưu tiên đúng giới tính lên đầu cho dễ chọn.
        if (preferGender) {
          var pa = a.gender === preferGender ? 0 : 1;
          var pb = b.gender === preferGender ? 0 : 1;
          if (pa !== pb) return pa - pb;
        }
        return a.generation - b.generation || U.compareName(a.name, b.name);
      });
    return '<option value="">— Không rõ / chưa có —</option>' +
      list.map(function (m) {
        return '<option value="' + U.escAttr(m.id) + '"' + (m.id === selectedId ? ' selected' : '') + '>' +
          U.esc(m.name) + ' (đời ' + m.generation + ', ' + Views.genderLabel(m.gender) + ')</option>';
      }).join('');
  }

  function buildField(f, data) {
    if (f.section) {
      return '<div class="fieldset-title">' + U.esc(f.section) + '</div>';
    }
    var id = 'f-' + f.key;
    var val = data[f.key];
    var wrap = 'form-field' + (f.full ? ' is-full' : '');
    var inner = '';

    switch (f.type) {
      case 'textarea':
        inner = '<textarea id="' + id + '" name="' + f.key + '">' + U.esc(val || '') + '</textarea>';
        break;
      case 'select':
        inner = '<select id="' + id + '" name="' + f.key + '">' + f.options.map(function (o) {
          return '<option value="' + o[0] + '"' + (val === o[0] ? ' selected' : '') + '>' + U.esc(o[1]) + '</option>';
        }).join('') + '</select>';
        break;
      case 'person':
        inner = '<select id="' + id + '" name="' + f.key + '">' +
          personOptions(val, formState.id, f.filter) + '</select>';
        break;
      case 'number':
        inner = '<input type="number" id="' + id + '" name="' + f.key + '" min="' + (f.min || 0) +
          '" max="' + (f.max || 999) + '" value="' + U.escAttr(val || 1) + '">';
        break;
      case 'date':
        inner = '<input type="date" id="' + id + '" name="' + f.key + '" value="' + U.escAttr(val || '') + '">';
        break;
      case 'photo':
        inner = '<div class="photo-field">' +
          '<div class="photo-preview" id="photoPreview">' +
          (formState.photo ? '<img src="' + U.escAttr(formState.photo) + '" alt="">' : '📷') +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:6px">' +
          '<input type="file" id="photoInput" accept="image/*" hidden>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="photoPick">Chọn ảnh…</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="photoClear"' +
          (formState.photo ? '' : ' hidden') + '>Bỏ ảnh</button>' +
          '</div></div>';
        break;
      case 'spouses':
        inner = '<div id="spouseList"></div>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="addSpouse" style="margin-top:6px">' +
          '+ Thêm vợ/chồng</button>';
        break;
      default:
        inner = '<input type="text" id="' + id + '" name="' + f.key + '" value="' + U.escAttr(val || '') +
          '"' + (f.placeholder ? ' placeholder="' + U.escAttr(f.placeholder) + '"' : '') +
          (f.required ? ' required' : '') + '>';
    }

    return '<div class="' + wrap + '" data-field="' + f.key + '">' +
      '<label for="' + id + '">' + U.esc(f.label) + (f.required ? ' *' : '') + '</label>' +
      inner +
      (f.key === 'death' ? '<span class="hint">Ngày giỗ sẽ tự tính theo âm lịch.</span>' : '') +
      '<span class="field-error"></span>' +
      '</div>';
  }

  function renderSpouseRows() {
    var host = $('#spouseList');
    if (!host) return;
    if (!formState.spouses.length) {
      host.innerHTML = '<div class="hint" style="padding:4px 0">Chưa có vợ/chồng nào.</div>';
      return;
    }
    host.innerHTML = formState.spouses.map(function (s, i) {
      return '<div class="spouse-row" data-i="' + i + '">' +
        '<select class="spouse-id">' + personOptions(s.id, formState.id) + '</select>' +
        '<select class="status-select">' +
        '<option value="married"' + (s.status === 'married' ? ' selected' : '') + '>Đang kết hôn</option>' +
        '<option value="divorced"' + (s.status === 'divorced' ? ' selected' : '') + '>Đã ly hôn</option>' +
        '</select>' +
        '<button type="button" class="btn btn-ghost btn-icon spouse-remove" aria-label="Bỏ">' +
        '<svg class="icon"><use href="#i-close"></use></svg></button>' +
        '</div>';
    }).join('');
  }

  function openForm(id, ctx) {
    ctx = ctx || {};
    var data;
    formState.id = id;
    formState.spouses = [];

    if (id) {
      data = U.clone(store.get(id));
      formState.photo = data.photo || '';
      formState.spouses = (data.spouses || []).map(function (s) { return { id: s.id, status: s.status }; });
      $('#formTitle').textContent = 'Sửa thông tin: ' + data.name;
      $('#formDelete').hidden = false;
    } else {
      data = global.FTStore.blankMember();
      formState.photo = '';
      // Đặt sẵn quan hệ khi thêm con / thêm vợ chồng.
      if (ctx.childOf) {
        data.generation = ctx.childOf.generation + 1;
        if (ctx.childOf.gender === 'female') data.mother = ctx.childOf.id;
        else data.father = ctx.childOf.id;
        // Điền nốt cha/mẹ còn lại nếu người kia có vợ/chồng.
        var otherParent = store.spousesOf(ctx.childOf.id)[0];
        if (otherParent) {
          if (ctx.childOf.gender === 'female') data.father = otherParent.member.id;
          else data.mother = otherParent.member.id;
        }
      }
      if (ctx.spouseOf) {
        data.generation = ctx.spouseOf.generation;
        data.gender = ctx.spouseOf.gender === 'female' ? 'male' : 'female';
        formState.spouses = [{ id: ctx.spouseOf.id, status: 'married' }];
      }
      $('#formTitle').textContent = ctx.childOf ? 'Thêm con cho ' + ctx.childOf.name
        : ctx.spouseOf ? 'Thêm vợ/chồng cho ' + ctx.spouseOf.name
        : 'Thêm thành viên mới';
      $('#formDelete').hidden = true;
    }

    // tags mảng -> chuỗi để hiển thị trong ô text.
    var display = U.clone(data);
    display.tags = (data.tags || []).join(', ');

    $('#formGrid').innerHTML = FIELDS.map(function (f) { return buildField(f, display); }).join('');
    renderSpouseRows();
    bindFormDynamics();

    openModal('#formModal');
    setTimeout(function () {
      var first = $('#f-name');
      if (first) first.focus();
    }, 50);
  }

  function bindFormDynamics() {
    var addBtn = $('#addSpouse');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        formState.spouses.push({ id: '', status: 'married' });
        renderSpouseRows();
      });
    }
    var list = $('#spouseList');
    if (list) {
      list.addEventListener('click', function (e) {
        var rm = e.target.closest('.spouse-remove');
        if (rm) {
          var i = +rm.closest('.spouse-row').dataset.i;
          formState.spouses.splice(i, 1);
          renderSpouseRows();
        }
      });
      list.addEventListener('change', function (e) {
        var row = e.target.closest('.spouse-row');
        if (!row) return;
        var i = +row.dataset.i;
        if (e.target.classList.contains('spouse-id')) formState.spouses[i].id = e.target.value;
        if (e.target.classList.contains('status-select')) formState.spouses[i].status = e.target.value;
      });
    }

    var pick = $('#photoPick'), input = $('#photoInput'), clear = $('#photoClear');
    if (pick) pick.addEventListener('click', function () { input.click(); });
    if (input) input.addEventListener('change', function () {
      var file = input.files[0];
      if (!file) return;
      U.readImageAsDataURL(file, 256).then(function (url) {
        formState.photo = url;
        $('#photoPreview').innerHTML = '<img src="' + U.escAttr(url) + '" alt="">';
        $('#photoClear').hidden = false;
      }).catch(function () { toast('Không đọc được ảnh này.', 'error'); });
    });
    if (clear) clear.addEventListener('click', function () {
      formState.photo = '';
      $('#photoPreview').innerHTML = '📷';
      clear.hidden = true;
    });
  }

  function bindForm() {
    $('#btnAdd').addEventListener('click', function () { openForm(null); });
    $('#formDelete').addEventListener('click', function () {
      if (formState.id) { closeModal('#formModal'); confirmDelete(formState.id); }
    });

    $('#memberForm').addEventListener('submit', function (e) {
      e.preventDefault();
      saveForm();
    });
  }

  function saveForm() {
    var form = $('#memberForm');
    clearFieldErrors();

    var name = form.elements.name.value.trim();
    if (!name) {
      showFieldError('name', 'Vui lòng nhập họ tên');
      return;
    }

    var data = {
      name: name,
      aka: form.elements.aka.value.trim(),
      gender: form.elements.gender.value,
      generation: parseInt(form.elements.generation.value, 10) || 1,
      title: form.elements.title.value.trim(),
      birth: form.elements.birth.value,
      death: form.elements.death.value,
      father: form.elements.father.value,
      mother: form.elements.mother.value,
      spouses: formState.spouses
        .filter(function (s) { return s.id; })
        .map(function (s) { return { id: s.id, status: s.status }; }),
      occupation: form.elements.occupation.value.trim(),
      homeTown: form.elements.homeTown.value.trim(),
      address: form.elements.address.value.trim(),
      phone: form.elements.phone.value.trim(),
      email: form.elements.email.value.trim(),
      burial: form.elements.burial.value.trim(),
      tags: form.elements.tags.value.split(',').map(function (t) { return t.trim(); }).filter(Boolean),
      photo: formState.photo,
      note: form.elements.note.value.trim()
    };

    // Kiểm tra ngày hợp lệ trước khi lưu.
    if (data.birth && !U.parseDate(data.birth)) { showFieldError('birth', 'Ngày không hợp lệ'); return; }
    if (data.death && !U.parseDate(data.death)) { showFieldError('death', 'Ngày không hợp lệ'); return; }
    if (data.birth && data.death && U.daysBetween(data.birth, data.death) < 0) {
      showFieldError('death', 'Ngày mất không thể trước ngày sinh');
      return;
    }

    try {
      var saved;
      if (formState.id) {
        saved = store.updateMember(formState.id, data);
        toast('Đã cập nhật "' + saved.name + '".', 'success');
      } else {
        saved = store.addMember(data);
        toast('Đã thêm "' + saved.name + '".', 'success');
      }
      closeModal('#formModal');
      selectMember(saved.id);
    } catch (err) {
      // Lỗi logic (vòng lặp quan hệ, trùng id…) hiện ngay tại form.
      showFieldError('name', err.message);
      toast(err.message, 'error', 5000);
    }
  }

  function showFieldError(key, msg) {
    var field = $('.form-field[data-field="' + key + '"]');
    if (!field) { toast(msg, 'error'); return; }
    field.classList.add('has-error');
    var slot = $('.field-error', field);
    if (slot) slot.textContent = msg;
    var input = $('input,select,textarea', field);
    if (input) input.focus();
  }

  function clearFieldErrors() {
    $$('.form-field.has-error').forEach(function (f) {
      f.classList.remove('has-error');
      var slot = $('.field-error', f);
      if (slot) slot.textContent = '';
    });
  }

  /* =====================================================
   *  Tra cứu xưng hô
   * ===================================================== */

  function bindRelationModal() {
    $('#relFrom').addEventListener('change', runRelation);
    $('#relTo').addEventListener('change', runRelation);
    $('#relSwap').addEventListener('click', function () {
      var a = $('#relFrom').value, b = $('#relTo').value;
      $('#relFrom').value = b;
      $('#relTo').value = a;
      runRelation();
    });
  }

  function openRelationModal(fromId) {
    var opts = '<option value="">— Chọn người —</option>' +
      store.members.slice().sort(function (a, b) {
        return a.generation - b.generation || U.compareName(a.name, b.name);
      }).map(function (m) {
        return '<option value="' + U.escAttr(m.id) + '">' + U.esc(m.name) + ' (đời ' + m.generation + ')</option>';
      }).join('');
    $('#relFrom').innerHTML = opts;
    $('#relTo').innerHTML = opts;
    if (fromId) $('#relFrom').value = fromId;
    $('#relationOut').innerHTML = '';
    openModal('#relationModal');
    runRelation();
  }

  function runRelation() {
    var from = $('#relFrom').value, to = $('#relTo').value;
    var out = $('#relationOut');
    if (!from || !to) { out.innerHTML = ''; return; }
    if (from === to) {
      out.innerHTML = '<div class="relation-result"><div class="rr-label">Cùng một người</div></div>';
      return;
    }

    var result = Kinship.describe(store, from, to);
    if (!result) { out.innerHTML = ''; return; }

    var fromName = store.get(from).name;
    var toName = store.get(to).name;

    var pathHtml = '';
    if (result.path && result.path.length > 1) {
      pathHtml = '<div class="relation-path">' + result.path.map(function (id, i) {
        var m = store.get(id);
        var node = '<span class="rp-node">' + U.esc(m ? m.name : '#' + id) + '</span>';
        return i > 0 ? '<span class="rp-arrow">→</span>' + node : node;
      }).join('') + '</div>';
    }

    out.innerHTML = '<div class="relation-result">' +
      '<div class="rr-detail">' + U.esc(toName) + ' là</div>' +
      '<div class="rr-label">' + U.esc(result.label) + '</div>' +
      '<div class="rr-detail">của ' + U.esc(fromName) +
      (result.detail ? ' · ' + U.esc(result.detail) : '') + '</div>' +
      pathHtml +
      '</div>';
  }

  /* =====================================================
   *  Menu, nhập/xuất, công cụ
   * ===================================================== */

  function bindHeader() {
    $('#clanName').addEventListener('change', function () {
      var name = this.value.trim() || 'Dòng Họ';
      this.value = name;
      if (name !== store.clanName) {
        store.commit('Đổi tên dòng họ', function () { store.clanName = name; });
      }
    });

    $('#btnUndo').addEventListener('click', function () {
      if (store.undo()) toast('Đã hoàn tác.', 'success', 1500);
    });
    $('#btnRedo').addEventListener('click', function () {
      if (store.redo()) toast('Đã làm lại.', 'success', 1500);
    });

    // Menu thả xuống
    var menu = $('#mainMenu'), btn = $('#btnMenu');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = menu.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function () {
      menu.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    });
    menu.addEventListener('click', function (e) {
      var action = e.target.closest('[data-action]');
      if (action) { e.stopPropagation(); handleMenu(action.dataset.action); menu.classList.remove('is-open'); }
    });

    $('#filePicker').addEventListener('change', onFilePicked);
  }

  function handleMenu(action) {
    switch (action) {
      case 'import': ui.fileMode = 'import'; $('#filePicker').click(); break;
      case 'merge': ui.fileMode = 'merge'; $('#filePicker').click(); break;
      case 'export-json': exportJSON(); break;
      case 'export-csv': exportCSV(); break;
      case 'print': window.print(); break;
      case 'relation':
        if (!store.members.length) { toast('Chưa có dữ liệu để tra cứu.', 'error'); break; }
        openRelationModal(ui.selectedId);
        break;
      case 'recompute': recomputeGenerations(); break;
      case 'sample': loadSample(); break;
      case 'theme': toggleTheme(); break;
      case 'help': openModal('#helpModal'); break;
      case 'clear': confirmClear(); break;
    }
  }

  function exportJSON() {
    if (!store.members.length) { toast('Chưa có dữ liệu để xuất.', 'error'); return; }
    var name = (store.clanName || 'gia_pha').replace(/\s+/g, '_');
    U.download('gia_pha_' + name + '_' + U.today() + '.json',
      JSON.stringify(store.toJSON(), null, 2), 'application/json');
    toast('Đã xuất tệp JSON sao lưu.', 'success');
  }

  function exportCSV() {
    if (!store.members.length) { toast('Chưa có dữ liệu để xuất.', 'error'); return; }
    var name = (store.clanName || 'gia_pha').replace(/\s+/g, '_');
    U.download('gia_pha_' + name + '_' + U.today() + '.csv', store.toCSV(), 'text/csv;charset=utf-8');
    toast('Đã xuất tệp CSV (mở được bằng Excel).', 'success');
  }

  function onFilePicked() {
    var input = $('#filePicker');
    var file = input.files[0];
    if (!file) return;
    var mode = ui.fileMode;

    U.readFileAsText(file).then(function (text) {
      var data = JSON.parse(text);
      if (mode === 'merge') {
        if (!store.members.length) { store.replaceAll(data, 'Nhập dữ liệu'); }
        else {
          var n = store.mergeFrom(data);
          toast('Đã gộp thêm ' + n + ' thành viên.', 'success');
        }
      } else {
        doImport(data, file.name);
      }
    }).catch(function (err) {
      toast('Không đọc được tệp: ' + err.message, 'error', 5000);
    }).finally(function () {
      input.value = '';
    });
  }

  function doImport(data, filename) {
    var proceed = function () {
      var n = store.replaceAll(data, 'Nhập từ ' + (filename || 'tệp'));
      ui.tree.focusId = '';
      ui.tree.collapsed.clear();
      toast('Đã nhập ' + n + ' thành viên.', 'success');
      requestAnimationFrame(fitTree);
    };
    if (store.members.length) {
      confirmDialog('Thay toàn bộ dữ liệu hiện tại?',
        'Dữ liệu đang có (' + store.members.length + ' người) sẽ được thay bằng nội dung tệp. ' +
        'Bạn có thể Ctrl+Z để hoàn tác, hoặc dùng "Gộp thêm" nếu muốn giữ cả hai.',
        proceed);
    } else {
      proceed();
    }
  }

  function loadSample() {
    var proceed = function () {
      store.replaceAll(global.FTSampleData.clone(), 'Nạp dữ liệu mẫu');
      ui.tree.focusId = '';
      ui.tree.collapsed.clear();
      toast('Đã nạp dữ liệu mẫu dòng họ Nguyễn Văn (46 người).', 'success');
      switchView('tree');
      requestAnimationFrame(fitTree);
    };
    if (store.members.length) {
      confirmDialog('Nạp dữ liệu mẫu?',
        'Thao tác này thay dữ liệu hiện tại bằng gia phả mẫu. Ctrl+Z để hoàn tác.', proceed);
    } else {
      proceed();
    }
  }

  function recomputeGenerations() {
    if (!store.members.length) { toast('Chưa có dữ liệu.', 'error'); return; }
    var changed = store.recomputeGenerations();
    toast(changed
      ? 'Đã cập nhật số đời cho ' + changed + ' người dựa trên quan hệ cha/mẹ.'
      : 'Số đời đã khớp với quan hệ — không cần chỉnh.', 'success', 4000);
    requestAnimationFrame(fitTree);
  }

  function confirmClear() {
    if (!store.members.length) { toast('Chưa có gì để xoá.', 'error'); return; }
    confirmDialog('Xoá toàn bộ dữ liệu?',
      'Toàn bộ ' + store.members.length + ' thành viên sẽ bị xoá khỏi trình duyệt. ' +
      'Nên xuất tệp sao lưu trước. Có thể Ctrl+Z để hoàn tác ngay sau đó.',
      function () {
        store.clear();
        closeDetail();
        toast('Đã xoá toàn bộ dữ liệu.', 'success');
      });
  }

  /* =====================================================
   *  Giao diện sáng / tối
   * ===================================================== */

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var label = $('#themeLabel');
    if (label) label.textContent = theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối';
    store.settings.theme = theme;
  }

  function toggleTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    store.save();
  }

  /* =====================================================
   *  Tìm kiếm nhanh toàn cục
   * ===================================================== */

  function bindGlobalSearch() {
    var input = $('#globalSearch');
    var box = $('#searchResults');
    var activeIndex = -1;
    var results = [];

    var run = U.debounce(function () {
      var q = input.value.trim();
      if (!q) { close(); return; }
      results = store.search({ q: q }).slice(0, 12);
      activeIndex = -1;
      if (!results.length) {
        box.innerHTML = '<div class="search-empty">Không tìm thấy ai khớp với "' + U.esc(q) + '"</div>';
      } else {
        box.innerHTML = results.map(function (m, i) {
          var parent = store.get(m.father) || store.get(m.mother);
          return '<button type="button" class="sr-item" data-i="' + i + '" data-member="' + U.escAttr(m.id) + '">' +
            Views.avatar(m) +
            '<span><div>' + U.esc(m.name) + '</div>' +
            '<div style="font-size:0.72rem;color:var(--text-faint)">' +
            (m.occupation ? U.esc(m.occupation) + ' · ' : '') +
            (parent ? 'con ' + U.esc(parent.name) : '') + '</div></span>' +
            '<span class="sr-meta">Đời ' + m.generation + '</span>' +
            '</button>';
        }).join('');
      }
      open();
    }, 140);

    function open() { box.classList.add('is-open'); input.setAttribute('aria-expanded', 'true'); }
    function close() { box.classList.remove('is-open'); input.setAttribute('aria-expanded', 'false'); activeIndex = -1; }

    function highlight() {
      $$('.sr-item', box).forEach(function (el, i) {
        el.classList.toggle('is-active', i === activeIndex);
      });
    }

    input.addEventListener('input', run);
    input.addEventListener('focus', function () { if (input.value.trim()) run(); });
    input.addEventListener('keydown', function (e) {
      if (!box.classList.contains('is-open')) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIndex = Math.min(activeIndex + 1, results.length - 1); highlight(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIndex = Math.max(activeIndex - 1, 0); highlight(); }
      else if (e.key === 'Enter' && activeIndex >= 0) {
        e.preventDefault();
        pick(results[activeIndex].id);
      } else if (e.key === 'Escape') { close(); input.blur(); }
    });

    box.addEventListener('click', function (e) {
      var item = e.target.closest('[data-member]');
      if (item) pick(item.dataset.member);
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('.header-search')) close();
    });

    function pick(id) {
      close();
      input.value = '';
      selectMember(id);
      if (ui.view !== 'tree' && ui.view !== 'table') switchView('tree');
    }
  }

  /* =====================================================
   *  Phím tắt
   * ===================================================== */

  function bindKeyboard() {
    document.addEventListener('keydown', function (e) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      var mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        $('#globalSearch').focus();
        $('#globalSearch').select();
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (store.undo()) toast('Đã hoàn tác.', 'success', 1200);
        return;
      }
      if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        if (store.redo()) toast('Đã làm lại.', 'success', 1200);
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        exportJSON();
        return;
      }

      if (e.key === 'Escape') {
        var openModalEl = $('.modal-backdrop.is-open');
        if (openModalEl) { closeModal('#' + openModalEl.id); return; }
        if ($('#detailPanel').classList.contains('is-open')) { closeDetail(); return; }
      }

      if (typing || mod) return;

      // Phím đơn
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openForm(null); }
      else if (e.key === 'f' || e.key === 'F') { if (ui.view === 'tree') { e.preventDefault(); fitTree(); } }
      else if (e.key >= '1' && e.key <= '6') {
        var views = ['tree', 'table', 'cards', 'stats', 'anniv', 'check'];
        switchView(views[+e.key - 1]);
      }
    });
  }

  /* =====================================================
   *  Hộp thoại chung
   * ===================================================== */

  function bindModals() {
    $$('.modal-backdrop').forEach(function (bd) {
      bd.addEventListener('mousedown', function (e) {
        if (e.target === bd) closeModal('#' + bd.id);
      });
      $$('[data-close]', bd).forEach(function (btn) {
        btn.addEventListener('click', function () { closeModal('#' + bd.id); });
      });
    });
  }

  var lastFocus = null;
  function openModal(sel) {
    lastFocus = document.activeElement;
    $(sel).classList.add('is-open');
  }
  function closeModal(sel) {
    $(sel).classList.remove('is-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function confirmDialog(title, text, onOk) {
    $('#confirmTitle').textContent = title;
    $('#confirmText').textContent = text;
    var ok = $('#confirmOk');
    var fresh = ok.cloneNode(true); // gỡ handler cũ
    ok.parentNode.replaceChild(fresh, ok);
    fresh.addEventListener('click', function () {
      closeModal('#confirmModal');
      onOk();
    });
    openModal('#confirmModal');
    fresh.focus();
  }

  function showFirstRun() {
    switchView('tree');
    renderTree();
  }

  /* =====================================================
   *  Toast
   * ===================================================== */

  function toast(message, type, duration) {
    var host = $('#toastHost');
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' is-' + type : '');
    var icon = type === 'error' ? '⚠️' : type === 'success' ? '✅' : 'ℹ️';
    el.innerHTML = '<span>' + icon + '</span><span>' + U.esc(message) + '</span>';
    host.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s';
      setTimeout(function () { el.remove(); }, 300);
    }, duration || 2800);
  }

  /* ---------- Tiện ích nhỏ ---------- */

  function cssEscape(str) {
    if (global.CSS && CSS.escape) return CSS.escape(str);
    return String(str).replace(/["\\]/g, '\\$&');
  }

  /* ---------- Chạy ---------- */

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Cho phép gỡ lỗi từ console.
  global.FTApp = { store: store, ui: ui, selectMember: selectMember, toast: toast };
})(window);
