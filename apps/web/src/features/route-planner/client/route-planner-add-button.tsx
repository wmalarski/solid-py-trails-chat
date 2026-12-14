import { Button } from "@app/ui/button";
import { Show } from "solid-js";

import type {
  NewRoutePoint,
  RoutePointTarget,
} from "~/features/route-planner/client/workspace/route-planner-model";

/**
 * The shared actions inside every map popup. Both append and prepend stay
 * disabled once the point is in the route, so repeated clicks cannot create an
 * ambiguous duplicate.
 */
export const AddToRouteButton = (props: {
  point: NewRoutePoint;
  route: RoutePointTarget;
  label: string;
  startLabel: string;
  addedLabel: string;
}) => {
  const added = () => props.route.hasPoint(props.point.key);

  return (
    <Show when={props.route.canAdd()}>
      <Show
        when={!added()}
        fallback={
          <Button type="button" variant="outline" size="sm" class="mt-1 w-full" disabled>
            {props.addedLabel}
          </Button>
        }
      >
        <div class="mt-1 grid grid-cols-2 gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            class="min-w-0"
            onClick={() => props.route.addPoint(props.point)}
          >
            {props.label}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            class="min-w-0"
            onClick={() => props.route.addPoint(props.point, "start")}
          >
            {props.startLabel}
          </Button>
        </div>
      </Show>
    </Show>
  );
};
