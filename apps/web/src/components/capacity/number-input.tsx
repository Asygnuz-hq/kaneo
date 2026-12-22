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
  return (
    <NumberField
      id={id}
      className={className}
      min={min}
      max={max}
      step={step}
      {...(onCommit
        ? { defaultValue: value ?? undefined, onValueCommitted: onCommit }
        : { value, onValueChange: onChange })}
      disabled={disabled}
    >
      <NumberFieldGroup>
        <NumberFieldInput aria-label={label} placeholder={placeholder} />
      </NumberFieldGroup>
    </NumberField>
  );
}
