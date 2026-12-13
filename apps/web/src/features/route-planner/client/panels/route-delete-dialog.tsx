import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

import { ConfirmDeleteDialog } from "./confirm-delete-dialog";

/** Confirms permanent deletion of a saved route. */
export const RouteDeleteDialog = (props: {
  route: RoutePlan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  return (
    <ConfirmDeleteDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t("library.confirmDeleteRoute")}
      description={t("library.deleteRouteDescription", { name: props.route.name })}
      onConfirm={() => void workspace.deleteRoute(props.route.id)}
    />
  );
};
