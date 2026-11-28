import { describe, expect, it } from "vitest";
import {
  addPrintItem, createPrintPlan, createPrintProject, parsePrintPlan,
  removePrintItem, removePrintProject, selectPrintProject, updatePrintItem,
} from "./printPlan";

describe("print projects", () => {
  it("adds each model once and updates print details", () => {
    let plan = createPrintPlan("project-a");
    plan = addPrintItem(plan, 42);
    expect(addPrintItem(plan, 42)).toEqual(plan);
    plan = updatePrintItem(plan, 42, { quantity: 3, status: "ready", note: "Red resin" });
    expect(plan.projects[0].items["42"]).toEqual({ quantity: 3, status: "ready", note: "Red resin", fileName: null });
    plan = removePrintItem(plan, 42);
    expect(plan.projects[0].items).toEqual({});
  });

  it("keeps projects independent and changes the active project safely", () => {
    let plan = addPrintItem(createPrintPlan("project-a"), 42);
    plan = createPrintProject(plan, "project-b", "  Display board  ");
    expect(plan.activeProjectId).toBe("project-b");
    plan = addPrintItem(plan, 84);
    plan = selectPrintProject(plan, "project-a");
    expect(Object.keys(plan.projects[0].items)).toEqual(["42"]);
    expect(Object.keys(plan.projects[1].items)).toEqual(["84"]);
    plan = removePrintProject(plan, "project-a", "project-b");
    expect(plan.activeProjectId).toBe("project-b");
    expect(plan.projects).toHaveLength(1);
  });

  it("rejects broken plans and missing active projects", () => {
    expect(() => parsePrintPlan("not JSON")).toThrow();
    expect(() => parsePrintPlan(JSON.stringify({
      version: 1, activeProjectId: "missing", projects: [{ id: "p", name: "Print", items: {} }],
    }))).toThrow("selected print project");
  });
});
