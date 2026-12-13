import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RouteFolder } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

import { ConfirmDeleteDialog } from "./confirm-delete-dialog";

/** Confirms permanent deletion of a folder; its routes become ungrouped. */
export const FolderDeleteDialog = (props: {
  folder: RouteFolder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  return (
    <ConfirmDeleteDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t("library.confirmDeleteFolder")}
      description={
        props.folder ? t("library.deleteFolderDescription", { name: props.folder.name }) : ""
      }
      onConfirm={() => {
        const folder = props.folder;

        if (folder) {
          void workspace.deleteFolder(folder.id);
        }
      }}
    />
  );
};
