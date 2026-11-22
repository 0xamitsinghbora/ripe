import Surface from "./Surface";
import type { ViewProps } from "react-native";

type Props = {
  children: React.ReactNode;
} & ViewProps;

/**
 * Legacy: kept so existing screens keep working. Renders a `Surface`
 * (no border, no shadow). Use `Surface` directly in new code.
 */
export default function Card({ children, ...props }: Props) {
  return <Surface {...props}>{children}</Surface>;
}
