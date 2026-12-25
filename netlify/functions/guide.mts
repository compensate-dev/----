import { handleGuide } from "../../supabase/functions/guide/index.ts";

export const config = { path: "/api/guide" };

export default function guide(request: Request, context: { ip: string }) {
  return handleGuide(request, context.ip);
}
