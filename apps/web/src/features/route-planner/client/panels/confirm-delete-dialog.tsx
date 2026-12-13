import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@app/ui/alert-dialog";

import { useI18n } from "~/integrations/i18n";

const CANCEL_LABEL = "library.cancel";
const DELETE_LABEL = "library.deleteLabel";

/** Shared confirmation dialog for permanent deletions. */
export const ConfirmDeleteDialog = (props: {
  open: boolean;
  title: string;
  description: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) => {
  const { t } = useI18n();

  return (
    <AlertDialog open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{props.title}</AlertDialogTitle>
          <AlertDialogDescription>{props.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t(CANCEL_LABEL)}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              props.onOpenChange(false);
              props.onConfirm();
            }}
          >
            {t(DELETE_LABEL)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
