import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useLocation,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import cairoArabic from "../assets/fonts/cairo-arabic.woff2?url";
import bracketLeft from "../assets/logo/bracket-left.webp?url";
import bracketRight from "../assets/logo/bracket-right.webp?url";
import dotTop from "../assets/logo/dot-top.webp?url";
import dotBottom from "../assets/logo/dot-bottom.webp?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { readTheme } from "../lib/club/prefs";
import { langOf } from "../lib/club/paths";
import {
  ldJson,
  organizationLd,
  pages,
  seo,
  siteName,
  verificationMeta,
  type Contact,
} from "../lib/club/seo";
import { safeUrl } from "../lib/club/model";
import { loadClubData } from "../lib/club/ssr-data";
import { ClubSite, Missing } from "@/components/club/ClubSite";
import { BootScreen } from "@/components/club/BootScreen";

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async ({ context }): Promise<{ contact: Contact }> => {
    const settings = (await loadClubData(context.queryClient))?.settings;
    const profiles = [settings?.linkedin, settings?.instagram, settings?.facebook, settings?.github]
      .map(safeUrl)
      .filter((url): url is string => Boolean(url));

    return { contact: { email: settings?.email?.trim() || undefined, profiles } };
  },
  head: ({ matches, loaderData }) => {
    const lang = langOf(matches.at(-1)?.pathname ?? "/");
    const missing = matches.some((routeMatch) => routeMatch.status === "notFound");
    const rootData = loaderData as unknown as { contact: Contact } | undefined;
    const page = missing ? "missing" : "home";

    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "author", content: siteName[lang] },
        ...verificationMeta(),
        ...seo({
          lang,
          title: pages[page][lang].title,
          description: pages[page][lang].description,
          path: "/",
          noindex: missing,
        }),
        ldJson(organizationLd(lang, rootData?.contact ?? { profiles: [] })),
      ],
      links: [
        {
          rel: "stylesheet",
          href: appCss,
        },
        {
          rel: "preload",
          as: "font",
          type: "font/woff2",
          href: cairoArabic,
          crossOrigin: "anonymous",
        },
        ...[bracketLeft, bracketRight, dotTop, dotBottom].map((href) => ({
          rel: "preload",
          as: "image",
          href,
        })),
        { rel: "icon", href: "/favicon.png", type: "image/png" },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: Missing,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const lang = langOf(useLocation().pathname);
  const [theme] = useState(readTheme);

  return (
    <html
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={theme === "dark" ? "dark" : undefined}
      style={{ colorScheme: theme }}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){document.documentElement.classList.add('js');window.__ssrTheme=/(^|; )ucas-theme=dark/.test(document.cookie)?'dark':'light';try{var theme=localStorage.getItem('ucas-theme');if(!theme)return;var dark=theme==='dark';document.documentElement.classList.toggle('dark',dark);document.documentElement.style.colorScheme=dark?'dark':'light';document.cookie='ucas-theme='+(dark?'dark':'light')+'; path=/; max-age=31536000; samesite=lax';}catch(e){}})();`,
          }}
        />
        <HeadContent />
      </head>
      <body>
        <BootScreen />
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ClubSite>
        <Outlet />
      </ClubSite>
    </QueryClientProvider>
  );
}
