import { describe, expect, it } from "vite-plus/test";

import type { RoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";
import type { RoutePlan } from "~/features/route-planner/worker/contract";

import { routeOverlayCollection } from "./trail-map-routes";

const point = (id: string, coordinates: [number, number] = [19, 49]): RoutePoint => ({
  id,
  key: id,
  name: id,
  detail: null,
  kind: "custom",
  coordinates,
});

const savedRoute = (id: string, points: RoutePoint[], visible = true): RoutePlan => ({
  id,
  name: id,
  folderId: null,
  points,
  geometry: null,
  done: false,
  visible,
  createdAt: "2026-01-01T08:00:00.000Z",
  updatedAt: "2026-01-01T08:00:00.000Z",
});

const source = (tab: "chat" | "planner" | "routes") => ({
  tab: () => tab,
  draftPoints: () => [point("draft-a", [5, 5]), point("draft-b", [6, 6])],
  draftGeometry: () => null,
  chatRoutes: () => [savedRoute("chat", [point("a", [1, 1]), point("b", [2, 2])])],
  libraryRoutes: () => [
    savedRoute("visible", [point("c", [3, 3]), point("d", [4, 4])]),
    savedRoute("hidden", [point("e", [7, 7]), point("f", [8, 8])], false),
  ],
});

describe("routeOverlayCollection", () => {
  it("draws the planner draft with numbered stops", () => {
    const collection = routeOverlayCollection(source("planner"));

    expect(collection.features[0]?.geometry).toStrictEqual({
      type: "LineString",
      coordinates: [
        [5, 5],
        [6, 6],
      ],
    });
    expect(collection.features.slice(1).map((feature) => feature.properties)).toStrictEqual([
      { kind: "point", order: 1, name: "draft-a" },
      { kind: "point", order: 2, name: "draft-b" },
    ]);
  });

  it("draws the routed draft line instead of the straight point order", () => {
    const base = source("planner");
    const collection = routeOverlayCollection({
      ...base,
      draftGeometry: () => ({
        coordinates: [
          [5, 5, 100],
          [5.5, 5.2, 120],
          [6, 6, 110],
        ],
        distanceMeters: 1000,
        ascentMeters: 20,
        descentMeters: 10,
        surfaces: [],
      }),
    });

    expect(collection.features[0]?.geometry).toStrictEqual({
      type: "LineString",
      coordinates: [
        [5, 5],
        [5.5, 5.2],
        [6, 6],
      ],
    });
  });

  it("draws the chat selection with numbered stops", () => {
    const collection = routeOverlayCollection(source("chat"));

    expect(collection.features).toStrictEqual([
      {
        type: "Feature",
        properties: { kind: "line" },
        geometry: {
          type: "LineString",
          coordinates: [
            [1, 1],
            [2, 2],
          ],
        },
      },
      {
        type: "Feature",
        properties: { kind: "point", order: 1, name: "a" },
        geometry: { type: "Point", coordinates: [1, 1] },
      },
      {
        type: "Feature",
        properties: { kind: "point", order: 2, name: "b" },
        geometry: { type: "Point", coordinates: [2, 2] },
      },
    ]);
  });

  it("draws only visible library routes on the routes tab, with numbered stops", () => {
    const collection = routeOverlayCollection(source("routes"));

    expect(collection.features).toStrictEqual([
      {
        type: "Feature",
        properties: { kind: "line" },
        geometry: {
          type: "LineString",
          coordinates: [
            [3, 3],
            [4, 4],
          ],
        },
      },
      {
        type: "Feature",
        properties: { kind: "point", order: 1, name: "c" },
        geometry: { type: "Point", coordinates: [3, 3] },
      },
      {
        type: "Feature",
        properties: { kind: "point", order: 2, name: "d" },
        geometry: { type: "Point", coordinates: [4, 4] },
      },
    ]);
  });
});
