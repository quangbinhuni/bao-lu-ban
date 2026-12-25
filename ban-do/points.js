// Điểm mẫu cả nước: sông lớn nhất trong khoảng 8 km quanh xã, kèm ngưỡng tính sẵn từ mô hình GloFAS 2005-2025.
// q2, q5: lưu lượng ngày lớn nhất trong năm, giá trị giữa và giá trị cao thứ năm của 21 năm (m3/giây).
export const POINTS = {
  '00634': { lat: 21.075, lon: 105.775, q2: 15921, q5: 19098 }, // Tây Mỗ, Hà Nội
  '00706': { lat: 22.775, lon: 104.975, q2: 1025, q5: 1317 }, // Phú Linh, Tuyên Quang
  '01354': { lat: 22.725, lon: 105.725, q2: 19, q5: 32 }, // Huy Giáp, Cao Bằng
  '01576': { lat: 22.725, lon: 106.475, q2: 83, q5: 147 }, // Quảng Uyên, Cao Bằng
  '01969': { lat: 22.225, lon: 105.825, q2: 32, q5: 37 }, // Phủ Thông, Thái Nguyên
  '02449': { lat: 21.875, lon: 105.175, q2: 3881, q5: 5558 }, // Xuân Vân, Tuyên Quang
  '02923': { lat: 22.325, lon: 104.125, q2: 2376, q5: 3125 }, // Gia Phú, Lào Cai
  '03175': { lat: 21.975, lon: 102.975, q2: 50, q5: 63 }, // Chà Tở, Điện Biên
  '03256': { lat: 21.475, lon: 103.275, q2: 240, q5: 322 }, // Mường Ảng, Điện Biên
  '03430': { lat: 22.225, lon: 103.625, q2: 149, q5: 196 }, // Khun Há, Lai Châu
  '03433': { lat: 22.375, lon: 102.725, q2: 3118, q5: 4168 }, // Bum Tở, Lai Châu
  '03799': { lat: 21.275, lon: 103.725, q2: 69, q5: 90 }, // Muổi Nọi, Sơn La
  '03997': { lat: 21.025, lon: 104.575, q2: 6965, q5: 9483 }, // Tân Yên, Sơn La
  '04429': { lat: 21.875, lon: 104.625, q2: 2998, q5: 3935 }, // Tân Hợp, Lào Cai
  '05116': { lat: 20.625, lon: 105.375, q2: 15, q5: 18 }, // Mường Thàng, Phú Thọ
  '05482': { lat: 21.575, lon: 105.825, q2: 803, q5: 961 }, // Quan Triều, Thái Nguyên
  '06115': { lat: 21.975, lon: 106.525, q2: 544, q5: 694 }, // Tân Văn, Lạng Sơn
  '06529': { lat: 21.775, lon: 106.875, q2: 246, q5: 361 }, // Lộc Bình, Lạng Sơn
  '06946': { lat: 21.475, lon: 107.675, q2: 66, q5: 86 }, // Đường Hoa, Quảng Ninh
  '07030': { lat: 21.025, lon: 106.925, q2: 24, q5: 33 }, // Hoành Bồ, Quảng Ninh
  '07699': { lat: 21.225, lon: 106.225, q2: 884, q5: 1150 }, // Tân Tiến, Bắc Ninh
  '08494': { lat: 21.275, lon: 105.325, q2: 11667, q5: 13899 }, // Lâm Thao, Phú Thọ
  '10882': { lat: 20.775, lon: 106.525, q2: 3827, q5: 4245 }, // Hà Đông, Hải Phòng
  '12619': { lat: 20.675, lon: 106.225, q2: 56, q5: 79 }, // Diên Hà, Hưng Yên
  '13741': { lat: 20.325, lon: 106.025, q2: 123, q5: 146 }, // Vụ Bản, Ninh Bình
  '15001': { lat: 20.375, lon: 105.075, q2: 3647, q5: 5271 }, // Trung Hạ, Thanh Hóa
  '15835': { lat: 19.875, lon: 105.725, q2: 6382, q5: 9660 }, // Thiệu Trung, Thanh Hóa
  '16855': { lat: 19.325, lon: 104.375, q2: 1106, q5: 1357 }, // Chiêu Lưu, Nghệ An
  '17035': { lat: 19.375, lon: 105.225, q2: 156, q5: 247 }, // Quỳ Hợp, Nghệ An
  '17605': { lat: 18.975, lon: 105.525, q2: 154, q5: 238 }, // Hợp Minh, Nghệ An
  '18436': { lat: 18.475, lon: 105.725, q2: 87, q5: 130 }, // Trường Lưu, Hà Tĩnh
  '18748': { lat: 18.225, lon: 106.025, q2: 246, q5: 388 }, // Cẩm Lạc, Hà Tĩnh
  '19813': { lat: 16.475, lon: 107.525, q2: 1790, q5: 2635 }, // Thủy Xuân, Huế
  '20515': { lat: 15.825, lon: 108.025, q2: 3047, q5: 4852 }, // Hà Nha, Đà Nẵng
  '20878': { lat: 15.475, lon: 108.275, q2: 427, q5: 536 }, // Thạnh Bình, Đà Nẵng
  '21349': { lat: 14.975, lon: 108.725, q2: 950, q5: 1058 }, // Sơn Mai, Quảng Ngãi
  '21868': { lat: 14.075, lon: 108.975, q2: 37, q5: 64 }, // Hội Sơn, Gia Lai
  '22177': { lat: 13.225, lon: 109.125, q2: 48, q5: 59 }, // Vân Hòa, Đắk Lắk
  '22597': { lat: 12.475, lon: 109.125, q2: 833, q5: 1029 }, // Nam Ninh Hòa, Khánh Hòa
  '22822': { lat: 11.675, lon: 108.825, q2: 560, q5: 745 }, // Mỹ Sơn, Khánh Hòa
  '23173': { lat: 11.125, lon: 107.725, q2: 343, q5: 413 }, // Đồng Kho, Lâm Đồng
  '23401': { lat: 14.575, lon: 107.825, q2: 2300, q5: 2916 }, // Đăk Tô, Quảng Ngãi
  '23611': { lat: 13.925, lon: 107.975, q2: 34, q5: 42 }, // Gào, Gia Lai
  '24022': { lat: 13.475, lon: 108.375, q2: 288, q5: 386 }, // Ia Pa, Gia Lai
  '24265': { lat: 12.925, lon: 107.975, q2: 7, q5: 8 }, // Ea Kiết, Đắk Lắk
  '24454': { lat: 12.525, lon: 108.275, q2: 235, q5: 441 }, // Dang Kang, Đắk Lắk
  '24730': { lat: 12.125, lon: 107.625, q2: 20, q5: 30 }, // Trường Xuân, Lâm Đồng
  '24958': { lat: 11.725, lon: 108.325, q2: 276, q5: 364 }, // Đức Trọng, Lâm Đồng
  '25255': { lat: 11.625, lon: 106.775, q2: 54, q5: 76 }, // Long Hà, Đồng Nai
  '25645': { lat: 11.225, lon: 106.075, q2: 720, q5: 1155 }, // Hòa Thành, Tây Ninh
  '26326': { lat: 10.925, lon: 107.175, q2: 14, q5: 18 }, // Dầu Giây, Đồng Nai
  '26572': { lat: 10.575, lon: 107.275, q2: 194, q5: 236 }, // Tam Long, Hồ Chí Minh
  '26773': { lat: 10.925, lon: 106.625, q2: 674, q5: 899 }, // Thới An, Hồ Chí Minh
  '28051': { lat: 10.575, lon: 106.325, q2: 890, q5: 1103 }, // Mỹ Thạnh, Tây Ninh
  '28366': { lat: 10.525, lon: 106.025, q2: 37, q5: 52 }, // Hậu Mỹ, Đồng Tháp
  '29410': { lat: 9.875, lon: 106.475, q2: 456, q5: 611 }, // Hòa Minh, Vĩnh Long
  '29734': { lat: 10.175, lon: 106.075, q2: 97, q5: 115 }, // Hòa Hiệp, Vĩnh Long
  '30481': { lat: 10.575, lon: 105.175, q2: 956, q5: 1095 }, // Thạnh Mỹ Tây, An Giang
  '30958': { lat: 9.725, lon: 105.175, q2: 153, q5: 190 }, // Định Hòa, An Giang
  '31309': { lat: 9.975, lon: 105.675, q2: 99, q5: 116 }, // Trường Long, Cần Thơ
  '31591': { lat: 9.525, lon: 105.925, q2: 24, q5: 26 }, // Mỹ Hương, Cần Thơ
  '31951': { lat: 9.225, lon: 105.425, q2: 35, q5: 41 }, // Láng Tròn, Cà Mau
  '32137': { lat: 8.975, lon: 105.025, q2: 25, q5: 29 }, // Tân Hưng, Cà Mau
};
