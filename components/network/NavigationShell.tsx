import type { ReactNode } from "react";
import { useEffect } from "react";
import { View } from "react-native";
import { useNetworkAuth } from "@/lib/network-auth";
import { useWebShell, WebShell } from "@/components/network/WebShell";
import { MobileNavigationDrawer, useMobileNavigationDrawer } from "./AppNavigation";
import { NavigationDrawerContext } from "./NavigationContext";

export function NavigationShell({ children }: { children: ReactNode }) {
  const shell = useWebShell();
  const { authState } = useNetworkAuth();
  const drawer = useMobileNavigationDrawer();
  const authenticated = authState === "authenticated";
  useEffect(() => {
    if (shell || !authenticated) drawer.close();
  }, [authenticated, drawer.close, shell]);
  return (
    <NavigationDrawerContext.Provider value={!shell && authenticated ? drawer.open : null}>
      <View style={{ flex: 1 }} {...(!shell && authenticated ? drawer.panHandlers : {})}>
        {shell && authenticated ? <WebShell>{children}</WebShell> : children}
        {!shell && authenticated ? <MobileNavigationDrawer visible={drawer.visible} onClose={drawer.close} /> : null}
      </View>
    </NavigationDrawerContext.Provider>
  );
}
