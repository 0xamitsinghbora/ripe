type Ring = { size: number; width: number; share: number; track: string; fill: string };

/**
 * A progress ring as SVG text, clockwise from the top. The share is drawn as
 * an arc: renderers disagree on where a circle's dashes start.
 */
export function ringSvg({ size, width, share, track, fill }: Ring): string {
  const c = size / 2;
  const r = (size - width) / 2;
  const circle = (stroke: string) => `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
  const at = (turn: number) =>
    `${(c + r * Math.sin(2 * Math.PI * turn)).toFixed(2)} ${(c - r * Math.cos(2 * Math.PI * turn)).toFixed(2)}`;
  const arc =
    share <= 0
      ? ""
      : share >= 1
        ? circle(fill)
        : `<path d="M ${at(0)} A ${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${at(share)}" fill="none" stroke="${fill}" stroke-width="${width}" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${circle(track)}${arc}</svg>`;
}
