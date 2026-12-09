import React, { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { FileText, ShieldCheck, Ticket, Users } from "lucide-react";
import "../styles/policy.css";

// Nội dung bám theo quy tắc đang chạy trong hệ thống (bookingservice, identityservice, VNPay, Brevo)
// để khi được hỏi có thể chỉ ra phần code tương ứng.
const SECTIONS = [
  {
    id: "dieu-khoan",
    icon: FileText,
    title: "Điều khoản sử dụng",
    blocks: [
      {
        heading: "Tài khoản",
        items: [
          "Bạn có thể đăng ký bằng email (xác nhận bằng mã gửi qua email) hoặc đăng nhập bằng tài khoản Google.",
          "Bạn chịu trách nhiệm giữ bí mật mật khẩu và mọi giao dịch phát sinh từ tài khoản của mình.",
          "Thông tin hồ sơ (họ tên, ngày sinh, số điện thoại, địa chỉ) cần chính xác để nhận vé và được hỗ trợ khi cần.",
        ],
      },
      {
        heading: "Đặt vé và thanh toán",
        items: [
          "Giá vé hiển thị theo loại ghế và suất chiếu tại thời điểm đặt; tổng tiền được chốt khi bạn chuyển sang thanh toán.",
          "Thanh toán trực tuyến qua cổng VNPay. Đơn chỉ được xác nhận khi hệ thống nhận kết quả thanh toán thành công.",
          "Mã khuyến mãi áp dụng theo điều kiện của từng chương trình (hạng thành viên, thời hạn, số lượt). Mã đã dùng cho đơn bị hủy sẽ được trả lại.",
        ],
      },
      {
        heading: "Hành vi bị cấm",
        items: [
          "Dùng công cụ tự động để giữ ghế hàng loạt, hoặc giữ ghế rồi bỏ thanh toán nhiều lần nhằm chiếm chỗ.",
          "Mua đi bán lại vé để trục lợi, sử dụng mã vé của người khác khi chưa được đồng ý.",
          "Can thiệp, dò quét hoặc làm gián đoạn hoạt động của hệ thống.",
        ],
      },
    ],
  },
  {
    id: "bao-mat",
    icon: ShieldCheck,
    title: "Chính sách bảo mật",
    blocks: [
      {
        heading: "Thông tin chúng tôi thu thập",
        items: [
          "Thông tin tài khoản: email, họ tên, ngày sinh, giới tính, số điện thoại, địa chỉ.",
          "Lịch sử đặt vé, chi tiêu trong năm và hạng thành viên để áp dụng ưu đãi.",
          "Khi đăng nhập bằng Google, chúng tôi chỉ nhận email và tên hiển thị từ Google.",
        ],
      },
      {
        heading: "Cách chúng tôi sử dụng",
        items: [
          "Xử lý đơn đặt vé, gửi vé điện tử kèm mã QR qua email.",
          "Tính hạng thành viên và áp dụng mã giảm giá phù hợp.",
          "Hỗ trợ khách hàng khi có yêu cầu hủy vé hoặc sự cố thanh toán.",
        ],
      },
      {
        heading: "Bảo vệ thông tin",
        items: [
          "Thông tin thẻ/tài khoản ngân hàng được nhập trực tiếp trên trang của VNPay; hệ thống không lưu số thẻ.",
          "Mật khẩu do máy chủ xác thực quản lý ở dạng mã hóa; nhân viên không xem được mật khẩu của bạn.",
          "Email vé được gửi qua nhà cung cấp dịch vụ email; chúng tôi không bán hoặc chia sẻ dữ liệu cho bên thứ ba vì mục đích quảng cáo.",
        ],
      },
      {
        heading: "Quyền của bạn",
        items: [
          "Xem và chỉnh sửa thông tin cá nhân tại trang Thành viên.",
          "Liên hệ cskh@cgv.vn để được hỗ trợ về dữ liệu cá nhân.",
        ],
      },
    ],
  },
  {
    id: "quy-dinh-ve",
    icon: Ticket,
    title: "Quy định vé & Đổi trả",
    blocks: [
      {
        heading: "Chọn ghế và giữ chỗ",
        items: [
          "Mỗi lần đặt chọn tối đa 8 ghế.",
          "Ghế đôi (Sweetbox) được bán theo cặp, không bán lẻ một ghế.",
          "Sau khi chọn ghế, chỗ ngồi được giữ trong 10 phút để bạn hoàn tất thanh toán. Hết thời gian, ghế tự động được mở lại cho người khác.",
          "Để chống giữ chỗ trục lợi, hệ thống có thể tạm khóa chức năng đặt vé 15 phút đối với tài khoản để hết hạn hoặc hủy thanh toán 3 lần trong vòng 1 giờ.",
        ],
      },
      {
        heading: "Hủy vé và hoàn tiền",
        items: [
          "Vé chưa thanh toán: bạn có thể hủy trực tiếp, ghế được mở lại ngay.",
          "Vé đã thanh toán: gửi yêu cầu hủy tại mục Vé của tôi trong trang Thành viên, trước giờ bắt đầu suất chiếu. Quản trị viên duyệt yêu cầu và hoàn tiền về phương thức thanh toán ban đầu.",
          "Không nhận yêu cầu hủy khi suất chiếu đã bắt đầu hoặc vé đã được soát vào rạp. Yêu cầu đang chờ xử lý sẽ tự bị từ chối nếu vé được soát.",
          "Mỗi vé chỉ có một yêu cầu hủy được xử lý tại một thời điểm.",
        ],
      },
      {
        heading: "Vào rạp",
        items: [
          "Xuất trình mã QR trên vé điện tử để nhân viên soát vé. Mỗi mã chỉ dùng được một lần.",
          "Vui lòng có mặt trước giờ chiếu; vé không được đổi sang suất chiếu khác.",
        ],
      },
    ],
  },
  {
    id: "do-tuoi",
    icon: Users,
    title: "Tiêu chuẩn độ tuổi",
    intro: "Mỗi phim được gắn nhãn độ tuổi theo quy định phân loại phim. Nhân viên có thể yêu cầu xuất trình giấy tờ tùy thân khi soát vé.",
    ages: [
      { code: "P", cls: "age-p", text: "Phim được phép phổ biến đến người xem ở mọi độ tuổi." },
      { code: "K", cls: "age-k", text: "Phim dành cho người xem dưới 13 tuổi, phải có cha mẹ hoặc người giám hộ đi cùng." },
      { code: "T13", cls: "age-t13", text: "Phim dành cho người xem từ đủ 13 tuổi trở lên (13+)." },
      { code: "T16", cls: "age-t16", text: "Phim dành cho người xem từ đủ 16 tuổi trở lên (16+)." },
      { code: "T18", cls: "age-t18", text: "Phim dành cho người xem từ đủ 18 tuổi trở lên (18+)." },
    ],
    outro: "Rạp có quyền từ chối phục vụ nếu người xem không đủ độ tuổi theo nhãn phim; trường hợp này vé không được hoàn tiền.",
  },
];

export default function PolicyPage() {
  const { hash } = useLocation();

  // React Router không tự cuộn tới #anchor: cuộn tới mục được chọn từ footer
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);

  return (
    <div className="policy-page">
      <header className="policy-head">
        <h1>Chính sách & Quy định</h1>
        <p>Áp dụng cho việc đặt vé trực tuyến trên website. Nội dung phục vụ đồ án môn học, mô tả đúng cách hệ thống đang vận hành.</p>
      </header>

      <div className="policy-layout">
        <nav className="policy-toc" aria-label="Mục lục chính sách">
          {SECTIONS.map(({ id, icon: Icon, title }) => (
            <Link key={id} to={`#${id}`} className={`policy-toc-link ${hash === `#${id}` ? "active" : ""}`}>
              <Icon size={17} aria-hidden="true" /> {title}
            </Link>
          ))}
        </nav>

        <div className="policy-body">
          {SECTIONS.map(({ id, icon: Icon, title, blocks, intro, ages, outro }) => (
            <section key={id} id={id} className="policy-section">
              <h2><Icon size={22} aria-hidden="true" /> {title}</h2>
              {intro && <p className="policy-text">{intro}</p>}
              {blocks?.map((b) => (
                <div key={b.heading} className="policy-block">
                  <h3>{b.heading}</h3>
                  <ul>
                    {b.items.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </div>
              ))}
              {ages && (
                <ul className="policy-ages">
                  {ages.map((a) => (
                    <li key={a.code}>
                      <span className={`policy-age policy-${a.cls}`}>{a.code}</span>
                      <span>{a.text}</span>
                    </li>
                  ))}
                </ul>
              )}
              {outro && <p className="policy-text">{outro}</p>}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
