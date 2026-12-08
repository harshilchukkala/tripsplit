/** Share plain text with the native share sheet, falling back to WhatsApp on desktop browsers. */
export function shareText(text: string) {
  if (typeof navigator !== "undefined" && navigator.share) {
    navigator.share({ text }).catch(() => {
      /* the user dismissed the share sheet */
    });
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }
}
