import { createBrowserRouter, createHashRouter } from "react-router-dom";
import { Layout } from "./Layout";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { RoadmapPage } from "../features/roadmap/RoadmapPage";
import { ModulePage } from "../features/modules/ModulePage";
import { AuthPage } from "../features/auth/AuthPage";
import { ComingSoon, NotFound } from "../features/placeholder/ComingSoon";
import { QuizIndexPage } from "../features/quiz/QuizIndexPage";
import { QuizPage } from "../features/quiz/QuizPage";
import { TerminalPage } from "../features/terminal/TerminalPage";
import { GlossaryPage } from "../features/glossary/GlossaryPage";
import { InterviewPage } from "../features/interview/InterviewPage";
import { AssignmentsPage } from "../features/assignments/AssignmentsPage";

export const routes = [
  {
    element: <Layout />,
    children: [
      { path: "/", element: <DashboardPage /> },
      { path: "/roadmap", element: <RoadmapPage /> },
      { path: "/modules/:module", element: <ModulePage /> },
      {
        path: "/modules/:module/:chapter/:lesson",
        // Markdown + Mermaid renderer bada hai, isliye lesson page alag chunk mein load hota hai.
        lazy: () => import("../features/lesson/LessonPage").then((m) => ({ Component: m.LessonPage })),
      },
      { path: "/quiz", element: <QuizIndexPage /> },
      { path: "/quiz/:module/:chapter", element: <QuizPage /> },
      { path: "/login", element: <AuthPage mode="login" /> },
      { path: "/register", element: <AuthPage mode="register" /> },
      { path: "/terminal", element: <TerminalPage /> },
      {
        path: "/playground",
        // Monaco editor bada hai — sirf is page pe load hota hai.
        lazy: () => import("../features/playground/PlaygroundPage").then((m) => ({ Component: m.PlaygroundPage })),
      },
      { path: "/project", element: <ComingSoon title="Employee Management System" phase={5} what="16-step end-to-end project: Visual Studio se AKS aur Grafana tak." /> },
      { path: "/glossary", element: <GlossaryPage /> },
      { path: "/assignments", element: <AssignmentsPage /> },
      { path: "/interview", element: <InterviewPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
];

// Static preview (claude.ai artifact) mein server-side routing nahi hoti, isliye wahan hash router.
// GitHub Pages jaise sub-path hosting (/devops-academy/) ke liye basename = Vite ka BASE_URL.
const basename = import.meta.env.BASE_URL.startsWith("/") ? import.meta.env.BASE_URL.replace(/\/$/, "") || "/" : "/";

export const router =
  import.meta.env.VITE_HASH_ROUTER === "1" ? createHashRouter(routes) : createBrowserRouter(routes, { basename });
