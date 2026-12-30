// LỊCH SỬ THAY ĐỔI
// 2026-12-30: STAYS_HERE: đổi địa chỉ trong cùng trang thì không hỏi
// 2026-12-29: tạo file, hỏi trước khi rời màn đang soạn dở ở khu Quản lý

import { useEffect, useRef, useState } from 'react';
import { useBlocker, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

/** State for a `navigate` that only writes in the address what is chosen on this screen. */
export const STAYS_HERE = { staysHere: true };

/** Asks whether to leave the screen that has unsaved changes. Null when there is no such screen. */
let askToLeave: (() => boolean) | null = null;

/**
 * While `isDirty`, every way out of this screen asks first: links, Back and Forward, logging out, closing the tab. The
 * router can only hold one blocker, so use it once per screen. `getQuestion` runs when it asks: it must say what will
 * really be lost. A screen that goes away by itself (session over, another user) is unmounted first and asks nothing.
 *
 * Returns what to call before leaving without a question: the changes are saved, or giving them up was agreed to.
 */
export function useLeaveGuard(isDirty: boolean, getQuestion: () => string) {
  const question = useRef(getQuestion);
  useEffect(() => {
    question.current = getQuestion;
  });
  const [ask] = useState(() => () => window.confirm(question.current()));

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    askToLeave = ask;
    window.addEventListener('beforeunload', warn);
    return () => {
      if (askToLeave === ask) askToLeave = null;
      window.removeEventListener('beforeunload', warn);
    };
  }, [isDirty, ask]);

  // A footnote in a preview only changes the hash.
  useBlocker(
    ({ currentLocation, nextLocation }) =>
      askToLeave !== null &&
      !(currentLocation.pathname === nextLocation.pathname && nextLocation.state?.staysHere) &&
      (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search) &&
      !askToLeave()
  );

  // Only its own: a save may end after another screen has opened.
  return () => {
    if (askToLeave === ask) askToLeave = null;
  };
}

/** Logs out, unless there are unsaved changes the user would rather keep. */
export function useLogout(returnState?: unknown) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  return () => {
    if (askToLeave && !askToLeave()) return;
    askToLeave = null;
    // Leaves first: a page that needs a login would send the next user back to it.
    navigate('/login', { state: returnState, flushSync: true });
    logout();
  };
}
