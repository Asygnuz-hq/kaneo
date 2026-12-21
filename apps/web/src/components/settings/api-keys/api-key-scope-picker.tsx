import { statement } from "@kaneo/permissions";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";

// ASYGNUZ: resources an API key can be narrowed to. Only the ones worth
// handing to an external integration; workspace management stays out.
const SCOPABLE_RESOURCES = [
  "project",
  "task",
  "label",
] as const satisfies ReadonlyArray<keyof typeof statement>;

export type ApiKeyScope = {
  enabled: boolean;
  actions: Record<string, string[]>;
};

export const EMPTY_API_KEY_SCOPE: ApiKeyScope = { enabled: false, actions: {} };

/** The permissions to send, or undefined when the key is not narrowed. */
export function scopeToPermissions(scope: ApiKeyScope) {
  if (!scope.enabled) return undefined;
  const entries = Object.entries(scope.actions).filter(
    ([, actions]) => actions.length > 0,
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

type ApiKeyScopePickerProps = {
  scope: ApiKeyScope;
  onChange: (scope: ApiKeyScope) => void;
  disabled?: boolean;
};

export function ApiKeyScopePicker({
  scope,
  onChange,
  disabled,
}: ApiKeyScopePickerProps) {
  const { t } = useTranslation();

  const toggleAction = (resource: string, action: string) => {
    const current = scope.actions[resource] ?? [];
    onChange({
      ...scope,
      actions: {
        ...scope.actions,
        [resource]: current.includes(action)
          ? current.filter((value) => value !== action)
          : [...current, action],
      },
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-md border border-border p-3">
        <div>
          <p className="text-sm font-medium">
            {t("settings:apiKey.createDialog.scopedLabel")}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("settings:apiKey.createDialog.scopedDescription")}
          </p>
        </div>
        <Switch
          checked={scope.enabled}
          onCheckedChange={(enabled) => onChange({ ...scope, enabled })}
          disabled={disabled}
          aria-label={t("settings:apiKey.createDialog.scopedLabel")}
        />
      </div>
      {scope.enabled && (
        <div className="flex flex-col gap-3 rounded-md border border-border p-3">
          {SCOPABLE_RESOURCES.map((resource) => (
            <div key={resource} className="flex flex-col gap-1.5">
              <p className="text-sm font-medium capitalize">{resource}</p>
              <div className="flex flex-wrap gap-3">
                {statement[resource].map((action) => {
                  const inputId = `api-key-scope-${resource}-${action}`;
                  return (
                    <label
                      key={action}
                      htmlFor={inputId}
                      className="flex items-center gap-1.5 text-sm text-muted-foreground"
                    >
                      <Checkbox
                        id={inputId}
                        checked={
                          scope.actions[resource]?.includes(action) ?? false
                        }
                        onCheckedChange={() => toggleAction(resource, action)}
                        disabled={disabled}
                      />
                      {action}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
