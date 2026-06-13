import { Router } from "express";
import { db, resaleUnitsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

// GET /resale
router.get("/resale", requireAuth, async (req, res): Promise<void> => {
  const { projectId, unitType } = req.query as Record<string, string>;

  let units = await db.select().from(resaleUnitsTable).where(eq(resaleUnitsTable.isActive, true));

  if (projectId) units = units.filter((u) => u.projectId === projectId);
  if (unitType) units = units.filter((u) => u.unitType === unitType);

  res.json(units);
});

// POST /resale
router.post("/resale", requireAuth, async (req, res): Promise<void> => {
  const body = req.body as Record<string, unknown>;
  const currentUser = req.currentUser!;

  if (!body.projectName) {
    res.status(400).json({ error: "projectName is required" });
    return;
  }

  const [unit] = await db
    .insert(resaleUnitsTable)
    .values({
      projectId: body.projectId as string ?? null,
      projectName: body.projectName as string,
      area: body.area as string ?? null,
      price: body.price as string ?? null,
      floor: body.floor as number ?? null,
      unitType: body.unitType as string ?? null,
      description: body.description as string ?? null,
      ownerName: body.ownerName as string ?? null,
      ownerPhone: body.ownerPhone as string ?? null,
      ownerEmail: body.ownerEmail as string ?? null,
      createdBy: currentUser.id,
    })
    .returning();

  res.status(201).json(unit);
});

// GET /resale/:unitId
router.get("/resale/:unitId", requireAuth, async (req, res): Promise<void> => {
  const { unitId } = req.params as { unitId: string };

  const [unit] = await db
    .select()
    .from(resaleUnitsTable)
    .where(eq(resaleUnitsTable.id, unitId))
    .limit(1);

  if (!unit) {
    res.status(404).json({ error: "Resale unit not found" });
    return;
  }

  res.json(unit);
});

// PATCH /resale/:unitId
router.patch("/resale/:unitId", requireAuth, async (req, res): Promise<void> => {
  const { unitId } = req.params as { unitId: string };
  const body = req.body as Record<string, unknown>;

  const updateData: Record<string, unknown> = {};
  const fields = ["projectId", "projectName", "area", "price", "floor", "unitType", "description", "ownerName", "ownerPhone", "ownerEmail", "isActive"];
  for (const f of fields) {
    if (f in body) updateData[camelToSnake(f)] = body[f];
  }

  const [updated] = await db
    .update(resaleUnitsTable)
    .set(updateData)
    .where(eq(resaleUnitsTable.id, unitId))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Unit not found" });
    return;
  }

  res.json(updated);
});

// DELETE /resale/:unitId
router.delete("/resale/:unitId", requireAuth, async (req, res): Promise<void> => {
  const { unitId } = req.params as { unitId: string };
  await db.delete(resaleUnitsTable).where(eq(resaleUnitsTable.id, unitId));
  res.sendStatus(204);
});

function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

export default router;
