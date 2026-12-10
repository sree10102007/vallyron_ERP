import { Injectable, NotFoundException } from "@nestjs/common";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { and, desc, eq, ilike, isNull, sql } from "drizzle-orm";
import { db, schema } from "@vallyron/db";
import type { CreateClientInput } from "@vallyron/shared";
import type { CreateClientContactInput, CreateClientNoteInput } from "@vallyron/shared";

@Injectable()
export class ClientsService {
  async list(page: number, pageSize: number, search?: string) {
    const condition = and(
      isNull(schema.clients.deletedAt),
      search ? ilike(schema.clients.name, `%${search}%`) : undefined,
    );
    const [items, total] = await Promise.all([
      db
        .select({
          id: schema.clients.id,
          name: schema.clients.name,
          status: schema.clients.status,
          industry: schema.clients.industry,
          ownerId: schema.clients.ownerId,
          ownerName: sql<string | null>`max(${schema.users.name})`,
          email: schema.clients.email,
          gstin: schema.clients.gstin,
          createdAt: schema.clients.createdAt,
          totalBilledPaise: sql<number>`coalesce(sum(${schema.invoices.totalPaise}),0)`,
        })
        .from(schema.clients)
        .leftJoin(
          schema.invoices,
          and(
            eq(schema.invoices.clientId, schema.clients.id),
            isNull(schema.invoices.deletedAt),
            sql`${schema.invoices.status} not in ('draft','void')`,
          ),
        )
        .leftJoin(schema.users, eq(schema.users.id, schema.clients.ownerId))
        .where(condition)
        .groupBy(schema.clients.id)
        .orderBy(desc(schema.clients.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ total: sql<number>`count(*)` })
        .from(schema.clients)
        .where(condition),
    ]);
    return { data: items, meta: { page, pageSize, total: Number(total[0]?.total ?? 0) } };
  }
  async get(id: string) {
    const [client] = await db
      .select()
      .from(schema.clients)
      .where(and(eq(schema.clients.id, id), isNull(schema.clients.deletedAt)))
      .limit(1);
    if (!client) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Client not found" } });
    const [contacts, invoices, payments, notes, files, activity] = await Promise.all([
      db
        .select()
        .from(schema.clientContacts)
        .where(and(eq(schema.clientContacts.clientId, id), isNull(schema.clientContacts.deletedAt))),
      db
        .select()
        .from(schema.invoices)
        .where(and(eq(schema.invoices.clientId, id), isNull(schema.invoices.deletedAt)))
        .orderBy(desc(schema.invoices.issueDate)),
      db
        .select()
        .from(schema.payments)
        .where(and(eq(schema.payments.clientId, id), isNull(schema.payments.deletedAt)))
        .orderBy(desc(schema.payments.receivedAt)),
      db
        .select()
        .from(schema.clientNotes)
        .where(and(eq(schema.clientNotes.clientId, id), isNull(schema.clientNotes.deletedAt)))
        .orderBy(desc(schema.clientNotes.createdAt)),
      db
        .select({
          id: schema.clientDocuments.id,
          assetId: schema.clientDocuments.assetId,
          name: schema.clientDocuments.name,
          filename: schema.fileAssets.filename,
          mimeType: schema.fileAssets.mimeType,
          createdAt: schema.clientDocuments.createdAt,
        })
        .from(schema.clientDocuments)
        .innerJoin(schema.fileAssets, eq(schema.fileAssets.id, schema.clientDocuments.assetId))
        .where(and(eq(schema.clientDocuments.clientId, id), isNull(schema.clientDocuments.deletedAt))),
      db
        .select({
          id: schema.auditLogs.id,
          action: schema.auditLogs.action,
          summary: schema.auditLogs.summary,
          createdAt: schema.auditLogs.createdAt,
          actorName: schema.users.name,
        })
        .from(schema.auditLogs)
        .leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId))
        .where(and(eq(schema.auditLogs.module, "clients"), eq(schema.auditLogs.recordId, id)))
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(50),
    ]);
    return { data: { ...client, contacts, invoices, payments, notes, files, activity } };
  }
  async addContact(id: string, input: CreateClientContactInput, actorId: string) {
    const [client] = await db
      .select({ name: schema.clients.name })
      .from(schema.clients)
      .where(and(eq(schema.clients.id, id), isNull(schema.clients.deletedAt)))
      .limit(1);
    if (!client) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Client not found" } });
    return db.transaction(async (tx) => {
      const [contact] = await tx
        .insert(schema.clientContacts)
        .values({ clientId: id, ...input, createdBy: actorId })
        .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "clients",
        action: "create",
        recordId: id,
        summary: `Added ${contact.name} as a contact for ${client.name}`,
        after: contact,
      });
      return { data: contact };
    });
  }
  async removeContact(id: string, contactId: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.clientContacts)
        .where(
          and(
            eq(schema.clientContacts.id, contactId),
            eq(schema.clientContacts.clientId, id),
            isNull(schema.clientContacts.deletedAt),
          ),
        )
        .limit(1);
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Contact not found" } });
      await tx
        .update(schema.clientContacts)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.clientContacts.id, contactId));
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "clients",
        action: "delete",
        recordId: id,
        summary: `Archived client contact ${before.name}`,
        before,
      });
      return { data: { id: contactId, deleted: true } };
    });
  }
  async addNote(id: string, input: CreateClientNoteInput, actorId: string) {
    const [client] = await db
      .select({ name: schema.clients.name })
      .from(schema.clients)
      .where(and(eq(schema.clients.id, id), isNull(schema.clients.deletedAt)))
      .limit(1);
    if (!client) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Client not found" } });
    return db.transaction(async (tx) => {
      const [note] = await tx
        .insert(schema.clientNotes)
        .values({ clientId: id, authorId: actorId, body: input.body, createdBy: actorId })
        .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "clients",
        action: "create",
        recordId: id,
        summary: `Added a note to ${client.name}`,
        after: { noteId: note.id, body: note.body },
      });
      return { data: note };
    });
  }
  async uploadFile(
    id: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
    actorId: string,
  ) {
    const [client] = await db
      .select({ name: schema.clients.name })
      .from(schema.clients)
      .where(and(eq(schema.clients.id, id), isNull(schema.clients.deletedAt)))
      .limit(1);
    if (!client) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Client not found" } });
    const extension =
      file.mimetype === "application/pdf" ? ".pdf" : file.mimetype === "image/png" ? ".png" : ".jpg";
    const storageKey = `clients/${randomUUID()}${extension}`;
    const root = path.resolve(process.env.UPLOAD_DIR ?? "./storage");
    const target = path.resolve(root, storageKey);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.buffer, { flag: "wx" });
    try {
      return await db.transaction(async (tx) => {
        const [asset] = await tx
          .insert(schema.fileAssets)
          .values({
            storageKey,
            filename: path
              .basename(file.originalname)
              .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
              .slice(-200),
            mimeType: file.mimetype,
            sizeBytes: file.size,
            uploadedBy: actorId,
            createdBy: actorId,
          })
          .returning();
        const [document] = await tx
          .insert(schema.clientDocuments)
          .values({
            clientId: id,
            assetId: asset.id,
            name: path.basename(file.originalname),
            createdBy: actorId,
          })
          .returning();
        await tx.insert(schema.auditLogs).values({
          actorId,
          module: "clients",
          action: "create",
          recordId: id,
          summary: `Uploaded a file for ${client.name}`,
          after: { documentId: document.id, filename: asset.filename },
        });
        return { data: { ...document, assetId: asset.id, filename: asset.filename } };
      });
    } catch (error) {
      await unlink(target).catch(() => undefined);
      throw error;
    }
  }
  async create(input: CreateClientInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [client] = await tx
        .insert(schema.clients)
        .values({
          name: input.name,
          status: input.status,
          industry: input.industry || null,
          ownerId: input.ownerId ?? actorId,
          gstin: input.gstin || null,
          pan: input.pan || null,
          email: input.email || null,
          phone: input.phone || null,
          billingAddress: input.billingAddress || null,
          createdBy: actorId,
        })
        .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "clients",
        action: "create",
        recordId: client.id,
        summary: `Created client ${client.name}`,
        after: client,
      });
      return { data: client };
    });
  }
  async update(id: string, input: Partial<CreateClientInput>, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.clients)
        .where(and(eq(schema.clients.id, id), isNull(schema.clients.deletedAt)))
        .limit(1);
      if (!before) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Client not found" } });
      const [client] = await tx
        .update(schema.clients)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(schema.clients.id, id))
        .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "clients",
        action: "edit",
        recordId: id,
        summary: `Updated client ${client.name}`,
        before,
        after: client,
      });
      return { data: client };
    });
  }
  async remove(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.clients)
        .where(and(eq(schema.clients.id, id), isNull(schema.clients.deletedAt)))
        .limit(1);
      if (!before) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Client not found" } });
      await tx
        .update(schema.clients)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.clients.id, id));
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "clients",
        action: "delete",
        recordId: id,
        summary: `Archived client ${before.name}`,
        before,
      });
      return { data: { id, deleted: true } };
    });
  }
}
