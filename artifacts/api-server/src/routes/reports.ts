import { Router } from "express";
import { db, leadsTable, usersTable } from "@workspace/db";
import { eq, and, gte, lte, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

// GET /reports/sales
router.get("/reports/sales", requireAuth, async (req, res): Promise<void> => {
  const { from, to, userId } = req.query as Record<string, string>;

  let leads = await db
    .select({ id: leadsTable.id, status: leadsTable.status, salesId: leadsTable.primarySalesId })
    .from(leadsTable);

  if (from) leads = leads.filter((l) => new Date(l.id) >= new Date(from));
  if (userId) leads = leads.filter((l) => l.salesId === userId);

  const users = await db.select({ id: usersTable.id, name: usersTable.name, avatarUrl: usersTable.avatarUrl }).from(usersTable).where(eq(usersTable.status, "active"));

  const statsMap: Record<string, { won: number; lost: number; inProgress: number }> = {};
  for (const l of leads) {
    if (!l.salesId) continue;
    if (!statsMap[l.salesId]) statsMap[l.salesId] = { won: 0, lost: 0, inProgress: 0 };
    if (l.status === "won") statsMap[l.salesId].won++;
    else if (l.status === "lost") statsMap[l.salesId].lost++;
    else statsMap[l.salesId].inProgress++;
  }

  const byUser = users
    .filter((u) => statsMap[u.id])
    .map((u) => ({
      userId: u.id,
      userName: u.name,
      avatarUrl: u.avatarUrl,
      won: statsMap[u.id]?.won ?? 0,
      lost: statsMap[u.id]?.lost ?? 0,
      inProgress: statsMap[u.id]?.inProgress ?? 0,
      total: (statsMap[u.id]?.won ?? 0) + (statsMap[u.id]?.lost ?? 0) + (statsMap[u.id]?.inProgress ?? 0),
    }));

  res.json({
    totalWon: leads.filter((l) => l.status === "won").length,
    totalLost: leads.filter((l) => l.status === "lost").length,
    totalLeads: leads.length,
    byUser,
  });
});

// GET /reports/leads
router.get("/reports/leads", requireAuth, async (req, res): Promise<void> => {
  const leads = await db
    .select({ status: leadsTable.status, source: leadsTable.source })
    .from(leadsTable);

  const sourceCounts: Record<string, number> = {};
  const statusCounts: Record<string, number> = {};

  for (const l of leads) {
    const src = l.source ?? "manual";
    sourceCounts[src] = (sourceCounts[src] ?? 0) + 1;
    statusCounts[l.status] = (statusCounts[l.status] ?? 0) + 1;
  }

  res.json({
    total: leads.length,
    bySource: Object.entries(sourceCounts).map(([source, count]) => ({ source, count })),
    byStatus: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
  });
});

export default router;
