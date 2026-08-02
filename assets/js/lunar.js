/* =========================================================
 * lunar.js — Chuyển đổi Dương lịch <-> Âm lịch Việt Nam
 *
 * Thuật toán dựa trên công trình của Hồ Ngọc Đức
 * (https://www.informatik.uni-leipzig.de/~duc/amlich/), tính theo
 * múi giờ +7 là múi giờ dùng để định nghĩa âm lịch Việt Nam.
 *
 * Dùng cho tính ngày giỗ: người Việt làm giỗ theo ngày âm, nên
 * app phải quy đổi ngày mất dương lịch sang âm lịch rồi tìm ngày
 * dương tương ứng của năm hiện tại.
 * ========================================================= */
(function (global) {
  'use strict';

  var TIMEZONE = 7;
  var PI = Math.PI;

  /** Số ngày Julian từ ngày dương lịch. */
  function jdFromDate(dd, mm, yy) {
    var a = Math.floor((14 - mm) / 12);
    var y = yy + 4800 - a;
    var m = mm + 12 * a - 3;
    var jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y +
      Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
    if (jd < 2299161) {
      jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
    }
    return jd;
  }

  /** Ngày dương lịch [dd, mm, yy] từ số ngày Julian. */
  function jdToDate(jd) {
    var a, b, c, d, e, m;
    if (jd > 2299160) { // Từ 15/10/1582 trở đi dùng lịch Gregory
      a = jd + 32044;
      b = Math.floor((4 * a + 3) / 146097);
      c = a - Math.floor((b * 146097) / 4);
    } else {
      b = 0;
      c = jd + 32082;
    }
    d = Math.floor((4 * c + 3) / 1461);
    e = c - Math.floor((1461 * d) / 4);
    m = Math.floor((5 * e + 2) / 153);
    var day = e - Math.floor((153 * m + 2) / 5) + 1;
    var month = m + 3 - 12 * Math.floor(m / 10);
    var year = b * 100 + d - 4800 + Math.floor(m / 10);
    return [day, month, year];
  }

  /** Thời điểm sóc (trăng mới) thứ k tính từ 1/1/1900. */
  function newMoon(k) {
    var T = k / 1236.85;
    var T2 = T * T;
    var T3 = T2 * T;
    var dr = PI / 180;
    var Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    Jd1 = Jd1 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    var M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    var Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    var F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    var C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
    C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
    C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
    C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    var deltat;
    if (T < -11) {
      deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
    } else {
      deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
    }
    return Jd1 + C1 - deltat;
  }

  /** Kinh độ mặt trời (radian) tại thời điểm Julian jdn. */
  function sunLongitude(jdn) {
    var T = (jdn - 2451545.0) / 36525;
    var T2 = T * T;
    var dr = PI / 180;
    var M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    var L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    var DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
    DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    var L = (L0 + DL) * dr;
    return L - PI * 2 * Math.floor(L / (PI * 2));
  }

  function getSunLongitude(dayNumber, tz) {
    return Math.floor(sunLongitude(dayNumber - 0.5 - tz / 24) / PI * 6);
  }

  function getNewMoonDay(k, tz) {
    return Math.floor(newMoon(k) + 0.5 + tz / 24);
  }

  /** Ngày bắt đầu tháng 11 âm lịch của năm dương yy. */
  function getLunarMonth11(yy, tz) {
    var off = jdFromDate(31, 12, yy) - 2415021;
    var k = Math.floor(off / 29.530588853);
    var nm = getNewMoonDay(k, tz);
    if (getSunLongitude(nm, tz) >= 9) {
      nm = getNewMoonDay(k - 1, tz);
    }
    return nm;
  }

  /** Vị trí tháng nhuận so với tháng 11 âm lịch. */
  function getLeapMonthOffset(a11, tz) {
    var k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
    var last;
    var i = 1;
    var arc = getSunLongitude(getNewMoonDay(k + i, tz), tz);
    do {
      last = arc;
      i++;
      arc = getSunLongitude(getNewMoonDay(k + i, tz), tz);
    } while (arc !== last && i < 14);
    return i - 1;
  }

  /**
   * Dương -> Âm. Trả {day, month, year, leap}.
   */
  function solarToLunar(dd, mm, yy, tz) {
    tz = tz === undefined ? TIMEZONE : tz;
    var dayNumber = jdFromDate(dd, mm, yy);
    var k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
    var monthStart = getNewMoonDay(k + 1, tz);
    if (monthStart > dayNumber) {
      monthStart = getNewMoonDay(k, tz);
    }
    var a11 = getLunarMonth11(yy, tz);
    var b11 = a11;
    var lunarYear;
    if (a11 >= monthStart) {
      lunarYear = yy;
      a11 = getLunarMonth11(yy - 1, tz);
    } else {
      lunarYear = yy + 1;
      b11 = getLunarMonth11(yy + 1, tz);
    }
    var lunarDay = dayNumber - monthStart + 1;
    var diff = Math.floor((monthStart - a11) / 29);
    var lunarLeap = 0;
    var lunarMonth = diff + 11;
    if (b11 - a11 > 365) {
      var leapMonthDiff = getLeapMonthOffset(a11, tz);
      if (diff >= leapMonthDiff) {
        lunarMonth = diff + 10;
        if (diff === leapMonthDiff) lunarLeap = 1;
      }
    }
    if (lunarMonth > 12) lunarMonth = lunarMonth - 12;
    if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;
    return { day: lunarDay, month: lunarMonth, year: lunarYear, leap: lunarLeap };
  }

  /**
   * Âm -> Dương. Trả {day, month, year} hoặc null nếu ngày âm không tồn tại.
   */
  function lunarToSolar(lunarDay, lunarMonth, lunarYear, lunarLeap, tz) {
    tz = tz === undefined ? TIMEZONE : tz;
    var a11, b11;
    if (lunarMonth < 11) {
      a11 = getLunarMonth11(lunarYear - 1, tz);
      b11 = getLunarMonth11(lunarYear, tz);
    } else {
      a11 = getLunarMonth11(lunarYear, tz);
      b11 = getLunarMonth11(lunarYear + 1, tz);
    }
    var off = lunarMonth - 11;
    if (off < 0) off += 12;
    if (b11 - a11 > 365) {
      var leapOff = getLeapMonthOffset(a11, tz);
      var leapMonth = leapOff - 2;
      if (leapMonth < 0) leapMonth += 12;
      if (lunarLeap && lunarMonth !== leapMonth) return null;
      if (lunarLeap || off >= leapOff) off += 1;
    }
    var k = Math.floor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
    var monthStart = getNewMoonDay(k + off, tz);
    var date = jdToDate(monthStart + lunarDay - 1);
    return { day: date[0], month: date[1], year: date[2] };
  }

  /* ---------- Can Chi ---------- */

  var CAN = ['Canh', 'Tân', 'Nhâm', 'Quý', 'Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ'];
  var CHI = ['Thân', 'Dậu', 'Tuất', 'Hợi', 'Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi'];

  /** Tên can chi của năm âm lịch, vd 1900 -> 'Canh Tý'. */
  function canChiYear(lunarYear) {
    return CAN[lunarYear % 10] + ' ' + CHI[lunarYear % 12];
  }

  /* ---------- API cho ứng dụng ---------- */

  var L = {};

  L.solarToLunar = solarToLunar;
  L.lunarToSolar = lunarToSolar;
  L.canChiYear = canChiYear;
  L.jdFromDate = jdFromDate;
  L.jdToDate = jdToDate;

  /** Nhận 'YYYY-MM-DD' -> đối tượng âm lịch, hoặc null. */
  L.fromISO = function (iso) {
    var p = global.FTUtils.parseDate(iso);
    if (!p) return null;
    return solarToLunar(p.d, p.m, p.y);
  };

  /** Hiển thị âm lịch dạng '15/03 âm (Canh Tý)'. */
  L.formatISO = function (iso, withYear) {
    var lu = L.fromISO(iso);
    if (!lu) return '';
    var text = pad(lu.day) + '/' + pad(lu.month) + (lu.leap ? ' (nhuận)' : '') + ' ÂL';
    if (withYear) text += ' — ' + canChiYear(lu.year);
    return text;
  };

  /**
   * Ngày dương lịch của (ngày âm, tháng âm) trong một năm âm lịch cụ thể.
   * Trả 'YYYY-MM-DD' hoặc null nếu ngày đó không tồn tại.
   *
   * Tháng âm có thể chỉ có 29 ngày; khi ngày mất là 30 thì lùi về 29 để
   * vẫn có ngày cúng — đúng với tập quán dân gian.
   */
  L.lunarDayInYear = function (lunarDay, lunarMonth, lunarYear) {
    // Chỉ ngày 30 mới cần phương án dự phòng (tháng thiếu chỉ có 29 ngày).
    var candidates = lunarDay >= 30 ? [30, 29] : [lunarDay];
    for (var i = 0; i < candidates.length; i++) {
      var day = candidates[i];
      var solar = lunarToSolar(day, lunarMonth, lunarYear, 0);
      if (!solar) continue;
      // Kiểm tra khứ hồi: nếu tháng âm chỉ có 29 ngày thì ngày 30 sẽ
      // "tràn" sang tháng sau, phải loại bỏ.
      var back = solarToLunar(solar.day, solar.month, solar.year);
      if (back.day === day && back.month === lunarMonth) {
        return solar.year + '-' + pad(solar.month) + '-' + pad(solar.day);
      }
    }
    return null;
  };

  /**
   * Ngày giỗ dương lịch kế tiếp kể từ `fromISO` (mặc định hôm nay).
   * Trả { date: 'YYYY-MM-DD', lunarYear, canChi, times } hoặc null.
   */
  L.nextAnniversary = function (deathISO, fromISO) {
    var lu = L.fromISO(deathISO);
    if (!lu) return null;
    var from = fromISO || global.FTUtils.today();
    var fromLunar = L.fromISO(from);
    if (!fromLunar) return null;

    // Xét năm âm hiện tại và năm sau để chắc chắn tìm được mốc kế tiếp.
    for (var i = 0; i <= 2; i++) {
      var y = fromLunar.year + i;
      if (y <= lu.year) continue; // giỗ chỉ tính từ năm sau khi mất
      var iso = L.lunarDayInYear(lu.day, lu.month, y);
      if (iso && iso >= from) {
        return {
          date: iso,
          lunarYear: y,
          canChi: canChiYear(y),
          times: y - lu.year
        };
      }
    }
    return null;
  };

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  global.FTLunar = L;
})(window);
