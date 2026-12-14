import { Card, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { render } from "@solidjs/web";
import type {
  Map as MapLibreMap,
  MapMouseEvent,
  Popup as MapLibrePopup,
  PopupOptions,
} from "maplibre-gl";

import { AddToRouteButton } from "~/features/route-planner/client/route-planner-add-button";
import type {
  NewRoutePoint,
  RoutePointTarget,
} from "~/features/route-planner/client/workspace/route-planner-model";
import { formatRouteCoordinate } from "~/features/route-planner/client/workspace/route-planner-model";
import type { useI18n } from "~/integrations/i18n";

type MaplibreModule = { Popup: new (options?: PopupOptions) => MapLibrePopup };
type Translate = ReturnType<typeof useI18n>["t"];

/** Popup contents for an arbitrary map point, rendered outside the app tree. */
const MapPointPopup = (props: {
  point: NewRoutePoint;
  coordinateLabel: string;
  route: RoutePointTarget;
  addLabel: string;
  addStartLabel: string;
  addedLabel: string;
}) => (
  <Card size="sm" class="w-56 gap-1 rounded-none bg-transparent py-0 ring-0">
    <CardHeader class="gap-1 px-0">
      <CardTitle class="pe-4 text-sm">{props.point.name}</CardTitle>
      <CardDescription class="text-xs">{props.coordinateLabel}</CardDescription>
    </CardHeader>
    <AddToRouteButton
      point={props.point}
      route={props.route}
      label={props.addLabel}
      startLabel={props.addStartLabel}
      addedLabel={props.addedLabel}
    />
  </Card>
);

/**
 * Opens an "add this point" card when the user clicks empty map space. Clicks
 * that land on a marker, trail, or route layer are left to those layers' own
 * popups.
 */
export const bindRoutePointPicker = (
  map: MapLibreMap,
  maplibre: MaplibreModule,
  t: Translate,
  options: {
    route: RoutePointTarget;
    interactiveLayers: readonly string[];
  },
) => {
  const { route, interactiveLayers } = options;
  let popup: MapLibrePopup | undefined;
  let disposePopup: (() => void) | undefined;

  /** Detaches the current popup, including the Solid tree rendered into it. */
  const closePopup = () => {
    const current = popup;
    const dispose = disposePopup;
    popup = undefined;
    disposePopup = undefined;
    current?.remove();
    dispose?.();
  };

  const popupRoute: RoutePointTarget = {
    ...route,
    addPoint: (point, placement) => {
      route.addPoint(point, placement);
      closePopup();
    },
  };

  const openPopup = (event: MapMouseEvent) => {
    const coordinates: [number, number] = [event.lngLat.lng, event.lngLat.lat];
    const point: NewRoutePoint = {
      key: `custom:${coordinates[0].toFixed(5)},${coordinates[1].toFixed(5)}`,
      name: t("route.custom.name"),
      detail: formatRouteCoordinate(coordinates),
      kind: "custom",
      coordinates,
    };
    const content = document.createElement("div");
    const dispose = render(
      () => (
        <MapPointPopup
          point={point}
          coordinateLabel={point.detail ?? ""}
          route={popupRoute}
          addLabel={t("route.add")}
          addStartLabel={t("route.addStart")}
          addedLabel={t("route.added")}
        />
      ),
      content,
    );

    closePopup();

    const nextPopup = new maplibre.Popup({
      closeButton: true,
      offset: 10,
      maxWidth: "260px",
    })
      .setLngLat(event.lngLat)
      .setDOMContent(content)
      .addTo(map);

    // The close button removes MapLibre's DOM; dispose the Solid tree too.
    nextPopup.on("close", closePopup);
    popup = nextPopup;
    disposePopup = dispose;
  };

  const handleClick = (event: MapMouseEvent) => {
    const features = map.queryRenderedFeatures(event.point, {
      layers: [...interactiveLayers],
    });

    if (features.length > 0) {
      return;
    }

    openPopup(event);
  };

  map.on("click", handleClick);

  return () => {
    map.off("click", handleClick);
    closePopup();
  };
};
