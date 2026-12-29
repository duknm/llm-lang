// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, bộ lọc giữ trên địa chỉ trang (tách từ ManageCoursesPage) để trang Bài tập dùng chung

import { useEffect, useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';

/**
 * A filter that is also kept in the address: Back from another page finds it again. What is typed does not wait for the
 * address, which changes a moment later: the letters would jump.
 */
export function useAddressFilter<T>(read: (params: URLSearchParams) => T, toParams: (filter: T) => Record<string, string>) {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState(() => read(params));
  const { key } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType === 'POP') setFilter(read(params));
  }, [key]);

  const change = (changes: Partial<T>) => {
    const next = { ...filter, ...changes };
    setFilter(next);
    setParams(toParams(next), { replace: true, preventScrollReset: true });
  };
  return [filter, change] as const;
}
