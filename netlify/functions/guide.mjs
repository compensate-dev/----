// Netlify Functions v2 入口：直接复用与本地 Node 服务相同的标准请求处理器。
import { handleGuideRequest } from "../../supabase/functions/guide/index.ts";

export default async function guide(request) {
  return handleGuideRequest(request);
}
