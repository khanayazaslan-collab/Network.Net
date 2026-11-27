import * as Linking from "expo-linking";
import { useEffect } from "react";
import { parseNetworkToken } from "./network-helpers";

export function useIncomingNetworkToken(onToken: (token: string) => void) {
  useEffect(() => {
    let mounted = true;
    Linking.getInitialURL()
      .then((url) => {
        const token = parseNetworkToken(url);
        if (mounted && token) onToken(token);
      })
      .catch(() => undefined);
    const subscription = Linking.addEventListener("url", ({ url }) => {
      const token = parseNetworkToken(url);
      if (token) onToken(token);
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [onToken]);
}
