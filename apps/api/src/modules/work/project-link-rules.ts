import { z } from "zod";

export const projectLinkInput = z.object({
  title: z.string().trim().min(2).max(120),
  url: z.string().trim().url().max(2048).refine((value) => {
    try {
      const url = new URL(value);
      return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Use a safe HTTP or HTTPS link without embedded credentials."),
  description: z.string().trim().max(500).optional().nullable(),
});