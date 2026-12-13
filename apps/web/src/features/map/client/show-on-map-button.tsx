import type { ButtonProps } from "@app/ui/button";
import { Button } from "@app/ui/button";

import { useI18n } from "~/integrations/i18n";

import { useMapView } from "./map-view-context";
import type { MapFocusPoint } from "./trail-map-focus";

/**
 * Frames a route on the map. The chat, the planner, and the library all render
 * it, so it takes the live map from the context and calls its fit directly in
 * the click handler. A route without points, or a page whose map has not loaded
 * yet, leaves nothing to frame, so the button stays disabled.
 */
export const ShowOnMapButton = (props: {
  name: string;
  points: readonly MapFocusPoint[];
  variant?: ButtonProps["variant"];
  class?: string;
}) => {
  const { t } = useI18n();
  const { map, showRoute } = useMapView();

  return (
    <Button
      type="button"
      size="xs"
      variant={props.variant ?? "ghost"}
      class={props.class}
      aria-label={t("map.showRoute", { name: props.name })}
      disabled={props.points.length === 0 || !map()}
      onClick={() => showRoute(props.points)}
    >
      {t("map.showRouteLabel")}
    </Button>
  );
};
