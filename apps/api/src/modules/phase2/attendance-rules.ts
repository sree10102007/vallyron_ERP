import { z } from "zod";

export const checkoutInputSchema = z.object({
  summary: z.string().trim().min(1, "Enter a short work summary.").max(500),
  startedAt: z.string().datetime(),
});
