// LỊCH SỬ THAY ĐỔI
// 2027-01-01: hai đường dẫn in đề, ngoài khung chung
// 2026-12-31: thêm Sổ câu sai và phiên làm lại
// 2026-12-30: thêm trang Hình ảnh của Admin
// 2026-12-30: thêm các trang bài về nhà của người học và người dạy
// 2026-12-29: thêm tab Bài tập và trang kết quả của một bài
// 2026-12-29: /manage luôn đưa tới danh sách khóa
// 2026-12-29: trang khóa học có hai khung; link về trang chủ của trang 404 không còn chứa nút bên trong
// 2026-12-29: trang soạn quiz có đường dẫn riêng trong khu Quản lý
// 2026-12-29: khu Quản lý có nhiều đường dẫn (khóa, học viên, cài đặt); link /progress cũ chuyển sang /learners
// 2026-12-28: thêm route /lessons/:id/quiz, không có khung chung
// 2026-12-28: chuyển sang createBrowserRouter để nhớ vị trí cuộn; thêm màn báo lỗi khi một trang hỏng
// 2026-12-25: thêm route /join
// 2026-12-24: trang 404 có mèo, màu theo vai trò
// 2026-12-24: thao tác ghi khi mất mạng thì báo lỗi ngay (networkMode 'always')
// 2026-12-23: thêm dòng báo máy chủ đang khởi động; không tự gửi lại request bị timeout
// 2026-12-23: thêm route tiến độ lớp và tiến độ của một người học
// 2026-12-23: bỏ prop future của BrowserRouter (React Router 7 đã bật mặc định)
// 2026-12-23: thêm route /review
// 2026-12-18: gỡ route bài tập, lịch sử nộp bài, bảng xếp hạng; ApiError lấy từ api/client

import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Link,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  ScrollRestoration,
  createBrowserRouter,
  createRoutesFromElements,
  useLocation,
  useParams,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, ConnectionError } from '@/api/client';
import { ThemeProvider } from '@/context/ThemeContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppLayout, EDITOR_PAGE, SPLIT_PAGE } from '@/components/layout/AppLayout';
import { SlowRequestNotice } from '@/components/SlowRequestNotice';
import { SessionErrorNotice } from '@/components/SessionErrorNotice';
import { Cat } from '@/components/Cat';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { JoinPage } from '@/pages/JoinPage';
import { CoursesPage } from '@/pages/CoursesPage';
import { CourseDetailPage } from '@/pages/CourseDetailPage';
import { LessonPage } from '@/pages/LessonPage';
import { CourseContentPage } from '@/pages/manage/CourseContentPage';
import { CourseSettingsPage } from '@/pages/manage/CourseSettingsPage';
import { AssignmentFormPage } from '@/pages/manage/AssignmentFormPage';
import { AssignmentResultsPage } from '@/pages/manage/AssignmentResultsPage';
import { ExerciseResultPage } from '@/pages/manage/ExerciseResultPage';
import { ExercisesPage } from '@/pages/manage/ExercisesPage';
import { ManageArea } from '@/pages/manage/ManageArea';
import { ManageCourseLayout } from '@/pages/manage/ManageCourseLayout';
import { ManageCoursesPage } from '@/pages/manage/ManageCoursesPage';
import { QuizEditorPage } from '@/pages/manage/QuizEditorPage';
import { QuizPrintPage } from '@/pages/manage/QuizPrintPage';
import { ClassProgressPage } from '@/pages/ClassProgressPage';
import { LearnerProgressPage } from '@/pages/LearnerProgressPage';
import { AdminImagesPage } from '@/pages/AdminImagesPage';
import { AdminUsersPage } from '@/pages/AdminUsersPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { AssignmentPage } from '@/pages/AssignmentPage';
import { AssignmentQuizPage } from '@/pages/AssignmentQuizPage';
import { AssignmentResultPage } from '@/pages/AssignmentResultPage';
import { CourseAssignmentsPage } from '@/pages/CourseAssignmentsPage';
import { QuizPage } from '@/pages/QuizPage';
import { MistakePracticePage } from '@/pages/MistakePracticePage';
import { MistakesPage } from '@/pages/MistakesPage';
import { ReviewPage } from '@/pages/ReviewPage';
import { Button, buttonClass } from '@/components/ui/primitives';
import type { UserRole } from '@/types/api';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          return false;
        }
        // It already took two minutes.
        if (error instanceof ConnectionError && error.isTimeout) return false;
        return failureCount < 1;
      },
    },
    // Offline must be an error: a save waiting for the network would keep its button or dialog locked.
    mutations: { networkMode: 'always' },
  },
});

function NotFoundPage() {
  return (
    <div className="max-w-md mx-auto my-20 px-4 text-center space-y-4">
      <Cat pose="confused" className="mx-auto h-40 w-40" />
      <div className="text-5xl font-extrabold text-accent-text">404</div>
      <h1 className="text-xl font-bold text-ink">Trang không tồn tại</h1>
      <p className="text-sm text-ink-muted">Đường dẫn bạn truy cập không có trong hệ thống.</p>
      <Link to="/" className={buttonClass('primary', 'lg')}>
        Về trang chủ
      </Link>
    </div>
  );
}

/** Without this the router shows its own error page, in English. */
function CrashPage() {
  return (
    <div className="max-w-md mx-auto my-20 px-4 text-center space-y-4">
      <Cat pose="confused" className="mx-auto h-40 w-40" />
      <h1 className="text-xl font-bold text-ink">Trang này đang gặp lỗi</h1>
      <p role="alert" className="text-sm text-ink-muted">
        Bạn thử tải lại trang. Nếu vẫn lỗi thì về trang chủ rồi mở lại.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="lg" onClick={() => window.location.reload()}>
          Tải lại trang
        </Button>
        {/* Loads everything again, unlike a <Link>. */}
        <a href="/" className={buttonClass('outline', 'lg')}>
          Về trang chủ
        </a>
      </div>
    </div>
  );
}

/** Stands outside AppLayout, so it has to say itself why nothing can be shown. Never above an attempt under way. */
function QuizRoute({ roles, children }: { roles?: UserRole[]; children: ReactNode }) {
  const { user } = useAuth();
  return (
    <>
      {!user && <SessionErrorNotice />}
      <ProtectedRoute roles={roles}>
        {children}
      </ProtectedRoute>
    </>
  );
}

/** Links from before the class moved into a tab of the course. */
function OldProgressLink() {
  const { courseId } = useParams();
  const { search } = useLocation();
  return <Navigate to={{ pathname: `/manage/courses/${courseId}/learners`, search }} replace />;
}

const routes = createRoutesFromElements(
  <Route
    element={
      <>
        <Outlet />
        {/* A new page starts at the top, Back returns to where it was. */}
        <ScrollRestoration />
      </>
    }
    errorElement={<CrashPage />}
  >
    <Route element={<AppLayout />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/join" element={<JoinPage />} />
      <Route path="/courses" element={<CoursesPage />} />
      <Route path="/courses/:slug" element={<CourseDetailPage />} handle={SPLIT_PAGE} />
      {[
        { path: '/courses/:slug/assignments', page: <CourseAssignmentsPage /> },
        { path: '/assignments/:id', page: <AssignmentPage /> },
        { path: '/assignments/:id/result', page: <AssignmentResultPage /> },
        { path: '/mistakes', page: <MistakesPage /> },
      ].map(({ path, page }) => (
        <Route key={path} path={path} element={<ProtectedRoute>{page}</ProtectedRoute>} />
      ))}
      <Route
        path="/lessons/:id"
        element={
          <ProtectedRoute>
            <LessonPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/review"
        element={
          <ProtectedRoute>
            <ReviewPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/manage"
        element={
          <ProtectedRoute roles={['Author', 'Admin']}>
            <ManageArea />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/manage/courses" replace />} />
        <Route path="courses" element={<ManageCoursesPage />} />
        <Route path="courses/:courseId/progress" element={<OldProgressLink />} />
        <Route path="courses/:courseId/lessons/:lessonId/quiz" element={<QuizEditorPage />} handle={EDITOR_PAGE} />
        <Route path="courses/:courseId/homework/:assignmentId/quiz" element={<QuizEditorPage />} handle={EDITOR_PAGE} />
        <Route path="courses/:courseId" element={<ManageCourseLayout />}>
          <Route index element={<CourseContentPage />} handle={SPLIT_PAGE} />
          <Route path="learners" element={<ClassProgressPage />} />
          <Route path="learners/:userId" element={<LearnerProgressPage />} handle={SPLIT_PAGE} />
          <Route path="exercises" element={<ExercisesPage />} />
          <Route path="exercises/lessons/:lessonId" element={<ExerciseResultPage />} />
          <Route path="exercises/new" element={<AssignmentFormPage />} />
          <Route path="exercises/homework/:assignmentId" element={<AssignmentResultsPage />} />
          <Route path="exercises/homework/:assignmentId/edit" element={<AssignmentFormPage />} />
          <Route path="settings" element={<CourseSettingsPage />} />
        </Route>
      </Route>
      <Route
        path="/admin/users"
        element={
          <ProtectedRoute roles={['Admin']}>
            <AdminUsersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/images"
        element={
          <ProtectedRoute roles={['Admin']}>
            <AdminImagesPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Route>
    <Route path="/lessons/:id/quiz" element={<QuizRoute><QuizPage /></QuizRoute>} />
    <Route path="/assignments/:id/quiz" element={<QuizRoute><AssignmentQuizPage /></QuizRoute>} />
    <Route path="/mistakes/practice" element={<QuizRoute><MistakePracticePage /></QuizRoute>} />
    {['lessons/:lessonId', 'homework/:assignmentId'].map((owner) => (
      <Route
        key={owner}
        path={`/manage/courses/:courseId/${owner}/print`}
        element={<QuizRoute roles={['Author', 'Admin']}><QuizPrintPage /></QuizRoute>}
      />
    ))}
  </Route>
);

export default function App() {
  // Made here and not next to `routes`, because it reads the address right away.
  const [router] = useState(() => createBrowserRouter(routes));
  return (
    <QueryClientProvider client={queryClient}>
      <SlowRequestNotice />
      <ThemeProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
