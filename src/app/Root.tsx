import { isRouteErrorResponse, useRouteError } from "react-router";
import { Ban, Database, RefreshCw } from "lucide-react";
import { ApiError } from "../lib/api";
import { useEffect } from "react";
import { useBootstrap } from "../lib/hooks";
import { useSignOut } from "../components/SignOut";
import { rememberSignedIn, useNightTheme, wasSignedOut } from "../lib/theme";
import { BrandMark } from "../components/AuthChrome";
import { Button, ButtonLink, EmptyState, Skeleton, Spinner } from "../components/ui";
import Login from "../pages/Login";
import Onboarding from "../pages/Onboarding";
import AwaitingApproval from "../pages/AwaitingApproval";
import AccountDeleted from "../pages/AccountDeleted";
import { awaitingApproval } from "../../shared/workflow";
import { SessionContext } from "./session";
import { Shell } from "./Shell";
import { UpdatePrompt } from "../components/UpdatePrompt";

/** Signed out last time: a black screen with the mark, so the sign-in screen settles in without a jump. */
function SignInSplash() {
  useNightTheme();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6" aria-busy aria-label="Memuat DCM Workspace">
      <BrandMark size={64} className="animate-fade-in" />
      <Spinner className="size-5 text-muted" />
    </div>
  );
}

/** The app's own outline while the session loads, so the first screen settles in place instead of popping in. */
function Splash() {
  if (wasSignedOut()) return <SignInSplash />;
  return (
    <div className="min-h-dvh" aria-busy aria-label="Memuat DCM Workspace">
      <div className="glass-dark fixed inset-y-3 left-3 hidden w-[88px] flex-col items-center gap-3 rounded-[28px] py-4 lg:flex">
        <Skeleton className="size-11 rounded-full" />
        <Skeleton className="mt-2 size-12 rotate-45 rounded-[12px]" />
        <Skeleton className="mt-4 h-[52px] w-[60px] rounded-[18px]" />
        <Skeleton className="h-[52px] w-[60px] rounded-[18px]" />
        <Skeleton className="h-[52px] w-[60px] rounded-[18px]" />
      </div>
      <div className="mx-auto max-w-[1180px] px-4 pt-[calc(env(safe-area-inset-top)+16px)] sm:px-6 lg:pr-8 lg:pl-[132px] lg:pt-8">
        <div className="flex items-center gap-3 pt-1">
          <Skeleton className="size-11 rounded-full" />
          <div className="flex-1" />
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="size-11 rounded-full" />
        </div>
        <div className="flex flex-col items-center pt-9 pb-7">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-3 h-9 w-48 lg:h-12 lg:w-64" />
          <Skeleton className="mt-3 h-6 w-20 rounded-full" />
        </div>
        <Skeleton className="mx-auto h-14 w-full max-w-[440px] rounded-full" />
        <Skeleton className="mt-11 h-[270px] w-full rounded-card" />
        <Skeleton className="mt-9 h-6 w-36" />
        <div className="mt-3 flex gap-2.5 overflow-hidden">
          <Skeleton className="h-12 w-36 shrink-0 rounded-full" />
          <Skeleton className="h-12 w-32 shrink-0 rounded-full" />
          <Skeleton className="h-12 w-28 shrink-0 rounded-full" />
        </div>
      </div>
      <div className="glass-dark fixed inset-x-4 bottom-[max(env(safe-area-inset-bottom),12px)] mx-auto h-[68px] max-w-[420px] rounded-[26px] lg:hidden" />
    </div>
  );
}

function FullScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-5">
      <div className="card w-full max-w-md animate-rise-in">{children}</div>
    </div>
  );
}

function Blocked() {
  useNightTheme();
  const { signOut } = useSignOut();
  return (
    <FullScreen>
      <EmptyState
        icon={<Ban className="size-6" />}
        title="Akun kamu diblokir"
        action={
          <Button variant="secondary" onClick={() => void signOut()}>
            Keluar
          </Button>
        }
      >
        Hubungi admin DCM kalau menurutmu ini keliru.
      </EmptyState>
    </FullScreen>
  );
}

function SetupNeeded({ message }: { message: string }) {
  return (
    <FullScreen>
      <EmptyState icon={<Database className="size-6" />} title="Database belum tersambung">
        {message} Ikuti langkah di docs/SETUP.md, lalu muat ulang halaman ini.
      </EmptyState>
    </FullScreen>
  );
}

function LoadFailed({ message, retry }: { message: string; retry: () => void }) {
  return (
    <FullScreen>
      <EmptyState
        icon={<RefreshCw className="size-6" />}
        title="Data belum bisa dimuat"
        action={
          <Button onClick={retry} icon={<RefreshCw className="size-4" />}>
            Coba lagi
          </Button>
        }
      >
        {message}
      </EmptyState>
    </FullScreen>
  );
}

/** Decides between login, profile setup, the approval wait and the app, keeping the URL so deep links survive sign-in. */
/** Every screen, signed in or not, hears about a new deploy. */
export function Root() {
  return (
    <>
      <Screen />
      <UpdatePrompt />
    </>
  );
}

function Screen() {
  const boot = useBootstrap();
  if (boot.isPending) return <Splash />;
  if (boot.error) {
    const e = boot.error as ApiError;
    if (e.code === "account_deleted") return <AccountDeleted />;
    if (e.status === 401) return <Login />;
    if (e.code === "blocked") return <Blocked />;
    if (e.code === "store_missing" || e.status === 503) return <SetupNeeded message={e.message} />;
    return <LoadFailed message={e.message} retry={() => void boot.refetch()} />;
  }
  if (boot.data.needsProfile || boot.data.needsPassword) return <Onboarding boot={boot.data} />;
  if (awaitingApproval(boot.data.me)) return <AwaitingApproval boot={boot.data} />;
  return <SignedIn boot={boot.data} />;
}

function SignedIn({ boot }: { boot: NonNullable<ReturnType<typeof useBootstrap>["data"]> }) {
  useEffect(() => rememberSignedIn(true), []);
  return (
    <SessionContext.Provider value={boot}>
      <Shell />
    </SessionContext.Provider>
  );
}

export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <FullScreen>
      <EmptyState
        icon={<RefreshCw className="size-6" />}
        title={notFound ? "Halaman tidak ditemukan" : "Halaman ini bermasalah"}
        action={
          <div className="flex gap-2">
            <ButtonLink to="/" variant="secondary">
              Ke beranda
            </ButtonLink>
            {!notFound && <Button onClick={() => window.location.reload()}>Muat ulang</Button>}
          </div>
        }
      >
        {notFound ? "Link ini mungkin salah ketik atau sudah dipindah." : "Muat ulang halaman. Kalau masih gagal, kabari admin DCM."}
      </EmptyState>
    </FullScreen>
  );
}
