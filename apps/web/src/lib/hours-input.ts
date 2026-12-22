import type { ChangeEvent } from "react";

/**
 * Hours never use a thousands separator, so a lone comma is a decimal
 * ("7,5" = 7.5) whatever the locale. Base UI would read it as a group
 * separator in English and turn "7,5" into 75, so rewrite it to the locale's
 * own decimal separator before Base UI parses the text.
 */
export function normalizeHoursText(text: string, locale?: string) {
  if (!/^\d*,\d*$/.test(text)) return text;
  const decimal =
    new Intl.NumberFormat(locale)
      .formatToParts(0.1)
      .find((p) => p.type === "decimal")?.value ?? ".";
  return text.replace(",", decimal);
}

/** Pass to a Base UI number input that holds hours. */
export function hoursInputProps(locale?: string) {
  return {
    onChangeCapture(e: ChangeEvent<HTMLInputElement>) {
      const el = e.target;
      const next = normalizeHoursText(el.value, locale);
      if (next === el.value) return;
      const { selectionStart, selectionEnd } = el;
      el.value = next;
      el.setSelectionRange(selectionStart, selectionEnd);
    },
  };
}
