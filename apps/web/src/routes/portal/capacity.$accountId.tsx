import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { capacityLiveRefresh } from "@/hooks/queries/capacity/use-capacity-queries";
import { ClientViewDocument } from "@/components/capacity/client-view";
import { usePortalLocale } from "@/hooks/use-portal-locale";
import PageTitle from "@/components/page-title";
import { Button } from "@/components/ui/button";
import {
  clientPortalAuth,
  getClientPortalCapacity,
} from "@/lib/client-portal-api";

// ASYGNUZ: vista de capacidad para el cliente, calculada en vivo. Es el mismo
// componente que la vista previa interna, así que ambas son idénticas.

export const Route = createFileRoute("/portal/capacity/$accountId")({
  component: ClientPortalCapacity,
});

function ClientPortalCapacity() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { accountId } = Route.useParams();
  const localeReady = usePortalLocale();

  const { data: account, isLoading: isAccountLoading } = useQuery({
    queryKey: ["client-portal", "me"],
    queryFn: clientPortalAuth.me,
    retry: false,
  });
  const {
    data: view,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["client-portal", "capacity", accountId],
    queryFn: () => getClientPortalCapacity(accountId),
    enabled: !!account,
    retry: false,
    ...capacityLiveRefresh,
  });

  if (isAccountLoading || !localeReady) {
    return (
      <div className="flex h-svh w-full items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }
  if (!account) {
    navigate({ to: "/portal/login", replace: true });
    return null;
  }

  return (
    <div className="h-svh w-full overflow-y-auto bg-background px-4 py-6 sm:py-10">
      <PageTitle title={view?.name ?? t("capacity:client.portalTitle")} />
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" size="sm" render={<Link to="/portal" />}>
            <ArrowLeft /> {t("capacity:client.back")}
          </Button>
          {view ? (
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer /> {t("capacity:client.print")}
            </Button>
          ) : null}
        </div>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        ) : isError || !view ? (
          <p className="text-sm text-muted-foreground">
            {t("capacity:client.notFound")}
          </p>
        ) : (
          <div className="rounded-xl border">
            <ClientViewDocument view={view} />
          </div>
        )}
      </div>
    </div>
  );
}
