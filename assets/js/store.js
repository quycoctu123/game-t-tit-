/* =========================================================
 * store.js — Tầng dữ liệu gia phả
 *
 * Chịu trách nhiệm: chuẩn hoá dữ liệu, chỉ mục quan hệ, kiểm tra
 * toàn vẹn, hoàn tác/làm lại, lưu localStorage, nhập/xuất.
 *
 * Mọi thay đổi đều đi qua `commit()` để đảm bảo: chỉ mục được dựng
 * lại, ảnh chụp hoàn tác được ghi, dữ liệu được lưu và UI được báo.
 * ========================================================= */
(function (global) {
  'use strict';

  var U = global.FTUtils;
  var STORAGE_KEY = 'familyTreeData';
  var SETTINGS_KEY = 'familyTreeSettings';
  var SCHEMA_VERSION = 2;
  var UNDO_LIMIT = 50;

  /* ---------- Mẫu thành viên rỗng ---------- */

  function blankMember() {
    return {
      id: '',
      name: '',
      aka: '',
      gender: 'male',
      generation: 1,
      birth: '',
      death: '',
      father: '',
      mother: '',
      spouses: [],
      title: '',
      occupation: '',
      homeTown: '',
      address: '',
      phone: '',
      email: '',
      burial: '',
      photo: '',
      tags: [],
      note: ''
    };
  }

  /**
   * Chuẩn hoá một bản ghi bất kỳ về đúng schema hiện tại.
   * Chấp nhận cả định dạng cũ (spouse dạng chuỗi) để không vỡ dữ liệu
   * người dùng đã xuất từ phiên bản trước.
   */
  function normalizeMember(raw) {
    var m = blankMember();
    if (!raw || typeof raw !== 'object') return m;

    m.id = String(raw.id === undefined || raw.id === null ? '' : raw.id).trim();
    m.name = String(raw.name || '').trim();
    m.aka = String(raw.aka || raw.nickname || '').trim();
    m.gender = raw.gender === 'female' ? 'female' : (raw.gender === 'other' ? 'other' : 'male');

    var gen = parseInt(raw.generation, 10);
    m.generation = isNaN(gen) || gen < 1 ? 1 : Math.min(gen, 99);

    m.birth = cleanDate(raw.birth);
    m.death = cleanDate(raw.death);
    m.father = String(raw.father || '').trim();
    m.mother = String(raw.mother || '').trim();

    // Vợ/chồng: hỗ trợ cả `spouse` (chuỗi cũ) lẫn `spouses` (mảng mới).
    var list = [];
    if (Array.isArray(raw.spouses)) {
      raw.spouses.forEach(function (s) {
        if (!s) return;
        var id = String(typeof s === 'object' ? s.id : s).trim();
        if (!id) return;
        list.push({
          id: id,
          status: (s && s.status) === 'divorced' ? 'divorced' : 'married'
        });
      });
    }
    if (raw.spouse) {
      String(raw.spouse).split(',').forEach(function (id) {
        var clean = id.trim();
        if (clean && !list.some(function (s) { return s.id === clean; })) {
          list.push({ id: clean, status: 'married' });
        }
      });
    }
    m.spouses = list;

    m.title = String(raw.title || '').trim();
    m.occupation = String(raw.occupation || '').trim();
    m.homeTown = String(raw.homeTown || raw.hometown || '').trim();
    m.address = String(raw.address || '').trim();
    m.phone = String(raw.phone || '').trim();
    m.email = String(raw.email || '').trim();
    m.burial = String(raw.burial || '').trim();
    m.photo = typeof raw.photo === 'string' && raw.photo.indexOf('data:image/') === 0 ? raw.photo : '';
    m.tags = Array.isArray(raw.tags)
      ? raw.tags.map(function (t) { return String(t).trim(); }).filter(Boolean)
      : [];
    m.note = String(raw.note || '').trim();
    return m;
  }

  function cleanDate(value) {
    var s = String(value || '').trim();
    if (!s) return '';
    if (U.parseDate(s)) return s;
    // Chấp nhận DD/MM/YYYY khi nhập từ CSV.
    var m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    if (m) {
      var iso = m[3] + '-' + U.pad(+m[2]) + '-' + U.pad(+m[1]);
      if (U.parseDate(iso)) return iso;
    }
    // Chỉ có năm.
    if (/^\d{4}$/.test(s)) return s + '-01-01';
    return '';
  }

  /* ---------- Store ---------- */

  function Store() {
    this.clanName = 'Dòng Họ Chưa Đặt Tên';
    this.members = [];
    this.settings = { theme: 'dark', cardSize: 'normal', showLunar: true };
    this._byId = new Map();
    this._children = new Map();
    this._undo = [];
    this._redo = [];
    this._listeners = [];
    this._suspend = 0;
  }

  /* --- Sự kiện --- */

  Store.prototype.subscribe = function (fn) {
    this._listeners.push(fn);
    return function () {
      var i = this._listeners.indexOf(fn);
      if (i >= 0) this._listeners.splice(i, 1);
    }.bind(this);
  };

  Store.prototype._emit = function (reason) {
    if (this._suspend > 0) return;
    this._listeners.forEach(function (fn) {
      try { fn(reason); } catch (e) { console.error('listener error', e); }
    });
  };

  /* --- Chỉ mục --- */

  Store.prototype.reindex = function () {
    this._byId = new Map();
    this._children = new Map();
    var self = this;

    this.members.forEach(function (m) {
      self._byId.set(m.id, m);
    });

    this.members.forEach(function (m) {
      [m.father, m.mother].forEach(function (pid) {
        if (!pid || !self._byId.has(pid)) return;
        if (!self._children.has(pid)) self._children.set(pid, []);
        var bucket = self._children.get(pid);
        if (bucket.indexOf(m) === -1) bucket.push(m);
      });
    });

    // Con sắp theo năm sinh để cây gia phả hiển thị đúng thứ tự anh/em.
    this._children.forEach(function (list) {
      list.sort(compareByBirth);
    });
  };

  function compareByBirth(a, b) {
    var ya = U.year(a.birth), yb = U.year(b.birth);
    if (ya && yb && ya !== yb) return +ya - +yb;
    if (ya && !yb) return -1;
    if (!ya && yb) return 1;
    return U.compareName(a.name, b.name);
  }
  Store.compareByBirth = compareByBirth;

  /* --- Truy vấn --- */

  Store.prototype.get = function (id) {
    return id ? this._byId.get(String(id)) || null : null;
  };

  Store.prototype.has = function (id) {
    return this._byId.has(String(id));
  };

  Store.prototype.childrenOf = function (id) {
    return this._children.get(String(id)) || [];
  };

  /** Vợ/chồng đã được xác thực là tồn tại trong dữ liệu. */
  Store.prototype.spousesOf = function (id) {
    var m = this.get(id);
    if (!m) return [];
    var self = this;
    return m.spouses
      .map(function (s) {
        var p = self.get(s.id);
        return p ? { member: p, status: s.status } : null;
      })
      .filter(Boolean);
  };

  Store.prototype.parentsOf = function (id) {
    var m = this.get(id);
    if (!m) return [];
    return [this.get(m.father), this.get(m.mother)].filter(Boolean);
  };

  Store.prototype.siblingsOf = function (id) {
    var m = this.get(id);
    if (!m) return [];
    var self = this;
    var seen = new Set();
    var out = [];
    [m.father, m.mother].forEach(function (pid) {
      if (!pid) return;
      self.childrenOf(pid).forEach(function (c) {
        if (c.id === m.id || seen.has(c.id)) return;
        seen.add(c.id);
        out.push(c);
      });
    });
    return out.sort(compareByBirth);
  };

  /** Toàn bộ tổ tiên, trả Map id -> khoảng cách đời. */
  Store.prototype.ancestorsOf = function (id) {
    var out = new Map();
    var queue = [{ id: String(id), dist: 0 }];
    var guard = 0;
    while (queue.length && guard++ < 10000) {
      var cur = queue.shift();
      var m = this.get(cur.id);
      if (!m) continue;
      [m.father, m.mother].forEach(function (pid) {
        if (!pid || out.has(pid)) return;
        out.set(pid, cur.dist + 1);
        queue.push({ id: pid, dist: cur.dist + 1 });
      });
    }
    return out;
  };

  /** Toàn bộ con cháu, trả Map id -> khoảng cách đời. */
  Store.prototype.descendantsOf = function (id) {
    var out = new Map();
    var queue = [{ id: String(id), dist: 0 }];
    var guard = 0;
    while (queue.length && guard++ < 10000) {
      var cur = queue.shift();
      this.childrenOf(cur.id).forEach(function (c) {
        if (out.has(c.id)) return;
        out.set(c.id, cur.dist + 1);
        queue.push({ id: c.id, dist: cur.dist + 1 });
      });
    }
    return out;
  };

  /** Thành viên gốc: không có cha/mẹ nào tồn tại trong dữ liệu. */
  Store.prototype.roots = function () {
    var self = this;
    return this.members.filter(function (m) {
      return !self.get(m.father) && !self.get(m.mother);
    });
  };

  /* --- Ghi dữ liệu --- */

  /**
   * Thực hiện một thay đổi. `mutator` chỉnh sửa trực tiếp store, sau đó
   * chỉ mục được dựng lại, ảnh chụp hoàn tác được lưu và UI được thông báo.
   */
  Store.prototype.commit = function (label, mutator) {
    var snapshot = this._snapshot();
    try {
      mutator();
    } catch (e) {
      this._restore(snapshot);
      this.reindex();
      throw e;
    }
    this._undo.push({ label: label, state: snapshot });
    if (this._undo.length > UNDO_LIMIT) this._undo.shift();
    this._redo.length = 0;
    this.reindex();
    this.save();
    this._emit(label);
  };

  Store.prototype._snapshot = function () {
    return {
      clanName: this.clanName,
      members: U.clone(this.members)
    };
  };

  Store.prototype._restore = function (snap) {
    this.clanName = snap.clanName;
    this.members = U.clone(snap.members);
  };

  Store.prototype.canUndo = function () { return this._undo.length > 0; };
  Store.prototype.canRedo = function () { return this._redo.length > 0; };
  Store.prototype.undoLabel = function () {
    return this._undo.length ? this._undo[this._undo.length - 1].label : '';
  };

  Store.prototype.undo = function () {
    if (!this._undo.length) return false;
    var entry = this._undo.pop();
    this._redo.push({ label: entry.label, state: this._snapshot() });
    this._restore(entry.state);
    this.reindex();
    this.save();
    this._emit('undo:' + entry.label);
    return true;
  };

  Store.prototype.redo = function () {
    if (!this._redo.length) return false;
    var entry = this._redo.pop();
    this._undo.push({ label: entry.label, state: this._snapshot() });
    this._restore(entry.state);
    this.reindex();
    this.save();
    this._emit('redo:' + entry.label);
    return true;
  };

  /** Thêm thành viên mới, trả về bản ghi đã lưu. */
  Store.prototype.addMember = function (data) {
    var self = this;
    var member = normalizeMember(data);
    if (!member.name) throw new Error('Họ tên không được để trống');
    if (!member.id || this.has(member.id)) member.id = U.uid(this._byId);

    this.commit('Thêm "' + member.name + '"', function () {
      self.members.push(member);
      self._syncSpouseLinks(member);
    });
    return member;
  };

  /** Cập nhật thành viên theo id. */
  Store.prototype.updateMember = function (id, data) {
    var self = this;
    var existing = this.get(id);
    if (!existing) throw new Error('Không tìm thấy thành viên #' + id);

    var updated = normalizeMember(Object.assign({}, existing, data, { id: existing.id }));
    if (!updated.name) throw new Error('Họ tên không được để trống');
    // Không cho phép tự làm cha/mẹ/vợ chồng của chính mình.
    if (updated.father === updated.id) updated.father = '';
    if (updated.mother === updated.id) updated.mother = '';
    updated.spouses = updated.spouses.filter(function (s) { return s.id !== updated.id; });

    var cycle = this._wouldCreateCycle(updated);
    if (cycle) {
      throw new Error('Quan hệ này tạo vòng lặp trong cây gia phả (' + cycle + ')');
    }

    this.commit('Sửa "' + updated.name + '"', function () {
      var idx = self.members.findIndex(function (m) { return m.id === id; });
      self.members[idx] = updated;
      self.reindex();
      self._syncSpouseLinks(updated);
    });
    return updated;
  };

  /**
   * Xoá thành viên và dọn mọi tham chiếu trỏ tới họ, tránh để lại
   * quan hệ "mồ côi" khiến cây vẽ sai.
   */
  Store.prototype.removeMember = function (id) {
    var self = this;
    var member = this.get(id);
    if (!member) return false;

    this.commit('Xoá "' + member.name + '"', function () {
      self.members = self.members.filter(function (m) { return m.id !== id; });
      self.members.forEach(function (m) {
        if (m.father === id) m.father = '';
        if (m.mother === id) m.mother = '';
        m.spouses = m.spouses.filter(function (s) { return s.id !== id; });
      });
    });
    return true;
  };

  /** Đảm bảo quan hệ vợ/chồng là hai chiều. */
  Store.prototype._syncSpouseLinks = function (member) {
    var self = this;
    this.reindex();

    // Gỡ liên kết ngược ở những người không còn là vợ/chồng.
    this.members.forEach(function (other) {
      if (other.id === member.id) return;
      var linkedFromMe = member.spouses.some(function (s) { return s.id === other.id; });
      var linkedToMe = other.spouses.some(function (s) { return s.id === member.id; });
      if (linkedFromMe && !linkedToMe) {
        var status = member.spouses.find(function (s) { return s.id === other.id; }).status;
        other.spouses.push({ id: member.id, status: status });
      } else if (!linkedFromMe && linkedToMe) {
        other.spouses = other.spouses.filter(function (s) { return s.id !== member.id; });
      }
    });

    // Bỏ liên kết trỏ tới người không tồn tại.
    member.spouses = member.spouses.filter(function (s) { return self.has(s.id); });
    this.reindex();
  };

  /** Trả tên người gây vòng lặp nếu có, ngược lại null. */
  Store.prototype._wouldCreateCycle = function (candidate) {
    var self = this;
    var seen = new Set([candidate.id]);
    var stack = [candidate.father, candidate.mother].filter(Boolean);
    var guard = 0;
    while (stack.length && guard++ < 10000) {
      var pid = stack.pop();
      if (seen.has(pid)) {
        var who = self.get(pid);
        return who ? who.name : '#' + pid;
      }
      seen.add(pid);
      var p = self.get(pid);
      if (!p) continue;
      if (p.father) stack.push(p.father);
      if (p.mother) stack.push(p.mother);
    }
    return null;
  };

  /* --- Tính lại đời --- */

  /**
   * Suy ra số đời từ quan hệ cha/mẹ: gốc là đời 1, con = cha/mẹ + 1.
   * Vợ/chồng được kéo về cùng đời với bạn đời để cây không lệch hàng.
   * Trả số bản ghi bị thay đổi.
   */
  Store.prototype.recomputeGenerations = function () {
    var self = this;
    var changed = 0;

    this.commit('Tính lại số đời', function () {
      var computed = new Map();
      var queue = [];

      self.roots().forEach(function (m) {
        computed.set(m.id, 1);
        queue.push(m.id);
      });

      var guard = 0;
      while (queue.length && guard++ < 100000) {
        var id = queue.shift();
        var gen = computed.get(id);
        self.childrenOf(id).forEach(function (child) {
          var next = gen + 1;
          if (!computed.has(child.id) || computed.get(child.id) < next) {
            computed.set(child.id, next);
            queue.push(child.id);
          }
        });
      }

      // Người kết hôn vào dòng họ lấy đời của bạn đời.
      var settled = false;
      var rounds = 0;
      while (!settled && rounds++ < 10) {
        settled = true;
        self.members.forEach(function (m) {
          if (computed.has(m.id)) return;
          for (var i = 0; i < m.spouses.length; i++) {
            if (computed.has(m.spouses[i].id)) {
              computed.set(m.id, computed.get(m.spouses[i].id));
              settled = false;
              return;
            }
          }
        });
      }

      self.members.forEach(function (m) {
        var gen = computed.get(m.id);
        if (gen && gen !== m.generation) {
          m.generation = gen;
          changed++;
        }
      });
    });

    return changed;
  };

  /* --- Kiểm tra toàn vẹn --- */

  var MIN_PARENT_AGE = 13;
  var MAX_PARENT_AGE = 70;
  var MAX_LIFESPAN = 120;

  /**
   * Rà soát dữ liệu. Trả mảng { level: 'error'|'warn', memberId, message }.
   * `error` là lỗi logic chắc chắn sai; `warn` là dấu hiệu đáng ngờ,
   * người dùng có thể bỏ qua nếu thực tế đúng như vậy.
   */
  Store.prototype.validate = function () {
    var self = this;
    var issues = [];
    var seenIds = new Set();

    function add(level, member, message) {
      issues.push({ level: level, memberId: member ? member.id : '', name: member ? member.name : '', message: message });
    }

    this.members.forEach(function (m) {
      if (!m.name) add('error', m, 'Thiếu họ tên');
      if (seenIds.has(m.id)) add('error', m, 'Trùng mã ID "' + m.id + '"');
      seenIds.add(m.id);

      var father = self.get(m.father);
      var mother = self.get(m.mother);

      if (m.father && !father) add('error', m, 'Cha (#' + m.father + ') không tồn tại trong dữ liệu');
      if (m.mother && !mother) add('error', m, 'Mẹ (#' + m.mother + ') không tồn tại trong dữ liệu');
      if (father && father.gender === 'female') add('warn', m, 'Người được đặt làm cha (' + father.name + ') đang ghi giới tính Nữ');
      if (mother && mother.gender === 'male') add('warn', m, 'Người được đặt làm mẹ (' + mother.name + ') đang ghi giới tính Nam');

      m.spouses.forEach(function (s) {
        var sp = self.get(s.id);
        if (!sp) {
          add('error', m, 'Vợ/chồng (#' + s.id + ') không tồn tại trong dữ liệu');
          return;
        }
        if (!sp.spouses.some(function (x) { return x.id === m.id; })) {
          add('error', m, 'Quan hệ hôn nhân với ' + sp.name + ' không hai chiều');
        }
      });

      // Ngày tháng
      if (m.birth && !U.parseDate(m.birth)) add('error', m, 'Ngày sinh không hợp lệ');
      if (m.death && !U.parseDate(m.death)) add('error', m, 'Ngày mất không hợp lệ');
      if (m.birth && m.death) {
        var span = U.daysBetween(m.birth, m.death);
        if (span !== null && span < 0) add('error', m, 'Ngày mất trước ngày sinh');
        else if (span !== null && span / 365.25 > MAX_LIFESPAN) {
          add('warn', m, 'Thọ trên ' + MAX_LIFESPAN + ' tuổi — kiểm tra lại ngày tháng');
        }
      }
      if (m.birth && m.birth > U.today()) add('warn', m, 'Ngày sinh ở tương lai');
      if (m.death && m.death > U.today()) add('warn', m, 'Ngày mất ở tương lai');

      // Tuổi cha mẹ khi sinh con
      [father, mother].forEach(function (p) {
        if (!p || !p.birth || !m.birth) return;
        var diff = (U.daysBetween(p.birth, m.birth) || 0) / 365.25;
        if (diff < MIN_PARENT_AGE) {
          add('warn', m, p.name + ' chỉ hơn ' + Math.round(diff) + ' tuổi — quan hệ cha/mẹ đáng ngờ');
        } else if (diff > MAX_PARENT_AGE) {
          add('warn', m, p.name + ' hơn ' + Math.round(diff) + ' tuổi — có thể thiếu một đời ở giữa');
        }
        if (p.death && m.birth > p.death) {
          var afterDeath = (U.daysBetween(p.death, m.birth) || 0);
          // Cha có thể mất trước khi con chào đời (tối đa ~9 tháng).
          if (p.gender === 'female' || afterDeath > 280) {
            add('warn', m, 'Sinh sau khi ' + p.name + ' đã mất');
          }
        }
      });

      // Số đời
      [father, mother].forEach(function (p) {
        if (!p) return;
        if (m.generation !== p.generation + 1) {
          add('warn', m, 'Đời ' + m.generation + ' không khớp với ' + p.name + ' (đời ' + p.generation + ')');
        }
      });
    });

    return issues;
  };

  /* --- Thống kê --- */

  Store.prototype.stats = function () {
    var self = this;
    var members = this.members;
    var alive = [], deceased = [];
    var lifespans = [];
    var byGeneration = new Map();
    var couples = new Set();
    var birthYears = [];

    members.forEach(function (m) {
      (m.death ? deceased : alive).push(m);
      if (m.birth && m.death) {
        var years = U.age(m);
        if (years !== null) lifespans.push(years);
      }
      if (m.birth) birthYears.push(+U.year(m.birth));
      var g = m.generation;
      byGeneration.set(g, (byGeneration.get(g) || 0) + 1);
      m.spouses.forEach(function (s) {
        if (!self.has(s.id)) return;
        couples.add([m.id, s.id].sort().join('-'));
      });
    });

    var childCounts = members
      .map(function (m) { return self.childrenOf(m.id).length; })
      .filter(function (n) { return n > 0; });

    return {
      total: members.length,
      male: members.filter(function (m) { return m.gender === 'male'; }).length,
      female: members.filter(function (m) { return m.gender === 'female'; }).length,
      alive: alive.length,
      deceased: deceased.length,
      generations: byGeneration.size,
      maxGeneration: members.reduce(function (a, m) { return Math.max(a, m.generation); }, 0),
      couples: couples.size,
      byGeneration: byGeneration,
      avgLifespan: lifespans.length
        ? Math.round(lifespans.reduce(function (a, b) { return a + b; }, 0) / lifespans.length)
        : null,
      oldest: lifespans.length ? Math.max.apply(null, lifespans) : null,
      avgChildren: childCounts.length
        ? Math.round((childCounts.reduce(function (a, b) { return a + b; }, 0) / childCounts.length) * 10) / 10
        : null,
      earliestBirth: birthYears.length ? Math.min.apply(null, birthYears) : null,
      latestBirth: birthYears.length ? Math.max.apply(null, birthYears) : null,
      withPhoto: members.filter(function (m) { return !!m.photo; }).length
    };
  };

  /**
   * Danh sách ngày giỗ sắp tới trong `days` ngày kể từ hôm nay.
   * Sắp theo ngày gần nhất.
   */
  Store.prototype.upcomingAnniversaries = function (days) {
    var horizon = days || 90;
    var today = U.today();
    var out = [];

    this.members.forEach(function (m) {
      if (!m.death) return;
      var next = global.FTLunar.nextAnniversary(m.death, today);
      if (!next) return;
      var delta = U.daysBetween(today, next.date);
      if (delta === null || delta < 0 || delta > horizon) return;
      out.push({
        member: m,
        date: next.date,
        daysAway: delta,
        times: next.times,
        canChi: next.canChi,
        lunarLabel: global.FTLunar.formatISO(m.death, false)
      });
    });

    return out.sort(function (a, b) { return a.daysAway - b.daysAway; });
  };

  /* --- Tìm kiếm & lọc --- */

  /**
   * Lọc thành viên theo bộ tiêu chí.
   * { q, generation, gender, status, tag, hasPhoto }
   */
  Store.prototype.search = function (criteria) {
    var c = criteria || {};
    var q = (c.q || '').trim();
    return this.members.filter(function (m) {
      if (c.generation && String(m.generation) !== String(c.generation)) return false;
      if (c.gender && m.gender !== c.gender) return false;
      if (c.status === 'alive' && m.death) return false;
      if (c.status === 'deceased' && !m.death) return false;
      if (c.tag && m.tags.indexOf(c.tag) === -1) return false;
      if (c.hasPhoto && !m.photo) return false;
      if (!q) return true;
      return U.matches(m.name, q) ||
        U.matches(m.aka, q) ||
        U.matches(m.occupation, q) ||
        U.matches(m.homeTown, q) ||
        U.matches(m.address, q) ||
        U.matches(m.note, q) ||
        U.matches(m.tags.join(' '), q) ||
        m.id === q;
    });
  };

  /** Toàn bộ thẻ (tag) đang dùng, sắp theo alphabet. */
  Store.prototype.allTags = function () {
    var set = new Set();
    this.members.forEach(function (m) {
      m.tags.forEach(function (t) { set.add(t); });
    });
    return Array.from(set).sort(U.compareName);
  };

  /* --- Lưu trữ --- */

  Store.prototype.save = function () {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.toJSON()));
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
      return true;
    } catch (e) {
      // Hết dung lượng thường do ảnh đại diện; báo để người dùng xuất file.
      console.error('Không lưu được vào localStorage', e);
      this._emit('storage-error');
      return false;
    }
  };

  Store.prototype.load = function () {
    var raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      var s = localStorage.getItem(SETTINGS_KEY);
      if (s) this.settings = Object.assign(this.settings, JSON.parse(s));
    } catch (e) {
      console.error('Không đọc được localStorage', e);
    }
    if (!raw) return false;
    try {
      this.fromJSON(JSON.parse(raw));
      return true;
    } catch (e) {
      console.error('Dữ liệu lưu trữ hỏng', e);
      return false;
    }
  };

  Store.prototype.clear = function () {
    var self = this;
    this.commit('Xoá toàn bộ dữ liệu', function () {
      self.members = [];
    });
  };

  /* --- Nhập / xuất --- */

  Store.prototype.toJSON = function () {
    return {
      schemaVersion: SCHEMA_VERSION,
      clanName: this.clanName,
      exportDate: new Date().toISOString(),
      members: this.members.map(function (m) {
        var out = U.clone(m);
        // Giữ trường `spouse` để tương thích ngược với bản cũ.
        out.spouse = m.spouses.length ? m.spouses[0].id : '';
        return out;
      })
    };
  };

  Store.prototype.fromJSON = function (data) {
    if (!data || typeof data !== 'object') throw new Error('Tệp không đúng định dạng');
    var list = Array.isArray(data) ? data : data.members;
    if (!Array.isArray(list)) throw new Error('Không tìm thấy danh sách thành viên trong tệp');

    this.clanName = String(data.clanName || this.clanName || 'Dòng Họ').trim();
    this.members = list.map(normalizeMember).filter(function (m) { return !!m.name; });

    // Cấp id cho bản ghi thiếu id và loại bỏ id trùng.
    var used = new Set();
    var self = this;
    this.members.forEach(function (m) {
      if (!m.id || used.has(m.id)) m.id = U.uid(used);
      used.add(m.id);
    });

    this.reindex();
    // Dọn tham chiếu chết để cây không bị vẽ hỏng.
    this.members.forEach(function (m) {
      if (m.father && !self.has(m.father)) m.father = '';
      if (m.mother && !self.has(m.mother)) m.mother = '';
      m.spouses = m.spouses.filter(function (s) { return self.has(s.id); });
    });
    this.reindex();
    this._undo.length = 0;
    this._redo.length = 0;
    return this;
  };

  /** Nạp dữ liệu mới, có thể hoàn tác. */
  Store.prototype.replaceAll = function (data, label) {
    var self = this;
    var snapshot = this._snapshot();
    var parsed = new Store();
    parsed.fromJSON(data); // ném lỗi trước khi động vào dữ liệu hiện tại

    this._undo.push({ label: label || 'Nạp dữ liệu', state: snapshot });
    if (this._undo.length > UNDO_LIMIT) this._undo.shift();
    this._redo.length = 0;

    this.clanName = parsed.clanName;
    this.members = parsed.members;
    this.reindex();
    this.save();
    this._emit('replace');
    return this.members.length;
  };

  /** Gộp dữ liệu vào cây hiện có, cấp id mới để không đụng độ. */
  Store.prototype.mergeFrom = function (data) {
    var self = this;
    var incoming = new Store();
    incoming.fromJSON(data);

    var idMap = new Map();
    var used = new Set(this.members.map(function (m) { return m.id; }));
    incoming.members.forEach(function (m) {
      var newId = U.uid(used);
      used.add(newId);
      idMap.set(m.id, newId);
    });

    var added = incoming.members.map(function (m) {
      var copy = U.clone(m);
      copy.id = idMap.get(m.id);
      copy.father = idMap.get(m.father) || '';
      copy.mother = idMap.get(m.mother) || '';
      copy.spouses = copy.spouses
        .map(function (s) {
          var mapped = idMap.get(s.id);
          return mapped ? { id: mapped, status: s.status } : null;
        })
        .filter(Boolean);
      return copy;
    });

    this.commit('Gộp ' + added.length + ' thành viên', function () {
      self.members = self.members.concat(added);
    });
    return added.length;
  };

  var CSV_HEADERS = [
    'ID', 'Họ tên', 'Tên gọi khác', 'Giới tính', 'Đời', 'Ngày sinh', 'Ngày mất',
    'Ngày giỗ (âm lịch)', 'ID Cha', 'Tên cha', 'ID Mẹ', 'Tên mẹ', 'ID Vợ/Chồng',
    'Tên vợ/chồng', 'Chức danh', 'Nghề nghiệp', 'Nguyên quán', 'Địa chỉ',
    'Điện thoại', 'Email', 'Nơi an táng', 'Thẻ', 'Ghi chú'
  ];

  Store.prototype.toCSV = function () {
    var self = this;
    var rows = [CSV_HEADERS];
    var sorted = this.members.slice().sort(function (a, b) {
      return a.generation - b.generation || compareByBirth(a, b);
    });

    sorted.forEach(function (m) {
      var father = self.get(m.father);
      var mother = self.get(m.mother);
      var spouseIds = m.spouses.map(function (s) { return s.id; });
      var spouseNames = m.spouses.map(function (s) {
        var p = self.get(s.id);
        return p ? p.name : '';
      }).filter(Boolean);

      rows.push([
        m.id,
        m.name,
        m.aka,
        m.gender === 'male' ? 'Nam' : (m.gender === 'female' ? 'Nữ' : 'Khác'),
        m.generation,
        U.formatDate(m.birth, ''),
        U.formatDate(m.death, ''),
        m.death ? global.FTLunar.formatISO(m.death, false) : '',
        m.father,
        father ? father.name : '',
        m.mother,
        mother ? mother.name : '',
        spouseIds.join(' | '),
        spouseNames.join(' | '),
        m.title,
        m.occupation,
        m.homeTown,
        m.address,
        m.phone,
        m.email,
        m.burial,
        m.tags.join(' | '),
        m.note
      ]);
    });

    return U.toCSV(rows);
  };

  Store.blankMember = blankMember;
  Store.normalizeMember = normalizeMember;
  Store.STORAGE_KEY = STORAGE_KEY;

  global.FTStore = Store;
})(window);
