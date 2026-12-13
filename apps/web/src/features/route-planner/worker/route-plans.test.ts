import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import type { TestDatabase } from "~/test/d1";
import { createTestDatabase } from "~/test/d1";
import { createTestEnv } from "~/test/env";
import app from "~/worker";

import { parseRoutePlansResponse } from "./contract";

describe("GET /api/route-plans", () => {
  let database: TestDatabase;
  let dispose: () => Promise<void> = async () => {};

  beforeEach(async () => {
    ({ database, dispose } = await createTestDatabase());
  });

  afterEach(async () => {
    await dispose();
  });

  const requestRoutePlans = () =>
    app.request(
      "/api/route-plans",
      {},
      createTestEnv({
        prod_d1_trails: database,
      }),
    );

  it("returns both tables, newest plan first", async () => {
    await database.batch([
      database
        .prepare("INSERT INTO route_folders (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)")
        .bind("folder-tatry", "Tatry", "2026-01-02T08:00:00.000Z", "2026-01-02T08:00:00.000Z"),
      database
        .prepare("INSERT INTO route_folders (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)")
        .bind("folder-alps", "alps", "2026-01-01T08:00:00.000Z", "2026-01-01T08:00:00.000Z"),
      database
        .prepare(
          "INSERT INTO route_plans (id, name, folder_id, points, done, visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          "plan-older",
          "Older loop",
          "folder-alps",
          "[[19.9,49.2],[20,49.3]]",
          0,
          1,
          "2026-01-03T08:00:00.000Z",
          "2026-01-03T08:00:00.000Z",
        ),
      database
        .prepare(
          "INSERT INTO route_plans (id, name, folder_id, points, done, visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          "plan-newer",
          "Newer traverse",
          null,
          "[[19.85,49.25],[19.92,49.28]]",
          1,
          0,
          "2026-02-01T08:00:00.000Z",
          "2026-02-01T08:00:00.000Z",
        ),
    ]);

    const response = await requestRoutePlans();

    expect(response.status).toBe(200);
    expect(parseRoutePlansResponse(await response.json())).toStrictEqual({
      folders: [
        {
          id: "folder-alps",
          name: "alps",
          createdAt: "2026-01-01T08:00:00.000Z",
          updatedAt: "2026-01-01T08:00:00.000Z",
        },
        {
          id: "folder-tatry",
          name: "Tatry",
          createdAt: "2026-01-02T08:00:00.000Z",
          updatedAt: "2026-01-02T08:00:00.000Z",
        },
      ],
      plans: [
        {
          id: "plan-newer",
          name: "Newer traverse",
          folderId: null,
          points: "[[19.85,49.25],[19.92,49.28]]",
          done: true,
          visible: false,
          createdAt: "2026-02-01T08:00:00.000Z",
          updatedAt: "2026-02-01T08:00:00.000Z",
        },
        {
          id: "plan-older",
          name: "Older loop",
          folderId: "folder-alps",
          points: "[[19.9,49.2],[20,49.3]]",
          done: false,
          visible: true,
          createdAt: "2026-01-03T08:00:00.000Z",
          updatedAt: "2026-01-03T08:00:00.000Z",
        },
      ],
    });
  });

  it("returns empty lists before anything is saved", async () => {
    const response = await requestRoutePlans();

    expect(response.status).toBe(200);
    expect(parseRoutePlansResponse(await response.json())).toStrictEqual({
      folders: [],
      plans: [],
    });
  });
});
