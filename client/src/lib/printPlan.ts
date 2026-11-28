import { z } from "zod";

export const printPlanStorageKey = "printlib_print_plans_v1";

const printItemSchema = z.object({
  status: z.enum(["planning", "ready", "printed"]),
  quantity: z.number().int().min(1).max(999),
  note: z.string().max(500),
  fileName: z.string().max(512).nullable().default(null),
});

const projectSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  items: z.record(z.string().regex(/^\d+$/), printItemSchema),
});

const planSchema = z.object({
  version: z.literal(1),
  activeProjectId: z.string().min(1),
  projects: z.array(projectSchema).min(1).max(50),
});

export type PrintItem = z.infer<typeof printItemSchema>;
export type PrintProject = z.infer<typeof projectSchema>;
export type PrintPlan = z.infer<typeof planSchema>;

export function createPrintPlan(id: string): PrintPlan {
  const projectId = id;
  return {
    version: 1,
    activeProjectId: projectId,
    projects: [{ id: projectId, name: "My next prints", items: {} }],
  };
}

export function parsePrintPlan(text: string): PrintPlan {
  const plan = planSchema.parse(JSON.parse(text));
  if (!plan.projects.some(project => project.id === plan.activeProjectId)) {
    throw new Error("The selected print project does not exist.");
  }
  if (new Set(plan.projects.map(project => project.id)).size !== plan.projects.length) {
    throw new Error("Print project IDs must be unique.");
  }
  return plan;
}

export function addPrintItem(plan: PrintPlan, modelId: number): PrintPlan {
  const project = plan.projects.find(item => item.id === plan.activeProjectId);
  if (!project || project.items[String(modelId)]) return plan;
  return {
    ...plan,
    projects: plan.projects.map(item => item.id === project.id
      ? { ...item, items: { ...item.items, [modelId]: { status: "planning" as const, quantity: 1, note: "", fileName: null } } }
      : item),
  };
}

export function updatePrintItem(plan: PrintPlan, modelId: number, patch: Partial<PrintItem>): PrintPlan {
  const key = String(modelId);
  return {
    ...plan,
    projects: plan.projects.map(project => project.id === plan.activeProjectId && project.items[key]
      ? { ...project, items: { ...project.items, [key]: { ...project.items[key], ...patch } } }
      : project),
  };
}

export function removePrintItem(plan: PrintPlan, modelId: number): PrintPlan {
  const key = String(modelId);
  return {
    ...plan,
    projects: plan.projects.map(project => {
      if (project.id !== plan.activeProjectId || !project.items[key]) return project;
      const items = { ...project.items };
      delete items[key];
      return { ...project, items };
    }),
  };
}

export function createPrintProject(plan: PrintPlan, id: string, name: string): PrintPlan {
  const cleanName = name.trim();
  if (!cleanName || plan.projects.length >= 50) return plan;
  const project: PrintProject = { id, name: cleanName, items: {} };
  return { ...plan, activeProjectId: id, projects: [...plan.projects, project] };
}

export function selectPrintProject(plan: PrintPlan, id: string): PrintPlan {
  return plan.projects.some(project => project.id === id) ? { ...plan, activeProjectId: id } : plan;
}

export function removePrintProject(plan: PrintPlan, id: string, fallbackId: string): PrintPlan {
  if (plan.projects.length === 1 || !plan.projects.some(project => project.id === id)) return plan;
  const projects = plan.projects.filter(project => project.id !== id);
  return {
    ...plan,
    activeProjectId: plan.activeProjectId === id ? fallbackId : plan.activeProjectId,
    projects,
  };
}
