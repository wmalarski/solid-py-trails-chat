import { Button } from "@app/ui/button";

/**
 * The shared action inside every map popup. It stays disabled once the point
 * is in the route, so repeated clicks cannot create an ambiguous duplicate.
 */
export const AddToRouteButton = (props: {
  added: boolean;
  label: string;
  addedLabel: string;
  onAdd: () => void;
}) => (
  <Button
    type="button"
    variant={props.added ? "outline" : "secondary"}
    size="sm"
    class="mt-1 w-full"
    disabled={props.added}
    onClick={() => props.onAdd()}
  >
    {props.added ? props.addedLabel : props.label}
  </Button>
);
