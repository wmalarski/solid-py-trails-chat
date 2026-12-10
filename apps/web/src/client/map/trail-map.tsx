import { cn } from "@app/ui/cn";
import { Errored, Loading } from "solid-js";
import { useI18n } from "../integrations/i18n";
import TrailMapCanvas from "./trail-map-canvas";
import { TrailMapFooter, TrailMapHeader, TrailMapStatus } from "./trail-map-ui";

/**
 * The map pane shell. The canvas is small enough to ship eagerly; it owns the
 * MapLibre import and the trail request, both of which stay behind the
 * boundaries below.
 */
export const TrailMap = (props: { class?: string }) => {
  const { t } = useI18n();

  return (
    <div class={cn("flex h-full w-full flex-col gap-2", props.class)}>
      <div
        class="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-muted"
        role="region"
        aria-label={t("map.title")}
      >
        <Errored fallback={<TrailMapStatus status="error" />}>
          <Loading fallback={<TrailMapStatus status="loading" />}>
            <TrailMapCanvas />
          </Loading>
        </Errored>

        <TrailMapHeader />
      </div>

      <TrailMapFooter />
    </div>
  );
};
