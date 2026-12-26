import type { InputHTMLAttributes } from "react";

// Промежуточные значения ("", "1,", ".") допустимы до проверки и округления.
const decimal = /^\d*[.,]?\d*$/;

export function acceptsDecimalEdit(value: string, start: number, end: number, text: string) {
  return decimal.test(value.slice(0, start) + text + value.slice(end));
}

export function decimalInput(previous: () => string): InputHTMLAttributes<HTMLInputElement> {
  function accepts(input: HTMLInputElement, text: string) {
    const { value, selectionStart, selectionEnd } = input;
    return acceptsDecimalEdit(
      value,
      selectionStart ?? value.length,
      selectionEnd ?? value.length,
      text,
    );
  }

  return {
    inputMode: "decimal",
    onBeforeInput(event) {
      if (event.data && !accepts(event.currentTarget, event.data)) event.preventDefault();
    },
    onPaste(event) {
      if (!accepts(event.currentTarget, event.clipboardData.getData("text"))) {
        event.preventDefault();
      }
    },
    // Автозаполнение и некоторые мобильные клавиатуры пропускают beforeinput.
    onInputCapture(event) {
      const input = event.currentTarget;
      if (!decimal.test(input.value)) input.value = previous();
    },
  };
}
