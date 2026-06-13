import { Router } from "express";
import { db, leadsTable, leadActivitiesTable, usersTable, projectsTable } from "@workspace/db";
import { eq, ilike, and, isNull } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

const STATUSES = ["new", "called", "qualified", "proposal", "negotiation", "won", "lost"] as const;

// GET /leads
router.get("/leads", requireAuth, async (req, res): Promise<void> => {
  const { status, projectId, search } = req.query as Record<string, string>;

  let allLeads = await db
    .select({
      lead: leadsTable,
      projectName: projectsTable.name,
      primarySalesName: usersTable.name,
    })
    .from(leadsTable)
    .leftJoin(projectsTable, eq(leadsTable.projectId, projectsTable.id))
    .leftJoin(usersTable, eq(leadsTable.primarySalesId, usersTable.id));

  if (status) allLeads = allLeads.filter((r) => r.lead.status === status);
  if (projectId) allLeads = allLeads.filter((r) => r.lead.projectId === projectId);
  if (search) {
    const q = search.toLowerCase();
    allLeads = allLeads.filter(
      (r) =>
        r.lead.name.toLowerCase().includes(q) ||
        (r.lead.phone ?? "").includes(q)
    );
  }

  res.json(
    allLeads.map((r) => ({
      ...r.lead,
      projectName: r.projectName ?? null,
      primarySalesName: r.primarySalesName ?? null,
    }))
  );
});

// GET /leads/kanban
router.get("/leads/kanban", requireAuth, async (req, res): Promise<void> => {
  const allLeads = await db
    .select({
      lead: leadsTable,
      projectName: projectsTable.name,
      primarySalesName: usersTable.name,
    })
    .from(leadsTable)
    .leftJoin(projectsTable, eq(leadsTable.projectId, projectsTable.id))
    .leftJoin(usersTable, eq(leadsTable.primarySalesId, usersTable.id));

  const enriched = allLeads.map((r) => ({
    ...r.lead,
    projectName: r.projectName ?? null,
    primarySalesName: r.primarySalesName ?? null,
  }));

  const columns = STATUSES.map((status) => ({
    status,
    leads: enriched.filter((l) => l.status === status),
  }));

  res.json({ columns });
});

// POST /leads
router.post("/leads", requireAuth, async (req, res): Promise<void> => {
  const { name, phone, email, source, status, projectId, notes, deadline } = req.body as Record<string, string | null>;
  const currentUser = req.currentUser!;

  if (!name) {
    res.status(400).json({ error: "name is required" });
    return;
  }

  const [lead] = await db
    .insert(leadsTable)
    .values({
      name,
      phone: phone ?? null,
      email: email ?? null,
      source: (source as "manual") ?? "manual",
      status: (status as "new") ?? "new",
      projectId: projectId ?? null,
      notes: notes ?? null,
      deadline: deadline ? new Date(deadline) : null,
      createdBy: currentUser.id,
    })
    .returning();

  res.status(201).json({ ...lead, projectName: null, primarySalesName: null });
});

// GET /leads/:leadId
router.get("/leads/:leadId", requireAuth, async (req, res): Promise<void> => {
  const { leadId } = req.params as { leadId: string };

  const [row] = await db
    .select({
      lead: leadsTable,
      projectName: projectsTable.name,
      primarySalesName: usersTable.name,
    })
    .from(leadsTable)
    .leftJoin(projectsTable, eq(leadsTable.projectId, projectsTable.id))
    .leftJoin(usersTable, eq(leadsTable.primarySalesId, usersTable.id))
    .where(eq(leadsTable.id, leadId))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  res.json({ ...row.lead, projectName: row.projectName ?? null, primarySalesName: row.primarySalesName ?? null });
});

// PATCH /leads/:leadId
router.patch("/leads/:leadId", requireAuth, async (req, res): Promise<void> => {
  const { leadId } = req.params as { leadId: string };
  const body = req.body as Record<string, unknown>;

  const updateData: Record<string, unknown> = {};
  const fields = ["name", "phone", "email", "source", "status", "projectId", "notes", "nextAction", "nextActionAt", "deadline"];
  for (const f of fields) {
    if (f in body) updateData[camelToSnake(f)] = body[f] === null ? null : body[f];
  }
  if ("name" in body) updateData.name = body.name;

  const [updated] = await db
    .update(leadsTable)
    .set(updateData)
    .where(eq(leadsTable.id, leadId))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  res.json({ ...updated, projectName: null, primarySalesName: null });
});

// DELETE /leads/:leadId
router.delete("/leads/:leadId", requireAuth, async (req, res): Promise<void> => {
  const { leadId } = req.params as { leadId: string };
  await db.delete(leadsTable).where(eq(leadsTable.id, leadId));
  res.sendStatus(204);
});

// POST /leads/:leadId/assign
router.post("/leads/:leadId/assign", requireAuth, async (req, res): Promise<void> => {
  const { leadId } = req.params as { leadId: string };
  const { salesId } = req.body as { salesId?: string };

  if (!salesId) {
    res.status(400).json({ error: "salesId required" });
    return;
  }

  const [updated] = await db
    .update(leadsTable)
    .set({ primarySalesId: salesId })
    .where(eq(leadsTable.id, leadId))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  const [salesUser] = await db.select().from(usersTable).where(eq(usersTable.id, salesId)).limit(1);

  res.json({ ...updated, projectName: null, primarySalesName: salesUser?.name ?? null });
});

// PATCH /leads/:leadId/status
router.patch("/leads/:leadId/status", requireAuth, async (req, res): Promise<void> => {
  const { leadId } = req.params as { leadId: string };
  const { status } = req.body as { status?: string };

  if (!status) {
    res.status(400).json({ error: "status required" });
    return;
  }

  const [updated] = await db
    .update(leadsTable)
    .set({ status: status as "new", lastActionAt: new Date() })
    .where(eq(leadsTable.id, leadId))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  res.json({ ...updated, projectName: null, primarySalesName: null });
});

// GET /leads/:leadId/activities
router.get("/leads/:leadId/activities", requireAuth, async (req, res): Promise<void> => {
  const { leadId } = req.params as { leadId: string };

  const activities = await db
    .select({
      activity: leadActivitiesTable,
      userName: usersTable.name,
    })
    .from(leadActivitiesTable)
    .leftJoin(usersTable, eq(leadActivitiesTable.userId, usersTable.id))
    .where(eq(leadActivitiesTable.leadId, leadId));

  res.json(
    activities.map((r) => ({
      ...r.activity,
      userName: r.userName ?? null,
    }))
  );
});

// POST /leads/:leadId/activities
router.post("/leads/:leadId/activities", requireAuth, async (req, res): Promise<void> => {
  const { leadId } = req.params as { leadId: string };
  const { type, notes, outcome, nextAction, nextActionAt, duration } = req.body as Record<string, unknown>;
  const currentUser = req.currentUser!;

  if (!type) {
    res.status(400).json({ error: "type required" });
    return;
  }

  const [activity] = await db
    .insert(leadActivitiesTable)
    .values({
      leadId,
      userId: currentUser.id,
      type: type as "call",
      notes: notes as string ?? null,
      outcome: outcome as string ?? null,
      nextAction: nextAction as string ?? null,
      nextActionAt: nextActionAt ? new Date(nextActionAt as string) : null,
      duration: duration ? String(duration) : null,
    })
    .returning();

  await db
    .update(leadsTable)
    .set({ lastActionAt: new Date() })
    .where(eq(leadsTable.id, leadId));

  res.status(201).json({ ...activity, userName: currentUser.name });
});

function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

export default router;
