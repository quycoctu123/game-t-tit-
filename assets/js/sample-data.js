/* =========================================================
 * sample-data.js — Dữ liệu mẫu dòng họ Nguyễn Văn
 *
 * Cố ý giữ ở định dạng cũ (`spouse` là chuỗi, chưa có `spouses`)
 * để đồng thời làm dữ liệu kiểm thử cho bộ chuyển đổi schema
 * trong store.js.
 *
 * Dùng chung cho index.html và database-sample.html — chỉ một
 * nguồn dữ liệu duy nhất, sửa một chỗ là cả hai trang cùng đổi.
 * ========================================================= */
(function (global) {
  'use strict';

  var members = [
    /* ===== ĐỜI 1 — Thuỷ tổ ===== */
    { id: '1', name: 'Nguyễn Văn Tổ', gender: 'male', generation: 1, birth: '1900-03-15', death: '1975-11-20', father: '', mother: '', spouse: '2', occupation: 'Nông dân', homeTown: 'Đông Sơn, Thanh Hoá', tags: ['Thuỷ tổ'], note: 'Thuỷ tổ dòng họ Nguyễn Văn. Nguyên quán làng Đông Sơn, Thanh Hoá. Tham gia kháng chiến chống Pháp.' },
    { id: '2', name: 'Thị Hạnh', gender: 'female', generation: 1, birth: '1903-07-22', death: '1980-02-14', father: '', mother: '', spouse: '1', homeTown: 'Bích Khê, Quảng Trị', note: 'Người vợ cả. Quê gốc làng Bích Khê, Quảng Trị.' },
    { id: '3', name: 'Nguyễn Văn Phú', gender: 'male', generation: 1, birth: '1905-01-10', death: '1970-08-05', father: '', mother: '', spouse: '4', occupation: 'Dạy học', homeTown: 'Đông Sơn, Thanh Hoá', note: 'Em trai thuỷ tổ. Làm nghề dạy học.' },
    { id: '4', name: 'Lê Thị Mai', gender: 'female', generation: 1, birth: '1908-09-30', death: '1985-04-18', father: '', mother: '', spouse: '3', note: '' },

    /* ===== ĐỜI 2 ===== */
    { id: '5', name: 'Nguyễn Văn Đức', gender: 'male', generation: 2, birth: '1925-06-12', death: '2005-03-28', father: '1', mother: '2', spouse: '6', title: 'Đại tá', occupation: 'Quân đội', tags: ['Trưởng chi'], note: 'Con trưởng. Đại tá quân đội, nghỉ hưu năm 1985.' },
    { id: '6', name: 'Trần Thị Ngọc', gender: 'female', generation: 2, birth: '1928-11-05', death: '2010-07-15', father: '', mother: '', spouse: '5', occupation: 'Giáo viên tiểu học', homeTown: 'Hà Nội', note: 'Giáo viên tiểu học. Quê Hà Nội.' },
    { id: '7', name: 'Nguyễn Văn Tài', gender: 'male', generation: 2, birth: '1928-04-20', death: '1998-12-01', father: '1', mother: '2', spouse: '8', occupation: 'Thương nhân', note: 'Con thứ 2. Thương nhân, chủ tiệm buôn ở Sài Gòn trước 1975.' },
    { id: '8', name: 'Phạm Thị Lan', gender: 'female', generation: 2, birth: '1930-08-14', death: '2015-05-22', father: '', mother: '', spouse: '7', note: '' },
    { id: '9', name: 'Nguyễn Thị Xuân', gender: 'female', generation: 2, birth: '1932-02-28', death: '', father: '1', mother: '2', spouse: '10', occupation: 'Bác sĩ y khoa', note: 'Con gái. Bác sĩ y khoa, công tác tại BV Bạch Mai.' },
    { id: '10', name: 'Lê Quang Minh', gender: 'male', generation: 2, birth: '1930-10-10', death: '2018-09-03', father: '', mother: '', spouse: '9', occupation: 'Kỹ sư xây dựng', tags: ['Rể'], note: 'Kỹ sư xây dựng. Rể họ.' },
    { id: '11', name: 'Nguyễn Văn Hậu', gender: 'male', generation: 2, birth: '1935-12-05', death: '', father: '3', mother: '4', spouse: '12', title: 'Giáo sư', occupation: 'Sử học', note: 'Con của người em. Giáo sư sử học, tác giả nhiều công trình nghiên cứu.' },
    { id: '12', name: 'Hoàng Thị Cúc', gender: 'female', generation: 2, birth: '1937-05-18', death: '2020-01-30', father: '', mother: '', spouse: '11', note: '' },
    { id: '13', name: 'Nguyễn Thị Huệ', gender: 'female', generation: 2, birth: '1938-07-22', death: '', father: '3', mother: '4', spouse: '', occupation: 'Đông y', note: 'Con gái út của chú Phú. Ở vậy, làm nghề đông y.' },

    /* ===== ĐỜI 3 ===== */
    { id: '14', name: 'Nguyễn Văn Hùng', gender: 'male', generation: 3, birth: '1950-03-18', death: '', father: '5', mother: '6', spouse: '15', title: 'Trung tá', occupation: 'Công an', tags: ['Trưởng chi'], note: 'Con trưởng bác Đức. Trung tá công an, hiện đã nghỉ hưu.' },
    { id: '15', name: 'Vũ Thị Thanh', gender: 'female', generation: 3, birth: '1953-09-25', death: '', father: '', mother: '', spouse: '14', occupation: 'Kế toán trưởng', homeTown: 'Nam Định', note: 'Kế toán trưởng. Quê Nam Định.' },
    { id: '16', name: 'Nguyễn Thị Hoa', gender: 'female', generation: 3, birth: '1952-11-12', death: '', father: '5', mother: '6', spouse: '17', title: 'Phó giáo sư', occupation: 'Giảng viên ĐH Quốc gia', note: 'Con gái bác Đức. Phó giáo sư, giảng viên ĐH Quốc gia.' },
    { id: '17', name: 'Đỗ Văn Khánh', gender: 'male', generation: 3, birth: '1950-06-08', death: '', father: '', mother: '', spouse: '16', occupation: 'Doanh nhân', tags: ['Rể'], note: 'Rể họ. Doanh nhân, chủ công ty xây dựng.' },
    { id: '18', name: 'Nguyễn Văn Sơn', gender: 'male', generation: 3, birth: '1955-01-30', death: '', father: '5', mother: '6', spouse: '19', address: 'Melbourne, Úc', tags: ['Định cư nước ngoài'], note: 'Con út bác Đức. Định cư tại Úc từ 1990.' },
    { id: '19', name: 'Mary Nguyễn', gender: 'female', generation: 3, birth: '1958-04-15', death: '', father: '', mother: '', spouse: '18', address: 'Melbourne, Úc', note: 'Người Úc gốc Việt. Gặp nhau tại Melbourne.' },
    { id: '20', name: 'Nguyễn Văn Kiên', gender: 'male', generation: 3, birth: '1953-08-20', death: '2022-06-10', father: '7', mother: '8', spouse: '21', occupation: 'Kỹ sư dầu khí', note: 'Con bác Tài. Kỹ sư dầu khí, mất do bệnh hiểm nghèo.' },
    { id: '21', name: 'Bùi Thị Duyên', gender: 'female', generation: 3, birth: '1955-12-03', death: '', father: '', mother: '', spouse: '20', occupation: 'Giáo viên văn', note: 'Giáo viên văn. Một mình nuôi 3 con sau khi chồng mất.' },
    { id: '22', name: 'Nguyễn Thị Thu', gender: 'female', generation: 3, birth: '1956-05-18', death: '', father: '7', mother: '8', spouse: '', occupation: 'Luật sư', address: 'TP. Hồ Chí Minh', note: 'Con gái bác Tài. Luật sư, làm tại văn phòng luật ở TP.HCM.' },
    { id: '23', name: 'Nguyễn Văn Bảo', gender: 'male', generation: 3, birth: '1960-09-10', death: '', father: '11', mother: '12', spouse: '24', title: 'Tiến sĩ', occupation: 'Toán học', note: 'Con chú Hậu. Tiến sĩ toán học, nghiên cứu tại Viện Hàn lâm.' },
    { id: '24', name: 'Ngô Thị Quỳnh', gender: 'female', generation: 3, birth: '1962-03-22', death: '', father: '', mother: '', spouse: '23', occupation: 'Dược sĩ', homeTown: 'Hải Dương', note: 'Dược sĩ. Quê Hải Dương.' },
    { id: '25', name: 'Lê Thị Mai Lan', gender: 'female', generation: 3, birth: '1955-07-14', death: '', father: '10', mother: '9', spouse: '', occupation: 'Nhà báo', note: 'Con gái cô Xuân. Nhà báo, phóng viên báo Tuổi Trẻ.' },
    { id: '26', name: 'Lê Văn Phong', gender: 'male', generation: 3, birth: '1958-11-28', death: '', father: '10', mother: '9', spouse: '27', occupation: 'Bác sĩ phẫu thuật', note: 'Con trai cô Xuân. Bác sĩ phẫu thuật, BV Việt Đức.' },
    { id: '27', name: 'Nguyễn Thị Cẩm', gender: 'female', generation: 3, birth: '1960-02-14', death: '', father: '', mother: '', spouse: '26', occupation: 'Y tá trưởng', homeTown: 'Bắc Ninh', note: 'Y tá trưởng. Quê Bắc Ninh.' },

    /* ===== ĐỜI 4 ===== */
    { id: '28', name: 'Nguyễn Văn Minh', gender: 'male', generation: 4, birth: '1975-04-20', death: '', father: '14', mother: '15', spouse: '29', occupation: 'Lập trình viên', tags: ['Trưởng chi'], note: 'Con trưởng bác Hùng. Lập trình viên senior, làm tại FPT.' },
    { id: '29', name: 'Trịnh Thị Ngọc Ánh', gender: 'female', generation: 4, birth: '1978-08-12', death: '', father: '', mother: '', spouse: '28', occupation: 'Thiết kế đồ hoạ', homeTown: 'Hải Phòng', note: 'Thiết kế đồ hoạ. Quê Hải Phòng.' },
    { id: '30', name: 'Nguyễn Thị Hương', gender: 'female', generation: 4, birth: '1977-12-05', death: '', father: '14', mother: '15', spouse: '', occupation: 'Bác sĩ nhi', note: 'Con gái bác Hùng. Bác sĩ nhi, BV Nhi Trung Ương.' },
    { id: '31', name: 'Đỗ Minh Quân', gender: 'male', generation: 4, birth: '1976-06-18', death: '', father: '17', mother: '16', spouse: '32', occupation: 'CEO startup công nghệ', note: 'Con cô Hoa. CEO startup công nghệ.' },
    { id: '32', name: 'Phan Thị Linh', gender: 'female', generation: 4, birth: '1979-01-25', death: '', father: '', mother: '', spouse: '31', occupation: 'Marketing manager', homeTown: 'Đà Nẵng', note: 'Marketing manager. Quê Đà Nẵng.' },
    { id: '33', name: 'Nguyễn Văn Khoa', gender: 'male', generation: 4, birth: '1978-10-08', death: '', father: '20', mother: '21', spouse: '34', occupation: 'Kỹ sư cơ khí', note: 'Con bác Kiên (đã mất). Kỹ sư cơ khí, làm tại nhà máy lọc dầu Dung Quất.' },
    { id: '34', name: 'Đặng Thị Phương', gender: 'female', generation: 4, birth: '1980-03-30', death: '', father: '', mother: '', spouse: '33', occupation: 'Giáo viên tiếng Anh', homeTown: 'Quảng Ngãi', note: 'Giáo viên tiếng Anh. Quê Quảng Ngãi.' },
    { id: '35', name: 'Nguyễn Văn Long', gender: 'male', generation: 4, birth: '1980-07-15', death: '', father: '20', mother: '21', spouse: '', address: 'Nhật Bản', tags: ['Định cư nước ngoài'], note: 'Con thứ bác Kiên. Du học sinh tiến sĩ tại Nhật Bản.' },
    { id: '36', name: 'Nguyễn Thị Trang', gender: 'female', generation: 4, birth: '1983-02-20', death: '', father: '20', mother: '21', spouse: '', occupation: 'Dược sĩ', note: 'Con út bác Kiên. Dược sĩ, làm tại công ty dược Pfizer.' },
    { id: '37', name: 'Nguyễn Bảo Anh', gender: 'male', generation: 4, birth: '1985-11-12', death: '', father: '23', mother: '24', spouse: '', occupation: 'Sinh viên y khoa', note: 'Con chú Bảo. Sinh viên y khoa năm cuối.' },
    { id: '38', name: 'Nguyễn Quỳnh Chi', gender: 'female', generation: 4, birth: '1988-05-08', death: '', father: '23', mother: '24', spouse: '', address: 'Hoa Kỳ', tags: ['Định cư nước ngoài'], note: 'Con gái chú Bảo. Du học sinh tại Mỹ, ngành kiến trúc.' },
    { id: '39', name: 'Lê Hoàng Nam', gender: 'male', generation: 4, birth: '1982-09-15', death: '', father: '26', mother: '27', spouse: '40', occupation: 'Bác sĩ tim mạch', note: 'Cháu ngoại cô Xuân. Bác sĩ tim mạch, BV Chợ Rẫy.' },
    { id: '40', name: 'Lý Thị Hồng', gender: 'female', generation: 4, birth: '1984-12-22', death: '', father: '', mother: '', spouse: '39', occupation: 'Giảng viên đại học', homeTown: 'Huế', note: 'Giảng viên đại học. Quê Huế.' },

    /* ===== ĐỜI 5 ===== */
    { id: '41', name: 'Nguyễn Minh Khôi', gender: 'male', generation: 5, birth: '2002-06-15', death: '', father: '28', mother: '29', spouse: '', occupation: 'Sinh viên', tags: ['Đích tôn'], note: 'Cháu đích tôn. Sinh viên năm 2 ĐH Bách Khoa TP.HCM.' },
    { id: '42', name: 'Nguyễn Ngọc Anh', gender: 'female', generation: 5, birth: '2005-03-20', death: '', father: '28', mother: '29', spouse: '', note: 'Học sinh lớp 10, trường chuyên Lê Hồng Phong.' },
    { id: '43', name: 'Đỗ Minh Nhật', gender: 'male', generation: 5, birth: '2004-08-10', death: '', father: '31', mother: '32', spouse: '', note: 'Học sinh giỏi quốc gia môn Tin học.' },
    { id: '44', name: 'Đỗ Khánh Linh', gender: 'female', generation: 5, birth: '2007-11-05', death: '', father: '31', mother: '32', spouse: '', note: 'Học sinh lớp 8, năng khiếu vẽ.' },
    { id: '45', name: 'Nguyễn Đức Anh', gender: 'male', generation: 5, birth: '2006-01-28', death: '', father: '33', mother: '34', spouse: '', note: 'Con bác Khoa. Học sinh lớp 9, giỏi Toán.' },
    { id: '46', name: 'Lê Minh Châu', gender: 'female', generation: 5, birth: '2010-04-12', death: '', father: '39', mother: '40', spouse: '', note: 'Con anh Nam. Học sinh lớp 5.' }
  ];

  global.FTSampleData = {
    clanName: 'Dòng Họ Nguyễn Văn',
    members: members,
    /** Trả bản sao mới mỗi lần gọi để nơi dùng không sửa nhầm bản gốc. */
    clone: function () {
      return {
        clanName: this.clanName,
        exportDate: new Date().toISOString(),
        members: JSON.parse(JSON.stringify(this.members))
      };
    }
  };
})(window);
