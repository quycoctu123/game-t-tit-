/* =========================================================
 * tree.js — Dựng và vẽ sơ đồ cây gia phả
 *
 * Bố cục dùng thuật toán "tidy tree" hai lượt:
 *   1. measure() — tính bề rộng của từng nhánh từ dưới lên.
 *   2. place()   — đặt toạ độ từ trên xuống, cha nằm giữa các con.
 * Nhờ vậy các nhánh không bao giờ chồng lên nhau, kể cả khi một
 * nhánh rộng hơn nhánh kia rất nhiều.
 *
 * Một "unit" (hộ) gồm người mang huyết thống (anchor) và những
 * người kết hôn vào dòng họ. Người có cha/mẹ trong dữ liệu luôn
 * được làm anchor của hộ riêng để không bị vẽ trùng.
 * ========================================================= */
(function (global) {
  'use strict';

  var U = global.FTUtils;

  var LAYOUT = {
    cardW: 168,
    cardH: 96,
    spouseGap: 24,
    unitGap: 32,
    rowGap: 78,
    padding: 60
  };

  /* ---------- Dựng cấu trúc hộ ---------- */

  /**
   * Nhóm thành viên thành các hộ và nối quan hệ cha-con giữa các hộ.
   * `visible` (tuỳ chọn) là Set id giới hạn phạm vi hiển thị.
   */
  function buildUnits(store, visible) {
    var inScope = function (m) {
      return m && (!visible || visible.has(m.id));
    };

    var pool = store.members.filter(inScope).slice().sort(function (a, b) {
      return a.generation - b.generation || global.FTStore.compareByBirth(a, b);
    });

    var unitOfMember = new Map();  // id -> unit (nơi người đó được vẽ)
    var anchorUnit = new Map();    // id -> unit mà người đó làm anchor
    var units = [];

    function hasParentInScope(m) {
      var f = store.get(m.father);
      var mo = store.get(m.mother);
      return inScope(f) || inScope(mo);
    }

    pool.forEach(function (m) {
      if (unitOfMember.has(m.id)) return;

      var unit = {
        id: 'u-' + m.id,
        anchor: m,
        cards: [m],
        children: [],
        parent: null,
        collapsed: false,
        depth: 0, x: 0, y: 0, w: 0, ownW: 0, ownX: 0
      };
      unitOfMember.set(m.id, unit);
      anchorUnit.set(m.id, unit);

      // Người kết hôn vào dòng họ (không có cha/mẹ trong phạm vi) được
      // vẽ chung hộ. Người có cha/mẹ sẽ có hộ riêng dưới cha mẹ họ.
      store.spousesOf(m.id).forEach(function (rel) {
        var sp = rel.member;
        if (!inScope(sp) || unitOfMember.has(sp.id)) return;
        if (hasParentInScope(sp)) return;
        unit.cards.push(sp);
        unitOfMember.set(sp.id, unit);
      });

      units.push(unit);
    });

    // Nối hộ con vào hộ cha mẹ.
    units.forEach(function (unit) {
      var m = unit.anchor;
      var father = store.get(m.father);
      var mother = store.get(m.mother);
      var fUnit = inScope(father) ? unitOfMember.get(father.id) : null;
      var mUnit = inScope(mother) ? unitOfMember.get(mother.id) : null;

      // Ưu tiên hộ chứa cả cha lẫn mẹ; nếu không thì theo bên nội.
      var target = null;
      if (fUnit && mUnit && fUnit === mUnit) target = fUnit;
      else target = fUnit || mUnit;

      if (target && target !== unit) {
        unit.parent = target;
        target.children.push(unit);
      }
    });

    // Sắp con theo năm sinh để đúng thứ tự anh — em.
    units.forEach(function (u) {
      u.children.sort(function (a, b) {
        return global.FTStore.compareByBirth(a.anchor, b.anchor);
      });
    });

    var roots = units.filter(function (u) { return !u.parent; });
    roots.sort(function (a, b) {
      return a.anchor.generation - b.anchor.generation ||
        global.FTStore.compareByBirth(a.anchor, b.anchor);
    });

    return { units: units, roots: roots, unitOfMember: unitOfMember, anchorUnit: anchorUnit };
  }

  /* ---------- Bố cục ---------- */

  function ownWidth(unit) {
    var n = unit.cards.length;
    return n * LAYOUT.cardW + (n - 1) * LAYOUT.spouseGap;
  }

  function visibleChildren(unit) {
    return unit.collapsed ? [] : unit.children;
  }

  /** Lượt 1: tính bề rộng nhánh. */
  function measure(unit, seen) {
    if (seen.has(unit)) return 0; // chặn vòng lặp do dữ liệu hỏng
    seen.add(unit);

    unit.ownW = ownWidth(unit);
    var kids = visibleChildren(unit);
    if (!kids.length) {
      unit.w = unit.ownW;
      return unit.w;
    }
    var total = 0;
    kids.forEach(function (k, i) {
      total += measure(k, seen);
      if (i > 0) total += LAYOUT.unitGap;
    });
    unit.w = Math.max(unit.ownW, total);
    return unit.w;
  }

  /** Điểm nối phía trên hộ — luôn là tim thẻ của anchor. */
  function anchorX(unit) {
    return unit.ownX + LAYOUT.cardW / 2;
  }

  /** Điểm thả xuống các con — tim của hộ (giữa vợ chồng). */
  function marriageX(unit) {
    return unit.ownX + unit.ownW / 2;
  }

  /** Lượt 2: đặt toạ độ. */
  function place(unit, x, depth, seen) {
    if (seen.has(unit)) return;
    seen.add(unit);

    unit.depth = depth;
    unit.x = x;
    unit.y = depth * (LAYOUT.cardH + LAYOUT.rowGap);

    var kids = visibleChildren(unit);
    if (!kids.length) {
      unit.ownX = x + (unit.w - unit.ownW) / 2;
      return;
    }

    var childrenW = 0;
    kids.forEach(function (k, i) {
      childrenW += k.w;
      if (i > 0) childrenW += LAYOUT.unitGap;
    });

    var cursor = x + (unit.w - childrenW) / 2;
    kids.forEach(function (k) {
      place(k, cursor, depth + 1, seen);
      cursor += k.w + LAYOUT.unitGap;
    });

    // Đặt cha mẹ vào giữa dải nối các con.
    var first = anchorX(kids[0]);
    var last = anchorX(kids[kids.length - 1]);
    var center = (first + last) / 2;
    unit.ownX = center - unit.ownW / 2;
    // Không để hộ tràn ra ngoài phạm vi nhánh của chính nó.
    unit.ownX = Math.max(x, Math.min(unit.ownX, x + unit.w - unit.ownW));
  }

  /**
   * Tính bố cục hoàn chỉnh. Trả { units, roots, width, height }.
   */
  function layout(store, options) {
    var opts = options || {};
    var built = buildUnits(store, opts.visible);

    if (opts.collapsed && opts.collapsed.size) {
      built.units.forEach(function (u) {
        u.collapsed = opts.collapsed.has(u.anchor.id);
      });
    }

    var measured = new Set();
    built.roots.forEach(function (r) { measure(r, measured); });

    var placed = new Set();
    var cursor = LAYOUT.padding;
    built.roots.forEach(function (r) {
      place(r, cursor, 0, placed);
      cursor += r.w + LAYOUT.unitGap * 2;
    });

    // Hộ không nằm trong nhánh nào (dữ liệu rời rạc) vẫn phải hiển thị.
    var orphans = built.units.filter(function (u) { return !placed.has(u); });
    if (orphans.length) {
      var maxDepth = 0;
      built.units.forEach(function (u) {
        if (placed.has(u)) maxDepth = Math.max(maxDepth, u.depth);
      });
      orphans.forEach(function (u) {
        u.ownW = ownWidth(u);
        u.w = u.ownW;
        u.depth = maxDepth + 1;
        u.y = u.depth * (LAYOUT.cardH + LAYOUT.rowGap);
        u.x = cursor;
        u.ownX = cursor;
        cursor += u.w + LAYOUT.unitGap;
      });
    }

    var width = LAYOUT.padding;
    var height = 0;
    built.units.forEach(function (u) {
      width = Math.max(width, u.ownX + u.ownW);
      height = Math.max(height, u.y + LAYOUT.cardH);
    });

    return {
      units: built.units,
      roots: built.roots,
      unitOfMember: built.unitOfMember,
      width: width + LAYOUT.padding,
      height: height + LAYOUT.padding
    };
  }

  /* ---------- Vẽ ---------- */

  function cardX(unit, index) {
    return unit.ownX + index * (LAYOUT.cardW + LAYOUT.spouseGap);
  }

  function renderCard(member, x, y, store, opts) {
    var classes = ['tree-card', member.gender];
    if (member.death) classes.push('is-deceased');
    if (opts.selectedId === member.id) classes.push('is-selected');
    if (opts.highlight && opts.highlight.has(member.id)) classes.push('is-highlight');

    var avatar = member.photo
      ? '<img class="tc-photo" src="' + U.escAttr(member.photo) + '" alt="">'
      : '<span class="tc-initial">' + U.esc(U.initials(member.name)) + '</span>';

    var span = U.lifespan(member);
    var subtitle = member.title || member.occupation || '';
    var childCount = store.childrenOf(member.id).length;

    return '<div class="' + classes.join(' ') + '" data-member="' + U.escAttr(member.id) + '"' +
      ' style="left:' + Math.round(x) + 'px;top:' + Math.round(y) + 'px"' +
      ' tabindex="0" role="button"' +
      ' aria-label="' + U.escAttr(member.name + (span ? ', ' + span : '')) + '">' +
      '<div class="tc-avatar">' + avatar + '</div>' +
      '<div class="tc-body">' +
      '<div class="tc-name">' + U.esc(member.name) + '</div>' +
      (span ? '<div class="tc-dates">' + U.esc(span) + '</div>' : '') +
      (subtitle ? '<div class="tc-sub">' + U.esc(U.truncate(subtitle, 24)) + '</div>' : '') +
      '</div>' +
      '<span class="tc-gen">' + member.generation + '</span>' +
      (childCount ? '<span class="tc-kids" title="' + childCount + ' người con">' + childCount + '</span>' : '') +
      '</div>';
  }

  /**
   * Vẽ toàn bộ cây vào `container`.
   * opts: { selectedId, highlight:Set, collapsed:Set, visible:Set }
   */
  function render(container, store, options) {
    var opts = options || {};
    var model = layout(store, opts);

    var cards = [];
    var paths = [];
    var decorations = [];

    model.units.forEach(function (unit) {
      // Thẻ thành viên
      unit.cards.forEach(function (m, i) {
        cards.push(renderCard(m, cardX(unit, i), unit.y, store, opts));
      });

      // Vạch hôn nhân trong hộ
      for (var i = 1; i < unit.cards.length; i++) {
        var x1 = cardX(unit, i - 1) + LAYOUT.cardW;
        var x2 = cardX(unit, i);
        var my = unit.y + LAYOUT.cardH / 2;
        var status = (unit.anchor.spouses.find(function (s) {
          return s.id === unit.cards[i].id;
        }) || {}).status;
        paths.push('<path class="link link-marriage' + (status === 'divorced' ? ' is-divorced' : '') +
          '" d="M' + x1 + ' ' + my + ' H' + x2 + '"/>');
        decorations.push('<text class="link-heart" x="' + ((x1 + x2) / 2) + '" y="' + (my + 4) +
          '" text-anchor="middle">' + (status === 'divorced' ? '⚯' : '♥') + '</text>');
      }

      // Nối xuống các con
      var kids = visibleChildren(unit);
      if (kids.length) {
        var startX = marriageX(unit);
        var startY = unit.y + LAYOUT.cardH;
        var busY = startY + LAYOUT.rowGap / 2;
        paths.push('<path class="link" d="M' + startX + ' ' + startY + ' V' + busY + '"/>');

        var xs = kids.map(anchorX);
        var minX = Math.min.apply(null, xs.concat([startX]));
        var maxX = Math.max.apply(null, xs.concat([startX]));
        if (kids.length > 1 || Math.abs(xs[0] - startX) > 0.5) {
          paths.push('<path class="link" d="M' + minX + ' ' + busY + ' H' + maxX + '"/>');
        }
        kids.forEach(function (k) {
          paths.push('<path class="link" d="M' + anchorX(k) + ' ' + busY + ' V' + k.y + '"/>');
        });
      } else if (unit.children.length) {
        // Nhánh đang thu gọn — hiện nút bung.
        var count = countDescendantUnits(unit);
        decorations.push('<g class="expand-dot" data-expand="' + U.escAttr(unit.anchor.id) + '">' +
          '<circle cx="' + marriageX(unit) + '" cy="' + (unit.y + LAYOUT.cardH + 16) + '" r="12"/>' +
          '<text x="' + marriageX(unit) + '" y="' + (unit.y + LAYOUT.cardH + 20) +
          '" text-anchor="middle">' + count + '</text></g>');
      }
    });

    // Hôn nhân giữa hai hộ khác nhau (cả hai đều có cha mẹ trong cây).
    var drawn = new Set();
    model.units.forEach(function (unit) {
      unit.cards.forEach(function (m, i) {
        store.spousesOf(m.id).forEach(function (rel) {
          var other = rel.member;
          var otherUnit = model.unitOfMember.get(other.id);
          if (!otherUnit || otherUnit === unit) return;
          var key = [m.id, other.id].sort().join('-');
          if (drawn.has(key)) return;
          drawn.add(key);

          var oi = otherUnit.cards.indexOf(other);
          var ax = cardX(unit, i) + LAYOUT.cardW / 2;
          var bx = cardX(otherUnit, oi < 0 ? 0 : oi) + LAYOUT.cardW / 2;
          var ay = unit.y + LAYOUT.cardH;
          var by = otherUnit.y + LAYOUT.cardH;
          var midY = Math.max(ay, by) + 18;
          paths.push('<path class="link link-marriage is-remote" d="M' + ax + ' ' + ay +
            ' V' + midY + ' H' + bx + ' V' + by + '"/>');
        });
      });
    });

    container.innerHTML =
      '<svg class="tree-links" width="' + Math.ceil(model.width) + '" height="' + Math.ceil(model.height) + '" ' +
      'viewBox="0 0 ' + Math.ceil(model.width) + ' ' + Math.ceil(model.height) + '">' +
      paths.join('') + decorations.join('') +
      '</svg>' + cards.join('');
    container.style.width = Math.ceil(model.width) + 'px';
    container.style.height = Math.ceil(model.height) + 'px';

    return model;
  }

  function countDescendantUnits(unit) {
    var n = 0;
    var stack = unit.children.slice();
    var seen = new Set();
    while (stack.length) {
      var u = stack.pop();
      if (seen.has(u)) continue;
      seen.add(u);
      n += u.cards.length;
      stack = stack.concat(u.children);
    }
    return n;
  }

  /* ---------- Thu phóng & kéo thả ---------- */

  /**
   * Gắn khả năng kéo/zoom cho khung xem cây.
   * Trả về đối tượng điều khiển { zoomIn, zoomOut, reset, fit, centerOn, get }.
   */
  function attachViewport(viewport, canvas) {
    var state = { scale: 1, x: 0, y: 0 };
    var dragging = false;
    var start = null;
    var pinch = null;

    function apply() {
      canvas.style.transform =
        'translate(' + state.x + 'px,' + state.y + 'px) scale(' + state.scale + ')';
    }

    function clampScale(s) {
      return Math.min(2.5, Math.max(0.15, s));
    }

    /** Thu phóng quanh một điểm trên màn hình để không bị "trôi" nội dung. */
    function zoomAt(clientX, clientY, factor) {
      var rect = viewport.getBoundingClientRect();
      var px = clientX - rect.left;
      var py = clientY - rect.top;
      var next = clampScale(state.scale * factor);
      var ratio = next / state.scale;
      state.x = px - (px - state.x) * ratio;
      state.y = py - (py - state.y) * ratio;
      state.scale = next;
      apply();
    }

    viewport.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });

    viewport.addEventListener('pointerdown', function (e) {
      // Bỏ qua khi nhấn lên thẻ hoặc phần tử tương tác (nút màn hình chào,
      // nút bung nhánh…). Nếu không, việc bắt con trỏ để kéo sẽ nuốt mất
      // cú click, khiến các nút bên trong khung cây không bấm được.
      if (e.target.closest('.tree-card, button, a, select, input, [data-expand], [data-first]')) return;
      if (e.button !== 0) return; // chỉ kéo bằng chuột trái
      dragging = true;
      start = { x: e.clientX - state.x, y: e.clientY - state.y };
      viewport.setPointerCapture(e.pointerId);
      viewport.classList.add('is-dragging');
    });

    viewport.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      state.x = e.clientX - start.x;
      state.y = e.clientY - start.y;
      apply();
    });

    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (evt) {
      viewport.addEventListener(evt, function () {
        dragging = false;
        viewport.classList.remove('is-dragging');
      });
    });

    // Chụm hai ngón trên thiết bị cảm ứng.
    viewport.addEventListener('touchmove', function (e) {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      var dx = e.touches[0].clientX - e.touches[1].clientX;
      var dy = e.touches[0].clientY - e.touches[1].clientY;
      var dist = Math.hypot(dx, dy);
      var cx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      var cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      if (pinch) zoomAt(cx, cy, dist / pinch);
      pinch = dist;
    }, { passive: false });

    viewport.addEventListener('touchend', function () { pinch = null; });

    return {
      get: function () { return Object.assign({}, state); },
      set: function (next) {
        state.scale = clampScale(next.scale === undefined ? state.scale : next.scale);
        if (next.x !== undefined) state.x = next.x;
        if (next.y !== undefined) state.y = next.y;
        apply();
      },
      zoomIn: function () {
        var r = viewport.getBoundingClientRect();
        zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.2);
      },
      zoomOut: function () {
        var r = viewport.getBoundingClientRect();
        zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.2);
      },
      reset: function () {
        state.scale = 1;
        state.x = 0;
        state.y = 0;
        apply();
      },
      /** Thu nhỏ vừa khít khung nhìn. */
      fit: function (contentW, contentH) {
        var r = viewport.getBoundingClientRect();
        if (!contentW || !contentH || !r.width) return;
        var scale = clampScale(Math.min(r.width / contentW, r.height / contentH) * 0.94);
        state.scale = scale;
        state.x = (r.width - contentW * scale) / 2;
        state.y = (r.height - contentH * scale) / 2;
        apply();
      },
      /** Đưa một thẻ ra giữa khung nhìn. */
      centerOn: function (el) {
        if (!el) return;
        var r = viewport.getBoundingClientRect();
        var left = parseFloat(el.style.left) || 0;
        var top = parseFloat(el.style.top) || 0;
        state.x = r.width / 2 - (left + LAYOUT.cardW / 2) * state.scale;
        state.y = r.height / 3 - (top + LAYOUT.cardH / 2) * state.scale;
        apply();
      }
    };
  }

  global.FTTree = {
    LAYOUT: LAYOUT,
    layout: layout,
    render: render,
    buildUnits: buildUnits,
    attachViewport: attachViewport
  };
})(window);
