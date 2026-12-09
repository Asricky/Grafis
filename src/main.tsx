import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router/dom";
import "./styles.css";
import { router } from "./app/router";
import { ToastProvider } from "./components/Toast";
import { ConfirmProvider } from "./components/Confirm";
import { ApiError, setUnauthorizedHandler } from "./lib/api";
import { keys } from "./lib/hooks";
import { initPwa } from "./lib/pwa";
import { paintTheme, storedTheme } from "./lib/theme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) => {
        const status = (err as ApiError).status;
        if (status === 401 || status === 403 || status === 404) return false;
        return count < 2;
      },
    },
  },
});

// A session that expires mid-use sends the user back to the login screen.
setUnauthorizedHandler(() => {
  if (queryClient.getQueryData(keys.bootstrap)) void queryClient.resetQueries({ queryKey: keys.bootstrap });
});

// theme-boot.js already did this before the first paint; repeat it in case that file failed to load.
paintTheme(storedTheme());
initPwa();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
