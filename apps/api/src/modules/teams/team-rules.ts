import { z } from "zod";

const teamName = z.string().trim().min(2).max(80).transform((value) => value.replace(/\s+/g, " "));

export const createTeamInput = z.object({
  name: teamName,
  description: z.string().trim().max(500).optional().nullable(),
  memberIds: z.array(z.string().uuid()).max(100).default([]).refine((ids) => new Set(ids).size === ids.length, "Choose each teammate once."),
});

export const updateTeamInput = z.object({
  name: teamName.optional(),
  description: z.string().trim().max(500).optional().nullable(),
}).refine((value) => Object.keys(value).length > 0, "Update at least one team detail.");

export const teamMemberInput = z.object({ userId: z.string().uuid() });
