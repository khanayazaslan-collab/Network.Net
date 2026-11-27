import { ActivityIndicator } from "react-native";
import { Redirect } from "expo-router";
import { useNetworkAuth } from "@/lib/network-auth";
import { DesignEditor } from "@/components/design/DesignEditor";
export default function DesignWebScreen() {
  const { user, authState } = useNetworkAuth();
  if (authState === "loading") return <ActivityIndicator />;
  if (!user) return <Redirect href="/auth/login" />;
  return <DesignEditor />;
}
