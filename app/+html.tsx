import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="tr">
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <meta name="theme-color" content="#1F3354" />
        <meta name="color-scheme" content="light dark" />
        <meta name="robots" content="noindex, nofollow, noarchive" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="NETWORK" />
        <meta
          name="description"
          content="Davetle girilen kapalı NETWORK topluluğu."
        />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/network-192.png" sizes="192x192" />
        <link rel="apple-touch-icon" href="/network-192.png" />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html:
              "html,body{height:100%;overflow-y:auto!important;overscroll-behavior-y:none}#root{min-height:100%}",
          }}
        />
        <title>NETWORK · Kapalı Topluluk</title>
      </head>
      <body>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('beforeinstallprompt', function (event) { event.preventDefault(); window.networkInstallPrompt = event; }); window.addEventListener('appinstalled', function () { window.networkInstallPrompt = null; }); if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('/service-worker.js').catch(function () {}); }); }",
          }}
        />
      </body>
    </html>
  );
}
