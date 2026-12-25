# 一梦江愁 · 容器镜像
# 零 npm 依赖，直接用 Node 22 跑 TS；data/history 语料不在 Git 里，
# 由 scripts/package-history.ps1 打包成 history.tar.gz（已被 .gitignore 忽略），
# 构建上下文里带上它即可。可部署到任何支持 Docker 的云托管/服务器。
FROM node:22-alpine

WORKDIR /app

# 先解出四库语料到 data/history，再放代码与资源。
COPY history.tar.gz /tmp/history.tar.gz
RUN mkdir -p /app/data && tar -xzf /tmp/history.tar.gz -C /app/data && rm /tmp/history.tar.gz

COPY package.json ./
COPY server ./server
COPY supabase ./supabase
COPY js ./js
COPY css ./css
COPY pages ./pages
COPY index.html ./index.html
COPY 墨迹回廊.html ./墨迹回廊.html
COPY assets ./assets
COPY data/liyu-data.json data/facts.json data/vectors.json data/teaching ./data/

ENV NODE_ENV=production
EXPOSE 53422

CMD ["npm", "start"]
