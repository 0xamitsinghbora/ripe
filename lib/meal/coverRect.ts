type Size = { width: number; height: number };

/**
 * Where a photo box ([ymin, xmin, ymax, xmax], each 0-1000) lands on a photo
 * shown with `contentFit="cover"`: the photo is scaled to fill the frame and
 * its overflow cropped evenly on both sides. Clipped to the frame; a box
 * cropped away entirely has no size.
 */
export default function coverRect(box: [number, number, number, number], photo: Size, frame: Size) {
  const scale = Math.max(frame.width / photo.width, frame.height / photo.height);
  const dx = (frame.width - photo.width * scale) / 2;
  const dy = (frame.height - photo.height * scale) / 2;
  const [y0, x0, y1, x1] = box;
  const left = Math.max(0, (x0 / 1000) * photo.width * scale + dx);
  const top = Math.max(0, (y0 / 1000) * photo.height * scale + dy);
  const right = Math.min(frame.width, (x1 / 1000) * photo.width * scale + dx);
  const bottom = Math.min(frame.height, (y1 / 1000) * photo.height * scale + dy);
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}
