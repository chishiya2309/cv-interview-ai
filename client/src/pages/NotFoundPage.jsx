import { NotFoundState } from '../components/NotFoundState.jsx';

export function NotFoundPage() {
  return (
    <NotFoundState
      code="404"
      badge="HTTP 404 · KHÔNG TÌM THẤY TRANG"
      title="Bit không tìm thấy trang bạn yêu cầu"
      description="Đường dẫn này không tồn tại trên hệ thống hoặc đã thay đổi. Bạn có thể quay lại trang trước hoặc chọn một lối đi nhanh bên dưới."
    />
  );
}
