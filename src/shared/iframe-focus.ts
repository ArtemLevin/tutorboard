/** A browser can move keyup into an iframe without emitting a host blur
 * (notably Firefox). Watch only while a temporary keyboard tool is held. */
export function watchIframeFocus(onFocus: () => void): () => void {
  let frame: number | null = null;
  const check = () => {
    frame = null;
    if (document.activeElement instanceof HTMLIFrameElement) {
      onFocus();
    } else {
      frame = window.requestAnimationFrame(check);
    }
  };
  frame = window.requestAnimationFrame(check);
  return () => {
    if (frame !== null) window.cancelAnimationFrame(frame);
  };
}
