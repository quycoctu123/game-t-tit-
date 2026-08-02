/* =========================================================
 * kinship.js — Tính xưng hô theo quan hệ họ hàng Việt Nam
 *
 * Cách làm: tìm tổ tiên chung gần nhất của hai người, đo số đời
 * đi lên (`up`) và đi xuống (`down`), rồi tra bảng xưng hô. Bên nội
 * hay bên ngoại được xác định bằng bước đi đầu tiên (qua cha hay mẹ).
 *
 * Xưng hô tiếng Việt thay đổi theo vùng miền; bảng dưới đây dùng
 * cách gọi phổ thông miền Bắc, có ghi chú thêm khi cần.
 * ========================================================= */
(function (global) {
  'use strict';

  var U = global.FTUtils;

  /** Tên gọi các đời tổ tiên tính từ bản thân đi lên. */
  var ANCESTOR_TERMS = [
    null,
    { male: 'Cha', female: 'Mẹ' },
    { male: 'Ông', female: 'Bà' },
    { male: 'Cụ ông', female: 'Cụ bà' },
    { male: 'Kỵ ông', female: 'Kỵ bà' }
  ];

  /** Tên gọi các đời con cháu tính từ bản thân đi xuống. */
  var DESCENDANT_TERMS = [
    null,
    { male: 'Con trai', female: 'Con gái' },
    { male: 'Cháu', female: 'Cháu' },
    { male: 'Chắt', female: 'Chắt' },
    { male: 'Chút', female: 'Chút' },
    { male: 'Chít', female: 'Chít' }
  ];

  function genderOf(m) {
    return m.gender === 'female' ? 'female' : 'male';
  }

  /**
   * So sánh tuổi: trả 1 nếu a hơn tuổi b, -1 nếu kém, 0 nếu không rõ.
   */
  function olderThan(a, b) {
    var ya = U.parseDate(a.birth);
    var yb = U.parseDate(b.birth);
    if (!ya || !yb) return 0;
    if (ya.y !== yb.y) return ya.y < yb.y ? 1 : -1;
    if (ya.m !== yb.m) return ya.m < yb.m ? 1 : -1;
    if (ya.d !== yb.d) return ya.d < yb.d ? 1 : -1;
    return 0;
  }

  /**
   * BFS lên tổ tiên. Trả Map id -> { dist, prev, side }.
   * `side` là 'noi' nếu bước đầu tiên đi qua cha, 'ngoai' nếu qua mẹ.
   * Bao gồm cả chính `startId` với dist = 0.
   */
  function ancestorMap(store, startId) {
    var out = new Map();
    out.set(String(startId), { dist: 0, prev: null, side: null });
    var queue = [String(startId)];
    var guard = 0;

    while (queue.length && guard++ < 20000) {
      var id = queue.shift();
      var info = out.get(id);
      var m = store.get(id);
      if (!m) continue;

      [['father', 'noi'], ['mother', 'ngoai']].forEach(function (pair) {
        var pid = m[pair[0]];
        if (!pid || !store.has(pid) || out.has(pid)) return;
        out.set(pid, {
          dist: info.dist + 1,
          prev: id,
          // Bên nội/ngoại luôn tính theo bước đầu tiên rời khỏi bản thân.
          side: info.dist === 0 ? pair[1] : info.side
        });
        queue.push(pid);
      });
    }
    return out;
  }

  /** Dựng lại chuỗi id từ `id` ngược về gốc của bản đồ tổ tiên. */
  function pathTo(map, id) {
    var chain = [];
    var cur = id;
    var guard = 0;
    while (cur && guard++ < 200) {
      chain.push(cur);
      var info = map.get(cur);
      if (!info || !info.prev) break;
      cur = info.prev;
    }
    return chain.reverse(); // từ bản thân -> tổ tiên
  }

  /**
   * Tìm tổ tiên chung gần nhất giữa hai người.
   * Trả { id, up, down, sideFrom, sideTo } hoặc null.
   */
  function commonAncestor(store, fromId, toId) {
    var mapA = ancestorMap(store, fromId);
    var mapB = ancestorMap(store, toId);
    var best = null;

    mapA.forEach(function (infoA, id) {
      var infoB = mapB.get(id);
      if (!infoB) return;
      var total = infoA.dist + infoB.dist;
      if (!best || total < best.total ||
        (total === best.total && infoA.dist < best.up)) {
        best = {
          id: id,
          up: infoA.dist,
          down: infoB.dist,
          total: total,
          sideFrom: infoA.side,
          sideTo: infoB.side
        };
      }
    });

    if (best) {
      best.pathFrom = pathTo(mapA, best.id);
      best.pathTo = pathTo(mapB, best.id).reverse(); // tổ tiên -> đích
    }
    return best;
  }

  /* ---------- Bảng xưng hô ---------- */

  /**
   * Xưng hô cho anh/chị/em ruột (up = 1, down = 1).
   */
  function siblingTerm(store, from, to, ancestorId) {
    var g = genderOf(to);
    var cmp = olderThan(to, from);
    var base;
    if (cmp > 0) base = g === 'female' ? 'Chị' : 'Anh';
    else if (cmp < 0) base = g === 'female' ? 'Em gái' : 'Em trai';
    else base = g === 'female' ? 'Chị/Em gái' : 'Anh/Em trai';

    // Cùng cha khác mẹ (hoặc ngược lại) thì nói rõ.
    var shareFather = from.father && from.father === to.father;
    var shareMother = from.mother && from.mother === to.mother;
    if (shareFather && shareMother) return base + ' ruột';
    if (shareFather) return base + ' cùng cha khác mẹ';
    if (shareMother) return base + ' cùng mẹ khác cha';
    return base + ' ruột';
  }

  /**
   * Xưng hô cho anh/chị/em của cha mẹ (up = 2, down = 1).
   * `linkParent` là cha hoặc mẹ của `from` nằm trên đường đi.
   */
  function uncleAuntTerm(store, from, to, side, linkParentId) {
    var linkParent = store.get(linkParentId);
    var g = genderOf(to);
    var cmp = linkParent ? olderThan(to, linkParent) : 0;

    if (side === 'noi') {
      if (g === 'male') {
        if (cmp > 0) return 'Bác (anh của cha)';
        if (cmp < 0) return 'Chú (em của cha)';
        return 'Bác/Chú (bên nội)';
      }
      if (cmp > 0) return 'Bác gái (chị của cha)';
      if (cmp < 0) return 'Cô (em gái của cha)';
      return 'Cô/Bác gái (bên nội)';
    }

    // Bên ngoại
    if (g === 'male') {
      if (cmp > 0) return 'Bác (anh của mẹ)';
      if (cmp < 0) return 'Cậu (em của mẹ)';
      return 'Bác/Cậu (bên ngoại)';
    }
    if (cmp > 0) return 'Bác gái (chị của mẹ)';
    if (cmp < 0) return 'Dì (em gái của mẹ)';
    return 'Dì/Bác gái (bên ngoại)';
  }

  function sideLabel(side) {
    if (side === 'noi') return 'bên nội';
    if (side === 'ngoai') return 'bên ngoại';
    return '';
  }

  /**
   * Xưng hô cháu nội hay cháu ngoại: tuỳ con trai hay con gái sinh ra.
   * `chain` là đường đi từ tổ tiên xuống đích.
   */
  function grandchildSide(store, chain) {
    // chain[0] là bản thân, chain[1] là người con nối dòng.
    var link = store.get(chain[1]);
    if (!link) return '';
    return genderOf(link) === 'female' ? 'ngoại' : 'nội';
  }

  /* ---------- API chính ---------- */

  var K = {};

  /**
   * Mô tả quan hệ: `to` là gì của `from`.
   * Trả { label, detail, path } — `path` là mảng id để vẽ đường quan hệ.
   */
  K.describe = function (store, fromId, toId) {
    var from = store.get(fromId);
    var to = store.get(toId);
    if (!from || !to) return null;
    if (from.id === to.id) {
      return { label: 'Chính là người này', detail: '', path: [from.id] };
    }

    // 1. Vợ/chồng trực tiếp
    var direct = from.spouses.find(function (s) { return s.id === to.id; });
    if (direct) {
      var term = genderOf(to) === 'female' ? 'Vợ' : 'Chồng';
      return {
        label: direct.status === 'divorced' ? term + ' (đã ly hôn)' : term,
        detail: 'Quan hệ hôn nhân trực tiếp',
        path: [from.id, to.id]
      };
    }

    // 2. Quan hệ huyết thống
    var blood = K.bloodRelation(store, from, to);
    if (blood) return blood;

    // 3. Quan hệ thông gia: `to` là vợ/chồng của một người có họ với `from`.
    for (var i = 0; i < to.spouses.length; i++) {
      var sp = store.get(to.spouses[i].id);
      if (!sp) continue;
      var rel = K.bloodRelation(store, from, sp);
      if (rel) {
        var role = genderOf(to) === 'female' ? 'Vợ' : 'Chồng';
        return {
          label: role + ' của ' + lower(rel.label),
          detail: rel.detail,
          path: rel.path.concat([to.id])
        };
      }
    }

    // 4. `to` có họ với vợ/chồng của `from` — bên thông gia.
    for (var j = 0; j < from.spouses.length; j++) {
      var mySpouse = store.get(from.spouses[j].id);
      if (!mySpouse) continue;
      var rel2 = K.bloodRelation(store, mySpouse, to);
      if (rel2) {
        var suffix = genderOf(mySpouse) === 'female' ? 'bên vợ' : 'bên chồng';
        return {
          label: rel2.label + ' (' + suffix + ')',
          detail: 'Là ' + lower(rel2.label) + ' của ' + mySpouse.name,
          path: [from.id].concat(rel2.path)
        };
      }
    }

    return {
      label: 'Không xác định được quan hệ',
      detail: 'Hai người không có tổ tiên chung trong dữ liệu hiện có',
      path: []
    };
  };

  /**
   * Chỉ xét quan hệ huyết thống (qua cha/mẹ). Trả null nếu không có
   * tổ tiên chung.
   */
  K.bloodRelation = function (store, from, to) {
    var ca = commonAncestor(store, from.id, to.id);
    if (!ca) return null;

    var up = ca.up, down = ca.down;
    var g = genderOf(to);
    var fullPath = ca.pathFrom.concat(ca.pathTo.slice(1));
    var ancestorName = (store.get(ca.id) || {}).name || '';
    var detailBase = 'Tổ tiên chung gần nhất: ' + ancestorName +
      ' (lên ' + up + ' đời, xuống ' + down + ' đời)';

    function done(label, extra) {
      return { label: label, detail: extra || detailBase, path: fullPath };
    }

    // --- Trực hệ đi lên: to là tổ tiên của from ---
    if (down === 0) {
      if (up === 1) return done(g === 'female' ? 'Mẹ' : 'Cha');
      if (up === 2) {
        var side2 = ca.sideFrom === 'ngoai' ? 'ngoại' : 'nội';
        return done((g === 'female' ? 'Bà ' : 'Ông ') + side2);
      }
      if (up <= 4) return done(ANCESTOR_TERMS[up][g]);
      return done('Tổ đời thứ ' + up + ' (' + (g === 'female' ? 'bà' : 'ông') + ')');
    }

    // --- Trực hệ đi xuống: to là con cháu của from ---
    if (up === 0) {
      if (down === 1) return done(DESCENDANT_TERMS[1][g]);
      if (down === 2) {
        var side = grandchildSide(store, ca.pathTo);
        return done('Cháu ' + side + (g === 'female' ? ' (gái)' : ' (trai)'));
      }
      if (down <= 5) return done(DESCENDANT_TERMS[down][g]);
      return done('Hậu duệ đời thứ ' + down);
    }

    // --- Anh chị em ruột ---
    if (up === 1 && down === 1) {
      return done(siblingTerm(store, from, to, ca.id));
    }

    // --- Cháu ruột: con của anh chị em ---
    if (up === 1 && down >= 2) {
      if (down === 2) return done('Cháu ruột (con của anh/chị/em)');
      if (down === 3) return done('Chắt (cháu của anh/chị/em)');
      return done('Hậu duệ đời thứ ' + (down - 1) + ' của anh/chị/em');
    }

    // --- Cô, dì, chú, bác, cậu ---
    if (up === 2 && down === 1) {
      // Người nối dòng là cha hoặc mẹ của `from`.
      var linkParentId = ca.pathFrom[1];
      return done(uncleAuntTerm(store, from, to, ca.sideFrom, linkParentId));
    }

    // --- Anh chị em họ ---
    if (up === 2 && down === 2) {
      var cmp = olderThan(to, from);
      var base = cmp > 0
        ? (g === 'female' ? 'Chị họ' : 'Anh họ')
        : cmp < 0
          ? (g === 'female' ? 'Em họ (gái)' : 'Em họ (trai)')
          : (g === 'female' ? 'Chị/Em họ' : 'Anh/Em họ');
      var s = sideLabel(ca.sideFrom);
      return done(base + (s ? ' — ' + s : ''));
    }

    // --- Ông/bà trẻ: anh chị em của ông bà ---
    if (up === 3 && down === 1) {
      return done(g === 'female' ? 'Bà trẻ (chị/em của ông bà)' : 'Ông trẻ (anh/em của ông bà)');
    }

    if (up >= 3 && down === 2) {
      return done(g === 'female' ? 'Cô/Dì họ (xa)' : 'Chú/Bác họ (xa)');
    }

    if (up === 2 && down >= 3) {
      return done('Cháu họ (đời thứ ' + (down - 1) + ')');
    }

    // --- Họ hàng xa ---
    var degree = Math.max(up, down);
    return done('Họ hàng đời thứ ' + degree +
      (sideLabel(ca.sideFrom) ? ' — ' + sideLabel(ca.sideFrom) : ''));
  };

  /**
   * Mức độ "gần" của quan hệ, dùng để sắp xếp gợi ý (nhỏ hơn = gần hơn).
   */
  K.distance = function (store, fromId, toId) {
    var ca = commonAncestor(store, fromId, toId);
    return ca ? ca.total : Infinity;
  };

  function lower(str) {
    if (!str) return '';
    return str.charAt(0).toLowerCase() + str.slice(1);
  }

  K.ancestorMap = ancestorMap;
  K.commonAncestor = commonAncestor;

  global.FTKinship = K;
})(window);
