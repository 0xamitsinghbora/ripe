import type { ColorName } from "@/lib/ui/getColor";
import useColors from "@/lib/ui/useColors";
import type { LucideIcon } from "lucide-react-native";
import RTLMirror from "./RTLMirror";

const sizes = { sm: 16, md: 20, lg: 24 } as const;

type Props = {
  icon: LucideIcon;
  size?: keyof typeof sizes;
  tone?: ColorName;
  /** Overrides `tone`. */
  color?: string;
  /** Mirror in RTL — for directional glyphs (chevrons, arrows). */
  flipRTL?: boolean;
};


/** The one icon style: lucide, three sizes, stroke 1.75. */
export default function Icon({ icon: Glyph, size = "md", tone = "text", color: override, flipRTL }: Props) {
  const { color } = useColors();
  const glyph = <Glyph size={sizes[size]} strokeWidth={1.75} color={override ?? color(tone)} />;
  return flipRTL ? <RTLMirror>{glyph}</RTLMirror> : glyph;
}
