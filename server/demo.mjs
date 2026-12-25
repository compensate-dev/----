// 临时评审与日常开发分开：隧道只连接本次启动、带访问口令的回环端口。
import { spawn } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { isIP } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

// 书法照片在前端压缩为不超过 160 万字符的 JPEG，另留 JSON 和评鉴文字的空间。
export const DEMO_BODY_LIMIT = 2 * 1024 * 1024;

function isSiteFile(path) {
  // 先检查解码后的每一段，防止系统把分隔符、目录回退或 Windows 文件别名解释为其他路径。
  if (path === "/" || path === "/index.html" || path === "/data/liyu-data.json") return true;
  if (/[\\:\x00-\x1f]/.test(path) || path.slice(1).split("/").some(part => !part || part.startsWith(".") || /[. ]$/.test(part))) return false;
  return /^\/pages\/(finale|jianyu|learn|life|map|story|wanxiang|wenwu)\.html$/.test(path)
    || /^\/css\/.+\.css$/.test(path)
    || /^\/js\/.+\.js$/.test(path)
    || path === "/js/wenwu-build/atelier.css"
    || /^\/assets\/(audio|font|image|video)\/.+\.(mp3|flac|aac|mp4|woff2|ttf|otf|jpg|png|svg|webp)$/.test(path);
}

function openTunnel(address) {
  if (["config.yml", "config.yaml"].some(name => existsSync(join(homedir(), ".cloudflared", name)))) {
    throw new Error("检测到已有 Cloudflare 隧道配置，为避免混用，未启动临时隧道。");
  }
  // 客户端只需要系统路径和网络设置，不继承网站的模型密钥或其他隧道的令牌。
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(PATH|SystemRoot|LOCALAPPDATA|USERPROFILE|HOME|TEMP|TMP|HTTPS?_PROXY|NO_PROXY)$/i.test(key)));
  const portable = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Yijiang", "cloudflared.exe");
  const binary = portable && existsSync(portable) ? portable : "cloudflared";
  return spawn(binary, ["tunnel", "--no-autoupdate", "--url", address], {
    env, stdio: ["ignore", "inherit", "pipe"], windowsHide: true,
  });
}

export function createDemo() {
  // 每次重新启动都换口令，不把凭据放在网址、配置文件或子进程参数里。
  const password = randomBytes(9).toString("base64url");
  const expected = Buffer.from(`Basic ${Buffer.from(`guest:${password}`).toString("base64")}`);

  function allow(req, res, url) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    const reject = (status, error) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error }));
      return false;
    };
    const auth = Buffer.from(req.headers.authorization || "");
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
      res.setHeader("WWW-Authenticate", 'Basic realm="Yijiang Demo"');
      return reject(401, "请输入本次演示的用户名和口令。");
    }
    delete req.headers.authorization;
    if (url.pathname !== "/api/guide") {
      let path;
      try { path = decodeURIComponent(url.pathname); } catch { return reject(404, "未找到资源。"); }
      if (!isSiteFile(path)) return reject(404, "未找到资源。");
      if (!["GET", "HEAD"].includes(req.method)) return reject(405, "仅可读取站点资源。");
      if (path.startsWith("/assets/")) res.setHeader("Cache-Control", "private, max-age=300");
      return true;
    }
    // 浏览器会自动带上已输入的口令。只收站内 JSON，避免外站借访客的身份调用梦客。
    if (req.method !== "POST") return reject(405, "仅支持 POST。");
    const origin = req.headers.origin;
    const host = req.headers.host;
    const local = host === `127.0.0.1:${req.socket.localPort}`;
    if (origin && origin !== `${local ? "http" : "https"}://${host}`) {
      return reject(403, "请从演示站内访问梦客。");
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) return reject(415, "请使用 JSON。");
    if (Number(req.headers["content-length"]) > DEMO_BODY_LIMIT) return reject(413, "请求过大，请压缩图片后再试。");
    // 业务层按此字段限流，不能沿用访客自行填写的转发链。
    const ip = req.headers["cf-connecting-ip"];
    req.headers["x-forwarded-for"] = isIP(ip) ? ip : req.socket.remoteAddress;
    return true;
  }

  const share = process.argv.includes("--share") && !process.argv.includes("--preview");
  function start(server, launch = share ? openTunnel : null) {
    const address = `http://127.0.0.1:${server.address().port}`;
    const showLogin = () => {
      console.log("用户名：guest");
      console.log(`本次口令：${password}`);
    };
    console.log(`本机预览：${address}`);
    showLogin();
    if (!launch) {
      console.log("仅在本机预览，未连接公网。按 Ctrl+C 结束。");
      return;
    }

    // 隧道申请失败或意外中断时保留原端口与口令，避免已打开的本机页面也被断开。
    const localOnly = reason => {
      console.error(reason);
      console.log(`仅限本机，仍可预览：${address}`);
      console.log("请使用上方用户名和口令，保持窗口开启。要重试分享，请按 Ctrl+C 退出后重新启动演示。");
    };
    console.log("正在连接 Cloudflare，请保持窗口开启。按 Ctrl+C 结束分享。");
    let tunnel;
    try { tunnel = launch(address); } catch (error) { return localOnly(error.message); }
    // 网址分配通常早于连接就绪，注册成功前不要让读者复制尚不可用的地址。
    let link, reason, announced = false, stopping = false;
    createInterface({ input: tunnel.stderr }).on("line", line => {
      if (/quick tunnel provisioning failed with status 429\b/i.test(line)) {
        reason = "Cloudflare 暂时限制新隧道申请（429），未生成公网地址；请稍后再试。";
        return;
      }
      const candidate = line.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0];
      if (candidate) link = candidate;
      else console.error(line);
      if (link && !stopping && !announced && line.includes("Registered tunnel connection")) {
        announced = true;
        console.log(`\n演示已连接，分享地址：${link}`);
        showLogin();
        console.log("保持电脑联网，按 Ctrl+C 结束分享。");
      }
    });
    tunnel.once("error", err => {
      reason = err.code === "ENOENT" ? "找不到 cloudflared，请按 README 的临时公网演示说明安装。" : err.message;
    });
    const stop = () => {
      stopping = true;
      tunnel.kill();
      server.close();
      server.closeAllConnections();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    tunnel.once("close", () => {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
      if (!stopping) localOnly(reason || (announced ? "公网隧道已中断，原分享地址已失效。" : "公网隧道未能连接，请检查上方错误信息。"));
    });
  }
  return { allow, start };
}
