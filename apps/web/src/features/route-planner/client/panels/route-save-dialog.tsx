import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Button } from "@app/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@app/ui/dialog";
import { Input } from "@app/ui/input";
import { Label } from "@app/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@app/ui/select";
import { Errored, For, Loading, Show } from "solid-js";

import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RouteFolder } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

const NO_FOLDER = "none";
const FOLDER_LABEL = "route.folder";

export type SaveDialogMode = "save" | "saveAsNew";

const FolderSelect = (props: {
  folders: RouteFolder[];
  value: string | null;
  onChange: (folderId: string | null) => void;
}) => {
  const { t } = useI18n();

  return (
    <Select
      value={props.value ?? NO_FOLDER}
      onValueChange={(value) =>
        props.onChange(value === null || value === NO_FOLDER ? null : value)
      }
    >
      <SelectTrigger aria-label={t(FOLDER_LABEL)} class="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent class="w-(--anchor-width)">
        <SelectItem value={NO_FOLDER}>{t("route.noFolder")}</SelectItem>
        <For each={props.folders} keyed={(folder) => folder.id}>
          {(folder) => <SelectItem value={folder().id}>{folder().name}</SelectItem>}
        </For>
      </SelectContent>
    </Select>
  );
};

const DisabledFolderSelect = () => {
  const { t } = useI18n();

  return (
    <Select disabled value={NO_FOLDER}>
      <SelectTrigger aria-label={t(FOLDER_LABEL)} class="w-full">
        <SelectValue />
      </SelectTrigger>
    </Select>
  );
};

/**
 * Names a route and files it into a folder. The parent owns the mode and the
 * field values so opening the dialog can seed them from the current draft.
 */
export const RouteSaveDialog = (props: {
  mode: SaveDialogMode | null;
  name: string;
  folderId: string | null;
  onNameChange: (name: string) => void;
  onFolderChange: (folderId: string | null) => void;
  onOpenChange: (open: boolean) => void;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  const canSubmit = () => props.name.trim().length > 0 && !workspace.saving();

  const submit = async () => {
    const mode = props.mode;
    const name = props.name.trim();

    if (mode === null || name.length === 0) {
      return;
    }

    const details = { name, folderId: props.folderId };
    const saved =
      mode === "save" ? await workspace.saveDraft(details) : await workspace.saveAsNew(details);

    if (saved) {
      props.onOpenChange(false);
    }
  };

  return (
    <Dialog open={props.mode !== null} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <form
          class="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {props.mode === "saveAsNew"
                ? t("route.saveDialog.titleAsNew")
                : t("route.saveDialog.title")}
            </DialogTitle>
            <DialogDescription>
              {props.mode === "saveAsNew"
                ? t("route.saveDialog.descriptionAsNew")
                : t("route.saveDialog.description")}
            </DialogDescription>
          </DialogHeader>

          <div class="flex flex-col gap-2">
            <Label for="route-save-name">{t("route.name")}</Label>
            <Input
              id="route-save-name"
              value={props.name}
              placeholder={t("route.namePlaceholder")}
              onValueChange={(name) => props.onNameChange(name)}
            />
          </div>

          <div class="flex flex-col gap-2">
            <span class="text-sm font-medium">{t(FOLDER_LABEL)}</span>
            <Errored fallback={<DisabledFolderSelect />}>
              <Loading fallback={<DisabledFolderSelect />}>
                <FolderSelect
                  folders={workspace.folders()}
                  value={props.folderId}
                  onChange={(folderId) => props.onFolderChange(folderId)}
                />
              </Loading>
            </Errored>
          </div>

          <Show when={workspace.error()}>
            {(failure) => (
              <Alert variant="destructive">
                <AlertTitle>{t("library.error.title")}</AlertTitle>
                <AlertDescription>{failure().message}</AlertDescription>
              </Alert>
            )}
          </Show>

          <DialogFooter>
            <DialogClose
              render={(partProps) => <Button {...partProps} type="button" variant="outline" />}
            >
              {t("library.cancel")}
            </DialogClose>
            <Button type="submit" disabled={!canSubmit()}>
              {workspace.saving() ? t("route.saving") : t("route.saveDialog.confirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
