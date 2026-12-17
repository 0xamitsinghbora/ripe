import { useLocalSearchParams } from "expo-router";
import PaywallScreen from "@/components/pricing/PaywallScreen";

export default function ProScreen() {
  const params = useLocalSearchParams<{
    reason?: string;
    feature?: string;
    checkout?: string;
  }>();

  return (
    <PaywallScreen
      reason={params.reason}
      feature={params.feature}
      checkoutStatus={params.checkout}
    />
  );
}
