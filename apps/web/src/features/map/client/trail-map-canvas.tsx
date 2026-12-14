import { Show } from "solid-js";

import { useHonoClientContext } from "~/integrations/hono-client/hono-client-context";

import {
  createTrailMap,
  createTrailMapInteractions,
  createTrailMapLayers,
  createTrailMapUrl,
  createTrailRouteData,
  createTrailRouteHover,
  createTrailViewport,
} from "./maplibre/trail-map-primitives";
import { TrailMapLegend, TrailMapStatus, TrailMapTrailStatus } from "./trail-map-ui";
import { useMapView } from "./view/map-view-context";

/**
 * The map pane. It composes the reactive map primitives: one creates the
 * MapLibre instance and publishes it to the map view context, then independent
 * effects add layers, bind interactions, mirror the routes owned by the active
 * tab, and load viewport trails as the map becomes ready.
 */
export default function TrailMapCanvas() {
  const honoClient = useHonoClientContext();
  const { map, setMap } = useMapView();

  let container: HTMLDivElement | undefined;

  const { maplibre, status } = createTrailMap(() => container, setMap);

  createTrailMapLayers(map);
  createTrailMapInteractions({ map, maplibre });
  createTrailRouteData(map);
  createTrailRouteHover(map);
  createTrailMapUrl(map);

  const { trailStatus, routeCount } = createTrailViewport({ map, client: honoClient });

  return (
    <>
      {/* The attribute makes the loaded route count visible to e2e and diagnostics. */}
      <div
        ref={(element) => {
          container = element;
        }}
        class="h-full w-full"
        data-route-count={routeCount()}
      />

      <TrailMapStatus status={status()} />

      <TrailMapTrailStatus status={trailStatus()} routeCount={routeCount()} />

      <Show when={status() === "ready"}>
        <TrailMapLegend routeCount={routeCount()} />
      </Show>
    </>
  );
}
