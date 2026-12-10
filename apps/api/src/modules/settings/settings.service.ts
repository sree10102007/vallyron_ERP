import { Injectable, NotFoundException } from "@nestjs/common";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@vallyron/db";
import type { CreateTaxRateInput, UpdateCompanyInput } from "@vallyron/shared";
@Injectable()
export class SettingsService {
  async company() {
    const [row] = await db.select().from(schema.companySettings).limit(1);
    return { data: row ?? null };
  }
  async updateCompany(input: UpdateCompanyInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx.select().from(schema.companySettings).limit(1);
      let row;
      if (before)
        [row] = await tx
          .update(schema.companySettings)
          .set({ ...input, updatedAt: new Date() })
          .where(eq(schema.companySettings.id, before.id))
          .returning();
      else
        [row] = await tx
          .insert(schema.companySettings)
          .values({ ...input, createdBy: actorId })
          .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "settings",
        action: before ? "edit" : "create",
        recordId: row.id,
        summary: "Updated company profile and accounting settings",
        before: before ?? null,
        after: row,
      });
      return { data: row };
    });
  }
  async taxRates() {
    return {
      data: await db
        .select()
        .from(schema.taxRates)
        .where(isNull(schema.taxRates.deletedAt))
        .orderBy(schema.taxRates.rateBps),
    };
  }
  async createTaxRate(input: CreateTaxRateInput, actorId: string) {
    const [row] = await db
      .insert(schema.taxRates)
      .values({
        name: input.name,
        rateBps: input.rateBps,
        activeFrom: input.activeFrom.toISOString().slice(0, 10),
        activeTo: input.activeTo?.toISOString().slice(0, 10),
        createdBy: actorId,
      })
      .returning();
    await db.insert(schema.auditLogs).values({
      actorId,
      module: "settings",
      action: "create",
      recordId: row.id,
      summary: `Created tax rate ${row.name}`,
      after: row,
    });
    return { data: row };
  }
  async removeTaxRate(id: string, actorId: string) {
    const [before] = await db
      .select()
      .from(schema.taxRates)
      .where(and(eq(schema.taxRates.id, id), isNull(schema.taxRates.deletedAt)))
      .limit(1);
    if (!before) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Tax rate not found" } });
    await db
      .update(schema.taxRates)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.taxRates.id, id));
    await db.insert(schema.auditLogs).values({
      actorId,
      module: "settings",
      action: "delete",
      recordId: id,
      summary: `Archived tax rate ${before.name}`,
      before,
    });
    return { data: { id, deleted: true } };
  }
}
