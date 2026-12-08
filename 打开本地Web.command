#!/bin/bash
set -e
here="$(cd "$(dirname "$0")" && pwd)"
cd "$here"
if [ -x "$HOME/.agent-reach/tools/node-v22.22.3/bin/node" ]; then
  export PATH="$HOME/.agent-reach/tools/node-v22.22.3/bin:$PATH"
fi
export PORT=5206
url="http://127.0.0.1:$PORT/"
if curl -fsS --max-time 2 "$url/api/final-literature/updates" 2>/dev/null | grep -q '"version":"0.6.0"'; then
  open "$url"
  exit 0
fi
if [ ! -d node_modules ] || [ ! -d dist ]; then
  echo "请先按仓库根目录的 README.md 完成 Web 安装。本机候选已准备过依赖时，可直接运行。"
  exit 1
fi
(
  for i in {1..50}; do
    if curl -fsS --max-time 1 "$url" >/dev/null 2>&1; then open "$url"; break; fi
    sleep 0.2
  done
) &
echo "Web 候选地址：$url"
echo "保持此终端开启；关闭终端会停止本地服务。"
exec npm start
