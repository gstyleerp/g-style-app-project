import { Check, X } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useDropdownPosition } from "../../hooks/useDropdownPosition";
import { cx } from "../../utils/cx";
import { Chevron } from "./Chevron";
import { TextInput } from "./TextInput";

interface CommonProps {
  id: string;
  placeholder: string;
  options: readonly string[];
  required: boolean;
  clearable: boolean;
  /** Только при очистке пользователем, не при программном сбросе формы. */
  onClear?: () => void;
  disabled?: boolean;
  invalid?: boolean;
  align?: "left" | "right";
  compact?: boolean;
  inputRef: (element: HTMLInputElement | null) => void;
  onBlur: () => void;
}

type SelectFieldProps = CommonProps &
  (
    | {
        multiple?: false;
        allowReselect?: boolean;
        value: string;
        onChange: (value: string) => void;
        onQueryChange?: (query: string | null) => void;
        allowCustomValue: boolean;
      }
    | {
        multiple: true;
        value: string[];
        onChange: (value: string[]) => void;
      }
  );

export function SelectField(props: SelectFieldProps) {
  const { id, options, placeholder, disabled, required, invalid, compact } = props;
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // Поисковый запрос не заменяет значение формы до подтверждения.
  const [query, setQuery] = useState<string | null>(null);
  const [cursor, setCursor] = useState(-1);
  const search = query?.trim().toLowerCase();
  const matches = search
    ? options.filter((option) => option.toLowerCase().includes(search))
    : options;
  const active = matches.length === 1 ? 0 : cursor;
  const selected = props.multiple ? props.value.join(", ") : props.value;

  useDropdownPosition(open, active, query, input, list);

  function close() {
    if (!props.multiple && query !== null) props.onQueryChange?.(null);
    setOpen(false);
    setCursor(-1);
    setQuery(null);
  }

  function clearValue() {
    if (!props.clearable || disabled || !props.value.length) return;
    if (props.multiple) props.onChange([]);
    else props.onChange("");
    props.onClear?.();
  }

  function choose(option: string) {
    if (props.multiple) {
      const values = new Set(props.value);
      if (values.has(option)) values.delete(option);
      else values.add(option);
      if (values.size === 0) clearValue();
      else props.onChange(options.filter((item) => values.has(item)));
    } else {
      if (!option) clearValue();
      else if (props.allowReselect || option !== props.value) props.onChange(option);
      close();
    }
  }

  function finishEditing() {
    if (!props.multiple && query !== null) {
      const exact = options.find((option) => option.toLowerCase() === search);
      if (exact || !search || props.allowCustomValue) {
        choose(exact ?? query.trim());
        return;
      }
    }
    close();
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    const { key } = event;
    if (key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (key === "Enter") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (matches[active] !== undefined) choose(matches[active]);
      else if (!props.multiple) finishEditing();
    } else if (
      key === "ArrowDown" ||
      key === "ArrowUp" ||
      (open && (key === "Home" || key === "End"))
    ) {
      event.preventDefault();
      setOpen(true);
      const last = matches.length - 1;
      if (key === "Home") setCursor(0);
      if (key === "End") setCursor(last);
      if (key === "ArrowDown") setCursor(cursor >= last ? 0 : cursor + 1);
      if (key === "ArrowUp") setCursor(cursor <= 0 ? last : cursor - 1);
    }
  }

  const canClear = props.clearable && !disabled && props.value.length > 0;
  return (
    <div className="relative">
      <TextInput
        id={id}
        ref={(element) => {
          input.current = element;
          props.inputRef(element);
        }}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={
          open && matches[active] !== undefined ? listId + active : undefined
        }
        aria-invalid={invalid}
        aria-required={required}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder={props.multiple && open ? "Поиск..." : placeholder}
        value={query ?? (props.multiple && open ? "" : selected)}
        className={cx(
          compact && "pl-1! text-center",
          canClear ? (compact ? "pr-13!" : "pr-15!") : compact ? "pr-6!" : "pr-8!",
          props.multiple && !open && "text-accent! truncate",
          !props.multiple &&
            props.allowCustomValue &&
            "pl-1.5! text-[13px]! max-[400px]:text-xs! narrow:tracking-tight",
        )}
        onClick={(event) => {
          if (!open) event.currentTarget.select();
          setOpen(true);
        }}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setQuery(event.target.value);
          if (!props.multiple) props.onQueryChange?.(event.target.value);
          setCursor(-1);
          setOpen(true);
        }}
        onKeyDown={handleKey}
        onBlur={() => {
          finishEditing();
          props.onBlur();
        }}
      />
      {canClear && (
        <button
          type="button"
          aria-label={"Очистить: " + placeholder}
          onMouseDown={(event) => {
            if (document.activeElement === input.current) event.preventDefault();
          }}
          onClick={() => {
            clearValue();
            close();
          }}
          className={cx(
            "absolute inset-y-px flex cursor-pointer items-center justify-center rounded-md text-danger hover:bg-danger/10 active:bg-danger/20 focus-visible:outline-2 focus-visible:outline-danger",
            compact ? "right-6 w-7" : "right-7 w-8",
          )}
        >
          <X aria-hidden="true" size={17} strokeWidth={2.25} />
        </button>
      )}
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label={"Показать варианты: " + placeholder}
        aria-expanded={open}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          input.current?.focus();
          if (open) finishEditing();
          else setOpen(true);
        }}
        className={cx(
          "group absolute inset-y-0 right-0 cursor-pointer disabled:cursor-not-allowed",
          compact ? "w-6" : "w-7",
        )}
      >
        <Chevron className={compact ? "right-2!" : undefined} />
      </button>
      {open && (
        <div
          ref={list}
          id={listId}
          role="listbox"
          aria-label={placeholder}
          aria-multiselectable={props.multiple}
          onMouseDown={(event) => event.preventDefault()}
          className={cx(
            "absolute z-30 w-max max-w-[calc(100vw-64px)] min-w-full overflow-y-auto overscroll-contain rounded-[10px] border border-line bg-panel p-1 text-sm shadow-[0_8px_22px_#0009]",
            props.align === "right" ? "right-0" : "left-0",
          )}
        >
          {matches.map((option, index) => {
            const checked = props.multiple
              ? props.value.includes(option)
              : option === props.value;
            return (
              <div
                key={option}
                id={listId + index}
                role="option"
                aria-selected={checked}
                onClick={() => choose(option)}
                className={cx(
                  "flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 wrap-anywhere hover:bg-field aria-selected:text-accent",
                  index === active &&
                    "bg-field outline-1 -outline-offset-1 outline-field-line",
                )}
              >
                {option}
                {checked && <Check aria-hidden="true" size={17} className="shrink-0" />}
              </div>
            );
          })}
          {!matches.length && (
            <div role="status" className="p-2 text-muted">
              Ничего не найдено
            </div>
          )}
        </div>
      )}
    </div>
  );
}
