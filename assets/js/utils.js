/* =========================================================
 * utils.js — Tiện ích dùng chung
 * Không dùng ES module để app chạy được khi mở trực tiếp
 * bằng giao thức file:// (không cần web server).
 * ========================================================= */
(function (global) {
  'use strict';

  var U = {};

  /* ---------- Chuỗi & bảo mật ---------- */

  var HTML_ESCAPES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  /** Escape ký tự HTML — bắt buộc dùng cho mọi dữ liệu do người dùng nhập. */
  U.esc = function (value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, function (ch) {
      return HTML_ESCAPES[ch];
    });
  };

  /** Escape để nhúng an toàn vào thuộc tính HTML trong template string. */
  U.escAttr = function (value) {
    return U.esc(value);
  };

  /**
   * Bỏ dấu tiếng Việt + hạ chữ thường, dùng cho tìm kiếm không phân biệt dấu.
   * "Nguyễn Văn Đức" -> "nguyen van duc"
   */
  U.deaccent = function (str) {
    if (!str) return '';
    return String(str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  };

  /** Kiểm tra `needle` có xuất hiện trong `haystack` (bỏ dấu, không phân biệt hoa thường). */
  U.matches = function (haystack, needle) {
    if (!needle) return true;
    return U.deaccent(haystack).indexOf(U.deaccent(needle)) !== -1;
  };

  /** Chữ cái đại diện cho avatar — lấy chữ cái đầu của tên riêng. */
  U.initials = function (name) {
    var clean = String(name || '').trim();
    if (!clean) return '?';
    var parts = clean.split(/\s+/);
    return parts[parts.length - 1].charAt(0).toUpperCase();
  };

  /** Rút gọn chuỗi dài kèm dấu ba chấm. */
  U.truncate = function (str, max) {
    var s = String(str || '');
    if (s.length <= max) return s;
    return s.slice(0, max - 1).trimEnd() + '…';
  };

  /* ---------- Ngày tháng ---------- */

  var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

  /** Tách chuỗi 'YYYY-MM-DD' thành {y, m, d}; trả null nếu không hợp lệ. */
  U.parseDate = function (str) {
    if (!str) return null;
    var m = DATE_RE.exec(String(str).trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    // Kiểm tra ngày có thật (vd. 31/02 sẽ bị loại).
    var probe = new Date(Date.UTC(y, mo - 1, d));
    if (probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d };
  };

  /** Định dạng ngày kiểu Việt Nam: 'YYYY-MM-DD' -> 'DD/MM/YYYY'. */
  U.formatDate = function (str, fallback) {
    var p = U.parseDate(str);
    if (!p) return fallback === undefined ? '—' : fallback;
    return pad(p.d) + '/' + pad(p.m) + '/' + p.y;
  };

  /** Chỉ lấy năm, hữu ích cho thẻ cây gia phả. */
  U.year = function (str) {
    var p = U.parseDate(str);
    return p ? String(p.y) : '';
  };

  /** Khoảng đời hiển thị trên thẻ: '1900 – 1975' hoặc '1985 –'. */
  U.lifespan = function (member) {
    var b = U.year(member.birth);
    var d = U.year(member.death);
    if (!b && !d) return '';
    if (b && d) return b + ' – ' + d;
    if (b) return b + ' –';
    return '? – ' + d;
  };

  /** Số ngày chênh lệch giữa hai chuỗi ngày (b - a). */
  U.daysBetween = function (a, b) {
    var pa = U.parseDate(a), pb = U.parseDate(b);
    if (!pa || !pb) return null;
    var ta = Date.UTC(pa.y, pa.m - 1, pa.d);
    var tb = Date.UTC(pb.y, pb.m - 1, pb.d);
    return Math.round((tb - ta) / 86400000);
  };

  /** Tuổi hiện tại (còn sống) hoặc tuổi thọ (đã mất). Trả null nếu thiếu dữ liệu. */
  U.age = function (member) {
    var birth = U.parseDate(member.birth);
    if (!birth) return null;
    var end = U.parseDate(member.death);
    if (!end) {
      var now = new Date();
      end = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
    }
    var age = end.y - birth.y;
    if (end.m < birth.m || (end.m === birth.m && end.d < birth.d)) age--;
    return age < 0 ? null : age;
  };

  /** Chuỗi 'YYYY-MM-DD' của hôm nay theo giờ địa phương. */
  U.today = function () {
    var n = new Date();
    return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate());
  };

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }
  U.pad = pad;

  /* ---------- Hàm tiện ích chung ---------- */

  /** Trì hoãn gọi hàm cho tới khi ngừng kích hoạt `wait` ms. */
  U.debounce = function (fn, wait) {
    var timer = null;
    return function () {
      var ctx = this, args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(ctx, args);
      }, wait || 200);
    };
  };

  /** Sao chép sâu (dữ liệu thuần JSON). */
  U.clone = function (obj) {
    return JSON.parse(JSON.stringify(obj));
  };

  /** So sánh chuỗi theo quy tắc tiếng Việt. */
  U.compareName = function (a, b) {
    return String(a || '').localeCompare(String(b || ''), 'vi');
  };

  /** Sinh id duy nhất, không trùng với tập id đang có. */
  U.uid = function (existing) {
    var n = 1;
    var taken = existing || { has: function () { return false; } };
    while (taken.has(String(n))) n++;
    return String(n);
  };

  /** Nhóm mảng theo khoá. */
  U.groupBy = function (list, keyFn) {
    var out = new Map();
    list.forEach(function (item) {
      var k = keyFn(item);
      if (!out.has(k)) out.set(k, []);
      out.get(k).push(item);
    });
    return out;
  };

  /* ---------- Tải file & clipboard ---------- */

  /** Tải nội dung xuống dưới dạng file. */
  U.download = function (filename, content, mime) {
    var blob = content instanceof Blob
      ? content
      : new Blob([content], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };

  /** Copy vào clipboard, có phương án dự phòng cho trình duyệt cũ / file://. */
  U.copyText = function (text) {
    if (navigator.clipboard && global.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error('Trình duyệt không cho phép copy'));
    });
  };

  /** Đọc file người dùng chọn thành chuỗi text. */
  U.readFileAsText = function (file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result)); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsText(file, 'utf-8');
    });
  };

  /** Đọc file ảnh thành data URL, thu nhỏ để không phình localStorage. */
  U.readImageAsDataURL = function (file, maxSize) {
    var limit = maxSize || 256;
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(reader.error); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Không đọc được ảnh')); };
        img.onload = function () {
          var scale = Math.min(1, limit / Math.max(img.width, img.height));
          var w = Math.max(1, Math.round(img.width * scale));
          var h = Math.max(1, Math.round(img.height * scale));
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  };

  /* ---------- CSV ---------- */

  /** Bọc một ô CSV đúng chuẩn RFC 4180. */
  U.csvCell = function (value) {
    var s = value === null || value === undefined ? '' : String(value);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  };

  /** Chuyển mảng các hàng thành chuỗi CSV (kèm BOM cho Excel đọc tiếng Việt). */
  U.toCSV = function (rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(U.csvCell).join(',');
    }).join('\r\n');
  };

  global.FTUtils = U;
})(window);
