#!/bin/bash

# 部署脚本
set -e

echo "🚀 开始部署 MCP 服务..."

# 检查是否安装了 Docker 和 Docker Compose
if ! command -v docker &> /dev/null; then
    echo "❌ Docker 未安装，请先安装 Docker"
    exit 1
fi

if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose 未安装，请先安装 Docker Compose"
    exit 1
fi

# 构建项目
echo "📦 构建项目..."
pnpm build

# 停止现有容器
echo "🛑 停止现有容器..."
docker-compose down || true

# 构建 Docker 镜像
echo "🏗️  构建 Docker 镜像..."
docker-compose build

# 启动服务
echo "🚀 启动服务..."
docker-compose up -d

# 等待服务启动
echo "⏳ 等待服务启动..."
sleep 10

# 检查服务状态
echo "🔍 检查服务状态..."
if curl -f http://localhost:3000/health > /dev/null 2>&1; then
    echo "✅ 服务启动成功！"
    echo "📍 健康检查: http://localhost:3000/health"
    echo "📍 MCP 端点: http://localhost:3000/mcp"
    echo "📍 查看日志: docker-compose logs -f"
else
    echo "❌ 服务启动失败，请检查日志"
    docker-compose logs
    exit 1
fi

echo "🎉 部署完成！"
