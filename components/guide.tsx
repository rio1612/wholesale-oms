export function UserGuide() {
  return <div className="guide-sections">
    <details open>
      <summary>Danh mục, hình ảnh và báo giá</summary>
      <ol className="guide-list">
        <li>Tìm theo tên sản phẩm hoặc mã SKU. SKU là mã doanh nghiệp dùng để nhận diện một mặt hàng hay một quy cách cụ thể.</li>
        <li>Chọn <strong>Thêm sản phẩm</strong> để tạo SKU. Để sửa sản phẩm có sẵn, bấm vào ảnh hoặc ô ảnh của sản phẩm.</li>
        <li>Chọn ảnh JPG, PNG hoặc WebP trong trường <strong>Ảnh sản phẩm</strong>, xem ảnh rồi bấm <strong>Lưu sản phẩm</strong>.</li>
        <li>Chọn <strong>Báo giá nhanh</strong>, nhập sản phẩm, số lượng và đơn giá. Bấm <strong>Xem báo giá</strong> để kiểm tra tổng tiền và in bản gửi khách. Báo giá chưa phát sinh đơn bán hay biến động tồn kho.</li>
      </ol>
    </details>
    <details>
      <summary>Tạo đơn bán và phát hành hóa đơn</summary>
      <ol className="guide-list">
        <li>Vào <strong>Đơn bán → Tạo đơn bán</strong>. Chọn Bán sỉ hoặc Walmart Marketplace. Với Walmart, nhập mã đơn đã có trên sàn.</li>
        <li>Nhập khách hàng, chọn SKU, số lượng và đơn giá. Bấm <strong>Lưu đơn bán</strong> để lưu nháp. Có thể sửa nháp trước khi chốt.</li>
        <li>Bấm <strong>Xác nhận đơn</strong> để phát hành invoice. Mở hóa đơn từ chi tiết đơn hoặc từ mục <strong>Hóa đơn</strong> để xem và in.</li>
      </ol>
    </details>
    <details>
      <summary>Xuất kho và kiểm tra người duyệt</summary>
      <ol className="guide-list">
        <li>Mở đơn có trạng thái <strong>Chờ xuất</strong>, kiểm tra các dòng hàng rồi bấm <strong>Xuất hàng</strong>.</li>
        <li>Điền tên người thực sự duyệt phiếu vào trường <strong>Người duyệt</strong>. Kelvin là tên mẫu có sẵn. Bấm <strong>Xác nhận xuất</strong> để ghi phiếu và giảm tồn nếu kho đủ hàng.</li>
        <li>Vào <strong>Kho hàng → Lịch sử nhập xuất</strong>. Tìm theo SKU hoặc số phiếu rồi mở chi tiết để kiểm tra tên đã lưu, biến động và đơn nguồn. Bản demo lưu tên do người thao tác nhập.</li>
      </ol>
    </details>
    <details>
      <summary>Tạo đơn nhập nháp và đặt bù</summary>
      <ol className="guide-list">
        <li>Vào <strong>Đơn nhập → Tạo đơn nhập</strong>. Từ một SKU tồn thấp, cũng có thể chọn <strong>Đặt bù</strong> để điền sẵn mặt hàng cần bổ sung.</li>
        <li>Chọn nhà cung cấp, SKU và số lượng. Nhập ngày dự kiến nhận nếu biết.</li>
        <li>Bấm <strong>Lưu đơn nhập</strong>. Đơn mới ở trạng thái <strong>Nháp</strong> và có thể sửa. Khi đã chốt nội dung đặt mua, bấm <strong>Xác nhận đặt hàng</strong> để chuyển sang <strong>Đã đặt</strong>.</li>
      </ol>
    </details>
    <details>
      <summary>Nhận hàng và đối soát tồn</summary>
      <ol className="guide-list">
        <li>Mở đơn nhập ở trạng thái <strong>Đã đặt</strong>, bấm <strong>Nhận hàng</strong>.</li>
        <li>Nhập số lượng thực nhận và tên người duyệt. Bản demo ghi phiếu nhập khi nhận đủ tất cả các dòng. Nếu nhận thiếu, app báo rõ SKU và lượng chênh.</li>
        <li>Bấm <strong>Xác nhận thực nhận</strong>, rồi kiểm tra phiếu nhập và số tồn. Tổng quan cảnh báo khi tồn thực tế chạm hoặc thấp hơn ngưỡng của SKU.</li>
      </ol>
    </details>
    <details>
      <summary>Phiên demo và cách bắt đầu lại</summary>
      <p>Bộ dữ liệu mẫu được nạp sẵn để kiểm thử với người dùng nghiệp vụ, gọi tắt là UAT. Thay đổi được lưu riêng theo cookie của trình duyệt. Tải lại trang hoặc mở tab mới trong cùng hồ sơ vẫn dùng phiên đó. Dùng một hồ sơ trình duyệt khác hoặc cửa sổ ẩn danh mới để thử từ dữ liệu ban đầu.</p>
    </details>
  </div>;
}
