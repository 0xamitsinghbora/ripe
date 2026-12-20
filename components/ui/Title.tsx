import Text, { type TextProps } from "./Text";

export type TitleProps = TextProps & {
  /** `screen` = title1 (30/36); `question` = 28/34, for onboarding and full-screen questions. */
  size?: "screen" | "question";
};

/** Screen titles and full-screen questions, in the heaviest weight. */
export default function Title({ variant = "title1", size, weight = "800", ...rest }: TitleProps) {
  const resolved = size === "question" ? "question" : size === "screen" ? "title1" : variant;
  return <Text weight={weight} {...rest} variant={resolved} />;
}
