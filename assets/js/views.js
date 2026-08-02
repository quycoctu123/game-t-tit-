/* =========================================================
 * views.js — Bộ dựng HTML cho các chế độ xem
 *
 * Mỗi hàm nhận phần tử đích + store + tuỳ chọn, và tự ghi HTML.
 * Toàn bộ dữ liệu người dùng đều đi qua FTUtils.esc trước khi
 * ghép chuỗi, tránh lỗi chèn mã (XSS) từ ghi chú hay tên riêng.
 * ========================================================= */
(function (global) {
  'use strict';

  var U = global.FTUtils;
  var V = {};

  /* ---------- Mảnh dùng lại ---------- */

  function avatar(member, cls) {
    var klass = 'avatar ' + member.gender + (cls ? ' ' + cls : '');
    if (member.photo) {
      return '<span class="' + klass + '"><img src="' + U.escAttr(member.photo) +
        '" alt="Ảnh ' + U.escAttr(member.name) + '"></span>';
    }
    return '<span class="' + klass + '">' + U.esc(U.initials(member.name)) + '</span>';
  }
  V.avatar = avatar;

  function genderLabel(g) {
    return g === 'female' ? 'Nữ' : (g === 'other' ? 'Khác' : 'Nam');
  }
  V.genderLabel = genderLabel;

  function statusTag(member) {
    if (member.death) {
      return '<span class="tag is-deceased">✝ ' + U.esc(U.formatDate(member.death)) + '</span>';
    }
    return '<span class="tag is-alive">Còn sống</span>';
  }

  function emptyState(icon, title, text, actionsHtml) {
    return '<div class="empty-state">' +
      '<div class="es-icon">' + icon + '</div>' +
      '<h3>' + U.esc(title) + '</h3>' +
      '<p>' + U.esc(text) + '</p>' +
      (actionsHtml ? '<div class="empty-actions">' + actionsHtml + '</div>' : '') +
      '</div>';
  }
  V.emptyState = emptyState;

  /* ---------- Danh sách dạng bảng ---------- */

  var COLUMNS = [
    { key: 'index', label: 'STT', sortable: false },
    { key: 'name', label: 'Họ tên', sortable: true },
    { key: 'gender', label: 'Giới tính', sortable: true },
    { key: 'generation', label: 'Đời', sortable: true },
    { key: 'birth', label: 'Ngày sinh', sortable: true },
    { key: 'death', label: 'Tình trạng', sortable: true },
    { key: 'father', label: 'Cha', sortable: false },
    { key: 'mother', label: 'Mẹ', sortable: false },
    { key: 'spouse', label: 'Vợ/Chồng', sortable: false },
    { key: 'note', label: 'Ghi chú', sortable: false }
  ];

  function sortMembers(list, sortKey, sortDir) {
    var dir = sortDir === 'desc' ? -1 : 1;
    return list.slice().sort(function (a, b) {
      var r = 0;
      switch (sortKey) {
        case 'name': r = U.compareName(a.name, b.name); break;
        case 'gender': r = genderLabel(a.gender).localeCompare(genderLabel(b.gender), 'vi'); break;
        case 'generation': r = a.generation - b.generation; break;
        case 'birth': r = String(a.birth || '9999').localeCompare(String(b.birth || '9999')); break;
        case 'death': r = String(a.death || '').localeCompare(String(b.death || '')); break;
        default: r = 0;
      }
      if (r === 0) {
        r = a.generation - b.generation || U.compareName(a.name, b.name);
        return r;
      }
      return r * dir;
    });
  }
  V.sortMembers = sortMembers;

  /**
   * opts: { members, sortKey, sortDir, selectedId, groupByGeneration }
   */
  V.renderTable = function (el, store, opts) {
    var o = opts || {};
    var list = o.members || store.members;

    if (!list.length) {
      el.innerHTML = '<tbody><tr><td>' +
        emptyState('🔍', 'Không có kết quả', 'Thử nới lỏng bộ lọc hoặc xoá từ khoá tìm kiếm.') +
        '</td></tr></tbody>';
      return;
    }

    var head = '<thead><tr>' + COLUMNS.map(function (c) {
      var isSorted = o.sortKey === c.key;
      var arrow = c.sortable
        ? '<span class="sort-arrow">' + (isSorted ? (o.sortDir === 'desc' ? '▼' : '▲') : '↕') + '</span>'
        : '';
      return '<th' + (c.sortable ? ' data-sort="' + c.key + '"' : '') +
        (isSorted ? ' aria-sort="' + (o.sortDir === 'desc' ? 'descending' : 'ascending') + '"' : '') +
        ' scope="col">' + U.esc(c.label) + arrow + '</th>';
    }).join('') + '</tr></thead>';

    var sorted = sortMembers(list, o.sortKey || 'generation', o.sortDir || 'asc');
    var rows = [];
    var lastGen = null;
    var index = 1;

    sorted.forEach(function (m) {
      if (o.groupByGeneration && m.generation !== lastGen) {
        lastGen = m.generation;
        var countInGen = sorted.filter(function (x) { return x.generation === lastGen; }).length;
        rows.push('<tr class="gen-divider"><td colspan="' + COLUMNS.length + '">Đời ' +
          lastGen + ' — ' + countInGen + ' người</td></tr>');
      }

      var father = store.get(m.father);
      var mother = store.get(m.mother);
      var spouses = store.spousesOf(m.id).map(function (r) { return r.member.name; });

      rows.push(
        '<tr data-member="' + U.escAttr(m.id) + '"' +
        (o.selectedId === m.id ? ' class="is-selected"' : '') + '>' +
        '<td>' + (index++) + '</td>' +
        '<td><div class="name-cell">' + avatar(m) + '<span>' + U.esc(m.name) +
        (m.title ? ' <span class="tag is-gold">' + U.esc(m.title) + '</span>' : '') +
        '</span></div></td>' +
        '<td>' + genderLabel(m.gender) + '</td>' +
        '<td>' + m.generation + '</td>' +
        '<td>' + U.esc(U.formatDate(m.birth)) + '</td>' +
        '<td>' + statusTag(m) + '</td>' +
        '<td>' + (father ? U.esc(father.name) : '—') + '</td>' +
        '<td>' + (mother ? U.esc(mother.name) : '—') + '</td>' +
        '<td>' + (spouses.length ? U.esc(spouses.join(', ')) : '—') + '</td>' +
        '<td style="max-width:230px;color:var(--text-faint);font-size:0.76rem">' +
        U.esc(U.truncate(m.note || '—', 70)) + '</td>' +
        '</tr>'
      );
    });

    el.innerHTML = head + '<tbody>' + rows.join('') + '</tbody>';
  };

  /* ---------- Lưới thẻ ---------- */

  V.renderCards = function (el, store, opts) {
    var o = opts || {};
    var list = o.members || store.members;

    if (!list.length) {
      el.innerHTML = emptyState('🔍', 'Không có kết quả', 'Thử đổi bộ lọc ở tab Danh sách.');
      return;
    }

    var sorted = sortMembers(list, 'generation', 'asc');
    el.innerHTML = sorted.map(function (m) {
      var meta = [];
      meta.push('Đời ' + m.generation);
      var span = U.lifespan(m);
      if (span) meta.push(span);
      var age = U.age(m);
      if (age !== null) meta.push(m.death ? 'thọ ' + age + ' tuổi' : age + ' tuổi');

      return '<button type="button" class="person-card" data-member="' + U.escAttr(m.id) + '">' +
        avatar(m, 'avatar-lg') +
        '<div class="pc-body">' +
        '<div class="pc-name">' + U.esc(m.name) + '</div>' +
        '<div class="pc-meta">' + U.esc(meta.join(' · ')) + '</div>' +
        (m.occupation ? '<div class="pc-meta">' + U.esc(m.occupation) + '</div>' : '') +
        (m.note ? '<div class="pc-note">' + U.esc(m.note) + '</div>' : '') +
        (m.tags.length ? '<div style="margin-top:6px">' + m.tags.map(function (t) {
          return '<span class="tag">' + U.esc(t) + '</span>';
        }).join('') + '</div>' : '') +
        '</div></button>';
    }).join('');
  };

  /* ---------- Thống kê ---------- */

  V.renderStats = function (el, store) {
    if (!store.members.length) {
      el.innerHTML = emptyState('📊', 'Chưa có dữ liệu', 'Thêm thành viên hoặc nạp dữ liệu mẫu để xem thống kê.');
      return;
    }

    var s = store.stats();
    var cards = [
      { icon: '👥', value: s.total, label: 'Tổng thành viên' },
      { icon: '👨', value: s.male, label: 'Nam giới' },
      { icon: '👩', value: s.female, label: 'Nữ giới' },
      { icon: '🌿', value: s.generations, label: 'Số đời' },
      { icon: '💑', value: s.couples, label: 'Cặp vợ chồng' },
      { icon: '❤️', value: s.alive, label: 'Còn sống' },
      { icon: '🕊️', value: s.deceased, label: 'Đã mất' },
      { icon: '📷', value: s.withPhoto, label: 'Có ảnh' }
    ];

    var html = '<div class="stats-grid">' + cards.map(function (c) {
      return '<div class="stat-card">' +
        '<div class="stat-icon">' + c.icon + '</div>' +
        '<div class="stat-value">' + c.value + '</div>' +
        '<div class="stat-label">' + U.esc(c.label) + '</div>' +
        '</div>';
    }).join('') + '</div>';

    // Phân bố theo đời
    var gens = Array.from(s.byGeneration.keys()).sort(function (a, b) { return a - b; });
    var maxCount = Math.max.apply(null, gens.map(function (g) { return s.byGeneration.get(g); }));
    html += '<div class="panel"><div class="section-title">Phân bố theo đời</div>' +
      gens.map(function (g) {
        var n = s.byGeneration.get(g);
        return '<div class="bar-row">' +
          '<span class="bar-label">Đời ' + g + '</span>' +
          '<span class="bar-track"><span class="bar-fill" style="width:' +
          Math.round(n / maxCount * 100) + '%"></span></span>' +
          '<span class="bar-value">' + n + '</span>' +
          '</div>';
      }).join('') + '</div>';

    // Chỉ số tổng hợp
    var facts = [
      ['Đời xa nhất ghi nhận', s.maxGeneration ? 'Đời ' + s.maxGeneration : '—'],
      ['Tuổi thọ trung bình (người đã mất)', s.avgLifespan !== null ? s.avgLifespan + ' tuổi' : 'Chưa đủ dữ liệu'],
      ['Người thọ nhất', s.oldest !== null ? s.oldest + ' tuổi' : '—'],
      ['Số con trung bình mỗi cặp có con', s.avgChildren !== null ? s.avgChildren : '—'],
      ['Năm sinh sớm nhất', s.earliestBirth || '—'],
      ['Năm sinh gần nhất', s.latestBirth || '—']
    ];
    html += '<div class="panel"><div class="section-title">Chỉ số tổng hợp</div><dl>' +
      facts.map(function (f) {
        return '<div class="detail-row"><dt style="min-width:230px">' + U.esc(f[0]) +
          '</dt><dd>' + U.esc(String(f[1])) + '</dd></div>';
      }).join('') + '</dl></div>';

    // Gia đình đông con nhất
    var families = store.members.map(function (m) {
      return { member: m, count: store.childrenOf(m.id).length };
    }).filter(function (f) { return f.count > 1; })
      .sort(function (a, b) { return b.count - a.count; })
      .slice(0, 5);

    if (families.length) {
      html += '<div class="panel"><div class="section-title">Người có nhiều con nhất</div>' +
        families.map(function (f) {
          return '<button type="button" class="relation-chip" data-member="' + U.escAttr(f.member.id) + '">' +
            avatar(f.member) + '<span>' + U.esc(f.member.name) + '</span>' +
            '<span class="rc-role">' + f.count + ' người con</span></button>';
        }).join('') + '</div>';
    }

    el.innerHTML = html;
  };

  /* ---------- Ngày giỗ ---------- */

  var MONTH_NAMES = ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'];

  V.renderAnniversaries = function (el, store, days) {
    var horizon = days || 180;
    var list = store.upcomingAnniversaries(horizon);

    var intro = '<div class="section-title">Ngày giỗ trong ' + horizon + ' ngày tới</div>' +
      '<p style="font-size:0.82rem;color:var(--text-faint);margin-bottom:16px">' +
      'Ngày giỗ được tính theo <strong>âm lịch</strong> — app tự quy đổi ngày mất dương lịch ' +
      'sang ngày âm rồi tìm ngày dương tương ứng của năm nay. Tháng thiếu (29 ngày) sẽ lùi ngày 30 về 29.</p>';

    if (!store.members.some(function (m) { return m.death; })) {
      el.innerHTML = intro + emptyState('🕊️', 'Chưa có ngày mất nào được ghi',
        'Điền ngày mất cho các cụ đã khuất, app sẽ tự nhắc ngày giỗ theo âm lịch.');
      return;
    }

    if (!list.length) {
      el.innerHTML = intro + emptyState('📅', 'Không có ngày giỗ nào sắp tới',
        'Trong ' + horizon + ' ngày tới không có ngày giỗ nào của dòng họ.');
      return;
    }

    el.innerHTML = intro + '<div class="anniv-list">' + list.map(function (a) {
      var p = U.parseDate(a.date);
      var soon = a.daysAway <= 14;
      var away = a.daysAway === 0 ? 'Hôm nay' :
        a.daysAway === 1 ? 'Ngày mai' : 'Còn ' + a.daysAway + ' ngày';

      return '<button type="button" class="anniv-item' + (soon ? ' is-soon' : '') +
        '" data-member="' + U.escAttr(a.member.id) + '">' +
        '<span class="anniv-date"><span class="ad-day">' + p.d + '</span>' +
        '<span class="ad-month">' + MONTH_NAMES[p.m - 1] + '</span></span>' +
        avatar(a.member) +
        '<span class="anniv-body">' +
        '<span class="ab-name">' + U.esc(a.member.name) + '</span>' +
        '<span class="ab-meta">Giỗ lần thứ ' + a.times + ' · ' + U.esc(a.lunarLabel) +
        ' · năm ' + U.esc(a.canChi) + '</span>' +
        '</span>' +
        '<span class="anniv-away">' + away + '</span>' +
        '</button>';
    }).join('') + '</div>';
  };

  /* ---------- Kiểm tra dữ liệu ---------- */

  V.renderIssues = function (el, store) {
    var issues = store.validate();

    if (!store.members.length) {
      el.innerHTML = emptyState('✅', 'Chưa có dữ liệu để kiểm tra', 'Thêm thành viên trước đã.');
      return;
    }

    if (!issues.length) {
      el.innerHTML = '<div class="section-title">Kiểm tra toàn vẹn dữ liệu</div>' +
        emptyState('✅', 'Dữ liệu sạch', 'Không phát hiện lỗi hay điểm đáng ngờ nào trong ' +
          store.members.length + ' bản ghi.');
      return;
    }

    var errors = issues.filter(function (i) { return i.level === 'error'; });
    var warns = issues.filter(function (i) { return i.level === 'warn'; });

    var html = '<div class="section-title">Kiểm tra toàn vẹn dữ liệu</div>' +
      '<p style="font-size:0.82rem;color:var(--text-faint);margin-bottom:16px">' +
      'Phát hiện <strong>' + errors.length + ' lỗi</strong> và <strong>' + warns.length +
      ' cảnh báo</strong>. Lỗi là mâu thuẫn chắc chắn sai; cảnh báo chỉ là dấu hiệu đáng ngờ — ' +
      'nếu thực tế đúng như vậy thì bỏ qua được. Bấm vào từng dòng để mở hồ sơ.</p>';

    function block(title, items) {
      if (!items.length) return '';
      return '<div class="panel"><div class="section-title">' + U.esc(title) + '</div>' +
        items.map(function (i) {
          return '<button type="button" class="issue-item is-' + i.level +
            '" data-member="' + U.escAttr(i.memberId) + '">' +
            '<span class="issue-badge">' + (i.level === 'error' ? 'Lỗi' : 'Ngờ') + '</span>' +
            '<span class="issue-body">' +
            '<span class="issue-who">' + U.esc(i.name || '#' + i.memberId) + '</span>' +
            '<span class="issue-msg">' + U.esc(i.message) + '</span>' +
            '</span></button>';
        }).join('') + '</div>';
    }

    el.innerHTML = html + block('Lỗi cần sửa', errors) + block('Cảnh báo', warns);
  };

  /* ---------- Bảng chi tiết ---------- */

  function detailRow(label, value) {
    if (!value) return '';
    return '<div class="detail-row"><dt>' + U.esc(label) + '</dt><dd>' + U.esc(value) + '</dd></div>';
  }

  function relationChip(member, role) {
    return '<button type="button" class="relation-chip" data-member="' + U.escAttr(member.id) + '">' +
      avatar(member) +
      '<span>' + U.esc(member.name) + '</span>' +
      '<span class="rc-role">' + U.esc(role) + '</span>' +
      '</button>';
  }

  /** Vẽ nội dung bảng chi tiết cho một thành viên. */
  V.renderDetail = function (heads, bodies, actions, store, member) {
    var age = U.age(member);
    var meta = ['Đời ' + member.generation, genderLabel(member.gender)];
    if (age !== null) meta.push(member.death ? 'thọ ' + age + ' tuổi' : age + ' tuổi');

    heads.innerHTML = avatar(member, 'avatar-lg') +
      '<div class="dh-body">' +
      '<h2>' + U.esc(member.name) + '</h2>' +
      (member.title ? '<div class="dh-meta">' + U.esc(member.title) + '</div>' : '') +
      '<div class="dh-meta">' + U.esc(meta.join(' · ')) + '</div>' +
      '<div style="margin-top:6px">' + statusTag(member) +
      member.tags.map(function (t) { return '<span class="tag">' + U.esc(t) + '</span>'; }).join('') +
      '</div></div>';

    var html = '';

    /* Thông tin cá nhân */
    var personal =
      detailRow('Tên gọi khác', member.aka) +
      detailRow('Ngày sinh', member.birth ? U.formatDate(member.birth) : '') +
      (member.birth ? detailRow('Sinh (âm lịch)', global.FTLunar.formatISO(member.birth, true)) : '') +
      detailRow('Ngày mất', member.death ? U.formatDate(member.death) : '') +
      (member.death ? detailRow('Giỗ (âm lịch)', global.FTLunar.formatISO(member.death, false)) : '') +
      detailRow('Nghề nghiệp', member.occupation) +
      detailRow('Nguyên quán', member.homeTown) +
      detailRow('Địa chỉ', member.address) +
      detailRow('Điện thoại', member.phone) +
      detailRow('Email', member.email) +
      detailRow('Nơi an táng', member.burial) +
      detailRow('Mã số', '#' + member.id);
    if (personal) {
      html += '<div class="detail-group"><h3>Thông tin</h3><dl>' + personal + '</dl></div>';
    }

    /* Ngày giỗ kế tiếp */
    if (member.death) {
      var next = global.FTLunar.nextAnniversary(member.death);
      if (next) {
        var away = U.daysBetween(U.today(), next.date);
        html += '<div class="detail-group"><h3>Ngày giỗ kế tiếp</h3><dl>' +
          detailRow('Dương lịch', U.formatDate(next.date)) +
          detailRow('Năm âm lịch', next.canChi) +
          detailRow('Giỗ lần thứ', String(next.times)) +
          detailRow('Còn', away === 0 ? 'Hôm nay' : away + ' ngày') +
          '</dl></div>';
      }
    }

    /* Quan hệ */
    var rel = '';
    var father = store.get(member.father);
    var mother = store.get(member.mother);
    if (father) rel += relationChip(father, 'Cha');
    if (mother) rel += relationChip(mother, 'Mẹ');

    store.spousesOf(member.id).forEach(function (r) {
      var role = r.member.gender === 'female' ? 'Vợ' : 'Chồng';
      rel += relationChip(r.member, r.status === 'divorced' ? role + ' (ly hôn)' : role);
    });

    store.siblingsOf(member.id).forEach(function (s) {
      rel += relationChip(s, 'Anh/chị/em');
    });

    var children = store.childrenOf(member.id);
    children.forEach(function (c) {
      rel += relationChip(c, c.gender === 'female' ? 'Con gái' : 'Con trai');
    });

    if (rel) {
      html += '<div class="detail-group"><h3>Quan hệ trực tiếp</h3>' + rel + '</div>';
    }

    /* Hậu duệ */
    var desc = store.descendantsOf(member.id);
    if (desc.size) {
      html += '<div class="detail-group"><h3>Hậu duệ</h3><dl>' +
        detailRow('Tổng số con cháu', String(desc.size)) +
        detailRow('Số người con', String(children.length)) +
        '</dl></div>';
    }

    /* Ghi chú */
    if (member.note) {
      html += '<div class="detail-group"><h3>Ghi chú</h3>' +
        '<p style="font-size:0.85rem;color:var(--text-dim);white-space:pre-wrap">' +
        U.esc(member.note) + '</p></div>';
    }

    bodies.innerHTML = html;

    actions.innerHTML =
      '<button class="btn btn-gold btn-sm" data-detail-action="edit">' +
      '<svg class="icon"><use href="#i-edit"></use></svg> Sửa</button>' +
      '<button class="btn btn-ghost btn-sm" data-detail-action="add-child">' +
      '<svg class="icon"><use href="#i-plus"></use></svg> Thêm con</button>' +
      '<button class="btn btn-ghost btn-sm" data-detail-action="add-spouse">' +
      '<svg class="icon"><use href="#i-plus"></use></svg> Thêm vợ/chồng</button>' +
      '<button class="btn btn-ghost btn-sm" data-detail-action="focus">' +
      '<svg class="icon"><use href="#i-focus"></use></svg> Xem nhánh</button>' +
      '<button class="btn btn-ghost btn-sm" data-detail-action="relation">' +
      '<svg class="icon"><use href="#i-link"></use></svg> Xưng hô</button>' +
      '<button class="btn btn-danger btn-sm" data-detail-action="delete">' +
      '<svg class="icon"><use href="#i-trash"></use></svg> Xoá</button>';
  };

  global.FTViews = V;
})(window);
