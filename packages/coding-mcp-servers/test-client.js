#!/usr/bin/env node

// 简单的 HTTP 客户端测试脚本
import fetch from 'node-fetch';

const BASE_URL = process.env.MCP_SERVER_URL || 'http://localhost:3000';

async function testHealthCheck() {
  console.log('🔍 Testing health check...');
  try {
    const response = await fetch(`${BASE_URL}/health`);
    const data = await response.json();
    console.log('✅ Health check passed:', data);
    return true;
  } catch (error) {
    console.error('❌ Health check failed:', error.message);
    return false;
  }
}

async function testMcpInitialize() {
  console.log('🔍 Testing MCP initialize...');
  try {
    const response = await fetch(`${BASE_URL}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-MCP-Session-ID': 'test-session-' + Date.now()
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: {
            name: 'test-client',
            version: '1.0.0'
          }
        }
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log('✅ MCP initialize passed:', JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error('❌ MCP initialize failed:', error.message);
    return false;
  }
}

async function testMcpListTools() {
  console.log('🔍 Testing MCP list tools...');
  try {
    const response = await fetch(`${BASE_URL}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-MCP-Session-ID': 'test-session-' + Date.now()
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/list'
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log('✅ MCP list tools passed:', JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error('❌ MCP list tools failed:', error.message);
    return false;
  }
}

async function main() {
  console.log(`🚀 Testing MCP Server at ${BASE_URL}`);
  console.log('='.repeat(50));
  
  const results = [];
  
  results.push(await testHealthCheck());
  results.push(await testMcpInitialize());
  results.push(await testMcpListTools());
  
  console.log('='.repeat(50));
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  if (passed === total) {
    console.log(`🎉 All tests passed (${passed}/${total})`);
    process.exit(0);
  } else {
    console.log(`❌ Some tests failed (${passed}/${total})`);
    process.exit(1);
  }
}

main().catch(error => {
  console.error('💥 Test runner failed:', error);
  process.exit(1);
});
