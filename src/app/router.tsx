import { createBrowserRouter } from "react-router";
import { Root, RouteError } from "./Root";
import Home from "../pages/Home";
import Requests from "../pages/Requests";
import NewRequest from "../pages/NewRequest";
import RequestDetail from "../pages/RequestDetail";
import EditRequest from "../pages/EditRequest";
import CalendarPage from "../pages/Calendar";
import Profile from "../pages/Profile";
import NotFound from "../pages/NotFound";
import { trackNavDirection } from "../lib/transitions";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Home /> },
      { path: "requests", element: <Requests /> },
      { path: "requests/new", element: <NewRequest /> },
      { path: "requests/:id", element: <RequestDetail /> },
      { path: "requests/:id/edit", element: <EditRequest /> },
      { path: "calendar", element: <CalendarPage /> },
      { path: "profile", element: <Profile /> },
      // Admin screens load on demand: the importer pulls in the XLSX parser.
      { path: "admin/users", lazy: () => import("../pages/admin/Users").then((m) => ({ Component: m.default })) },
      { path: "admin/settings", lazy: () => import("../pages/admin/Settings").then((m) => ({ Component: m.default })) },
      { path: "admin/import", lazy: () => import("../pages/admin/Import").then((m) => ({ Component: m.default })) },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

trackNavDirection(router);
