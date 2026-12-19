import getColor from "./getColor";

/** Panels that stay dark in both themes: the rest screen and the running-workout bar. */
export const inkPanel = {
  bg: getColor("text", 1, "light"),
  card: getColor("fill", 1, "dark"),
  control: getColor("disabledFill", 1, "dark"),
  text: getColor("white"),
  soft: getColor("white", 0.75),
};
