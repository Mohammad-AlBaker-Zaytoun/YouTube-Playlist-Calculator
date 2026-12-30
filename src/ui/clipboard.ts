import { make } from './dom.ts';

/** Copies text, also in browsers and pages where the modern way is blocked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const holder = make('textarea', { className: 'sr' });
    holder.value = text;
    const focused = document.activeElement;
    document.body.append(holder);
    holder.select();
    try {
      // Old, but still the only fallback there is.
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      holder.remove();
      if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
    }
  }
}
