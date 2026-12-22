import { useTranslation } from "react-i18next";
import { hoursInputProps } from "@/lib/hours-input";
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from "@/components/ui/number-field";

type NumberInputProps = {
  id?: string;
  label: string;
  value: number | null;
  /** Controlled draft: called on every edit. */
  onChange?: (value: number | null) => void;
  /** Uncontrolled: called once when the user leaves the field or presses Enter. */
  onCommit?: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};

export function NumberInput({
  id,
  label,
  value,
  onChange,
  onCommit,
  min = 0,
  max,
  step = 0.25,
  placeholder,
  disabled,
  className,
}: NumberInputProps) {
  const { i18n } = useTranslation();
  return (
    <NumberField
      id={id}
      className={className}
      min={min}
      max={max}
      step={step}
      locale={i18n.resolvedLanguage}
      {...(onCommit
        ? { defaultValue: value ?? undefined, onValueCommitted: onCommit }
        : { value, onValueChange: onChange })}
      disabled={disabled}
    >
      <NumberFieldGroup>
        <NumberFieldInput
          aria-label={label}
          placeholder={placeholder}
          className="text-left"
          {...hoursInputProps(i18n.resolvedLanguage)}
        />
      </NumberFieldGroup>
    </NumberField>
  );
}
