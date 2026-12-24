/** Time for the keyboard to slide away and the page to settle into the space. */
const CLOSE_MS = 500;

/**
 * Phones and tablets. A field that takes the cursor there also opens the
 * on-screen keyboard, over half the page, so sign-in waits for a tap.
 */
export function hasTouchKeyboard() {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}

/**
 * Puts the on-screen keyboard away at once; resolves when the screen is clear.
 * Does nothing on a computer.
 */
export async function closeTouchKeyboard() {
  if (!hasTouchKeyboard()) return;
  const field = document.activeElement;
  if (field instanceof HTMLInputElement) field.blur();
  await new Promise((resolve) => setTimeout(resolve, CLOSE_MS));
}
