import { Printer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useCapacityClientView } from "@/hooks/queries/capacity/use-capacity-queries";
import { ClientViewDocument } from "./client-view";

export function ClientViewTab({
  workspaceId,
  accountId,
  visibleToClient,
}: {
  workspaceId: string;
  accountId: string;
  visibleToClient: boolean;
}) {
  const { t } = useTranslation();
  const { data: view, isLoading } = useCapacityClientView(
    workspaceId,
    accountId,
    true,
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          {visibleToClient
            ? t("capacity:client.visible")
            : t("capacity:client.hidden")}
        </p>
        <Button
          size="sm"
          variant="outline"
          disabled={!view}
          onClick={() => window.print()}
        >
          <Printer /> {t("capacity:client.print")}
        </Button>
      </div>
      {isLoading ? (
        <p className="text-muted-foreground text-sm">{t("capacity:loading")}</p>
      ) : view ? (
        <div className="rounded-xl border">
          <ClientViewDocument view={view} />
        </div>
      ) : null}
    </div>
  );
}
