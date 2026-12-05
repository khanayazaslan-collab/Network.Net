import { useMemo } from "react";
import { Text, View } from "react-native";
import { WebView } from "react-native-webview";

export function CaptchaChallenge({
  onToken,
}: {
  onToken: (token: string) => void;
}) {
  const siteKey = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
  const html = useMemo(() => {
    const safeKey = JSON.stringify(siteKey);
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>html,body{margin:0;background:transparent;font-family:system-ui;color:#8b93a7}</style><script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script></head><body><div id="challenge"></div><script>const notify=(token)=>window.ReactNativeWebView.postMessage(token||"");window.onload=()=>{if(!window.turnstile)return;window.turnstile.render("#challenge",{sitekey:${safeKey},callback:notify,"expired-callback":()=>notify(""),"error-callback":()=>notify("")})}</script></body></html>`;
  }, [siteKey]);

  if (!siteKey)
    return (
      <Text style={{ color: "#8b93a7", fontSize: 12, marginVertical: 8 }}>
        CAPTCHA anahtarı eklenince insan doğrulaması etkinleşir.
      </Text>
    );

  return (
    <View style={{ height: 74, width: "100%", overflow: "hidden", marginVertical: 8 }}>
      <WebView
        originWhitelist={["https://*"]}
        source={{ html, baseUrl: "https://challenges.cloudflare.com" }}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        onMessage={(event) => onToken(event.nativeEvent.data)}
        style={{ backgroundColor: "transparent" }}
      />
    </View>
  );
}
