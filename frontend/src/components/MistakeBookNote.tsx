// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file, dòng dẫn tới Sổ câu sai ở trang kết quả

import { Link } from 'react-router-dom';

/** Below a result with wrong answers that the learner may see. */
export const MistakeBookNote = () => (
  <p className="text-sm text-ink-soft">
    Các câu sai đã vào{' '}
    <Link to="/mistakes" className="font-semibold text-accent-text underline">
      Sổ câu sai
    </Link>
    .
  </p>
);
