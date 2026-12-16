import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";

import { screenTestId } from "@/lib/ui/screenTestId";

/**
 * A navigator `screenLayout` that tags every screen with a stable testID
 * (see lib/ui/screenTestId), so e2e flows can wait for a screen by id
 * instead of by its title text. `collapsable={false}` keeps Android from
 * flattening the wrapper away, which would drop the id.
 */
export function screenTestIdLayout(scope: string) {
  return function ScreenTestIdLayout({ route, children }: { route: { name: string }; children: ReactElement }) {
    const testID = screenTestId(scope, route.name);
    if (!testID) return children;
    return (
      <View testID={testID} collapsable={false} style={styles.fill}>
        {children}
      </View>
    );
  };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
