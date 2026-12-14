import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { Branch } from "@/models";

beforeAll(() => setupTestDb("branchseed"));
afterAll(teardownTestDb);

describe("standard B.Tech branches", () => {
  it("are added once; an existing code is kept and a deleted branch is not re-created", async () => {
    await Branch.create({ name: "My CSE", code: "CSE", program: "B.Tech", durationYears: 4, semestersPerYear: 2, status: "active" });
    const { listBranches, DEFAULT_BTECH_BRANCHES } = await import("@/services/academic.service");
    const list = await listBranches({ status: "active" });
    const codes = list.map((b) => b.code);
    for (const b of DEFAULT_BTECH_BRANCHES) expect(codes).toContain(b.code);
    expect(list.find((b) => b.code === "CSE")!.name).toBe("My CSE"); // the admin's own branch is untouched
    expect(list.filter((b) => b.code === "CSE")).toHaveLength(1);
    expect(list.find((b) => b.code === "ECE")).toMatchObject({ program: "B.Tech", durationYears: 4 });
    await Branch.deleteOne({ code: "ME" });
    expect((await listBranches({ status: "active" })).map((b) => b.code)).not.toContain("ME");
  });
});
