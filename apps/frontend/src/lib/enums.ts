import z from "zod";

export const KbCategoryZod = z.enum(['sop','kb'])
export type TKbCategoryZod = z.infer<typeof KbCategoryZod>