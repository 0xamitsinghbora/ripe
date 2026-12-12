import useColors from "@/lib/ui/useColors";
import {
  Edge,
  Edges,
  SafeAreaView,
  SafeAreaViewProps,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

const paddingVertical = 12;
const paddingHorizontal = 16;

export default function SafeArea({ style, ...props }: SafeAreaViewProps) {
  const { color } = useColors();
  const edges = props.edges;

  return (
    <SafeAreaView
      style={[
        { flex: 1, backgroundColor: color("bg") },
        hasEdge(edges, "top") && { paddingTop: paddingVertical },
        hasEdge(edges, "bottom") && { paddingBottom: paddingVertical },
        // Both sides as one `paddingHorizontal`, so a screen's own
        // `paddingHorizontal` (e.g. 0, for lists that pad themselves) wins —
        // RN lets `paddingLeft` beat `paddingHorizontal` whatever the order.
        hasEdge(edges, "left") && hasEdge(edges, "right")
          ? { paddingHorizontal }
          : [
              hasEdge(edges, "left") && { paddingLeft: paddingHorizontal },
              hasEdge(edges, "right") && { paddingRight: paddingHorizontal },
            ],
        style,
      ]}
      {...props}
    />
  );
}

export function useSafeArea() {
  const insets = useSafeAreaInsets();

  return {
    top: insets.top + paddingVertical,
    bottom: insets.bottom + paddingVertical,
    left: insets.left + paddingHorizontal,
    right: insets.right + paddingHorizontal,
  };
}

function hasEdge(edges: Edges | undefined, edge: Edge) {
  if (edges === undefined) {
    return true;
  }

  if (Array.isArray(edges)) {
    return edges.includes(edge);
  }

  return false;
}
