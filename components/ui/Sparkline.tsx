import type { ColorName } from "@/lib/ui/getColor";
import useColors from "@/lib/ui/useColors";
import { Canvas, Circle, Path } from "@shopify/react-native-skia";
import { useMemo } from "react";
import type { ChartDatum } from "@/lib/ui/chartSummary";
import { monotonePath } from "./monotonePath";

const PAD = 4;

type Props = {
  data: ChartDatum[];
  width: number;
  height: number;
  tone?: ColorName;
};

/**
 * A trend at a glance: the line alone, no axes or grid, with a dot on the
 * latest value. For the detail, open the full chart.
 */
export default function Sparkline({ data, width, height, tone = "accent" }: Props) {
  const { color } = useColors();

  const model = useMemo(() => {
    const pts = data.flatMap((d, i) => (d.value == null ? [] : [{ i, v: d.value }]));
    if (pts.length === 0) return null;
    const lo = Math.min(...pts.map((p) => p.v));
    const hi = Math.max(...pts.map((p) => p.v));
    const n = Math.max(1, data.length - 1);
    const xy = pts.map(({ i, v }) => ({
      x: PAD + (i / n) * (width - PAD * 2),
      // A flat series sits in the middle rather than on the floor.
      y: hi === lo ? height / 2 : PAD + ((hi - v) / (hi - lo)) * (height - PAD * 2),
    }));
    return { path: monotonePath(xy), last: xy[xy.length - 1] };
  }, [data, width, height]);

  return (
    <Canvas style={{ width, height }} accessible={false}>
      {model ? (
        <>
          <Path
            path={model.path}
            style="stroke"
            strokeWidth={2}
            strokeJoin="round"
            strokeCap="round"
            color={color(tone)}
          />
          <Circle cx={model.last.x} cy={model.last.y} r={3.5} color={color(tone)} />
        </>
      ) : null}
    </Canvas>
  );
}
