import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema } from "@vallyron/db";
import type { z } from "zod";
import { createTeamInput, updateTeamInput } from "./team-rules.js";

@Injectable()
export class TeamsService {
  async list(userId: string) {
    const rows = await db.select({
      id: schema.teams.id,
      name: schema.teams.name,
      description: schema.teams.description,
      createdBy: schema.teams.createdBy,
      createdAt: schema.teams.createdAt,
    }).from(schema.teams).where(isNull(schema.teams.deletedAt)).orderBy(schema.teams.name);
    const members = rows.length ? await db.select({
      teamId: schema.teamMembers.teamId,
      userId: schema.users.id,
      name: schema.users.name,
      status: schema.users.status,
    }).from(schema.teamMembers)
      .innerJoin(schema.users, eq(schema.teamMembers.userId, schema.users.id))
      .where(and(inArray(schema.teamMembers.teamId, rows.map((team) => team.id)), isNull(schema.users.deletedAt)))
      .orderBy(schema.users.name) : [];
    const byTeam = new Map<string, typeof members>();
    for (const member of members) byTeam.set(member.teamId, [...(byTeam.get(member.teamId) ?? []), member]);
    return { data: rows.map((team) => {
      const members = byTeam.get(team.id) ?? [];
      return { ...team, members, isMember: members.some((member) => member.userId === userId) };
    }) };
  }

  async create(input: z.infer<typeof createTeamInput>, actorId: string) {
    const memberIds = [...new Set([...input.memberIds, actorId])];
    const [created] = await db.transaction(async (tx) => {
      const activeUsers = await tx.select({ id: schema.users.id }).from(schema.users)
        .where(and(inArray(schema.users.id, memberIds), eq(schema.users.status, "active"), isNull(schema.users.deletedAt)));
      if (activeUsers.length !== memberIds.length) throw new BadRequestException("All team members must have active accounts.");
      const [team] = await tx.insert(schema.teams).values({
        name: input.name,
        nameKey: input.name.toLowerCase(),
        description: input.description || null,
        createdBy: actorId,
      }).onConflictDoNothing({ target: schema.teams.nameKey }).returning();
      if (!team) throw new BadRequestException("A team with this name already exists.");
      await tx.insert(schema.teamMembers).values(memberIds.map((userId) => ({ teamId: team.id, userId, addedBy: actorId })));
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "create",
        recordId: team.id,
        summary: "Created team: " + team.name,
        after: { name: team.name, description: team.description, memberIds },
      });
      return [team];
    });
    return { data: created };
  }

  async update(id: string, input: z.infer<typeof updateTeamInput>, actorId: string) {
    const [before] = await db.select().from(schema.teams)
      .where(and(eq(schema.teams.id, id), isNull(schema.teams.deletedAt))).limit(1);
    if (!before) throw new NotFoundException("Team not found.");
    const nameKey = input.name?.toLowerCase();
    if (nameKey) {
      const [duplicate] = await db.select({ id: schema.teams.id }).from(schema.teams)
        .where(and(eq(schema.teams.nameKey, nameKey), ne(schema.teams.id, id), isNull(schema.teams.deletedAt))).limit(1);
      if (duplicate) throw new BadRequestException("A team with this name already exists.");
    }
    const [team] = await db.transaction(async (tx) => {
      const [updated] = await tx.update(schema.teams).set({
        ...(input.name ? { name: input.name, nameKey } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        updatedAt: new Date(),
      }).where(and(eq(schema.teams.id, id), isNull(schema.teams.deletedAt))).returning();
      if (!updated) throw new NotFoundException("Team not found.");
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "edit",
        recordId: id,
        summary: "Updated team: " + updated.name,
        before,
        after: updated,
      });
      return [updated];
    });
    return { data: team };
  }

  async addMember(teamId: string, userId: string, actorId: string) {
    const [result] = await db.transaction(async (tx) => {
      const [team] = await tx.select({ id: schema.teams.id, name: schema.teams.name }).from(schema.teams)
        .where(and(eq(schema.teams.id, teamId), isNull(schema.teams.deletedAt))).limit(1);
      if (!team) throw new NotFoundException("Team not found.");
      const [user] = await tx.select({ id: schema.users.id, name: schema.users.name }).from(schema.users)
        .where(and(eq(schema.users.id, userId), eq(schema.users.status, "active"), isNull(schema.users.deletedAt))).limit(1);
      if (!user) throw new BadRequestException("Choose an active teammate.");
      const [member] = await tx.insert(schema.teamMembers).values({ teamId, userId, addedBy: actorId })
        .onConflictDoNothing({ target: [schema.teamMembers.teamId, schema.teamMembers.userId] }).returning();
      if (member) await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "edit",
        recordId: teamId,
        summary: "Added " + user.name + " to " + team.name,
        after: { teamId, userId },
      });
      return [{ teamId, userId, added: Boolean(member) }];
    });
    return { data: result };
  }

  async removeMember(teamId: string, userId: string, actorId: string) {
    await db.transaction(async (tx) => {
      const [team] = await tx.select({ id: schema.teams.id, name: schema.teams.name }).from(schema.teams)
        .where(and(eq(schema.teams.id, teamId), isNull(schema.teams.deletedAt))).limit(1);
      if (!team) throw new NotFoundException("Team not found.");
      const [user] = await tx.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
      const [removed] = await tx.delete(schema.teamMembers).where(and(
        eq(schema.teamMembers.teamId, teamId), eq(schema.teamMembers.userId, userId),
      )).returning();
      if (!removed) throw new NotFoundException("Team member not found.");
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "edit",
        recordId: teamId,
        summary: "Removed " + (user?.name ?? "a member") + " from " + team.name,
        before: { teamId, userId },
      });
    });
    return { data: { success: true } };
  }
}
