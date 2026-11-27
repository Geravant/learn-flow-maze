import React, { useState, useEffect, useCallback } from 'react';
import { WebRTCIntegrationTest } from '../services/test-webrtc-integration';

interface TestResult {
  name: string;
  status: 'pending' | 'running' | 'passed' | 'failed' | 'skipped';
  message?: string;
  duration?: number;
}

interface ConnectionInfo {
  signaling: boolean;
  webrtc: boolean;
  desktop: boolean;
  lastUpdate: Date;
}

export const WebRTCTestPanel: React.FC = () => {
  const [tests, setTests] = useState<TestResult[]>([
    { name: 'Connection Manager', status: 'pending' },
    { name: 'Screenshot Stream', status: 'pending' },
    { name: 'Input Automation', status: 'pending' }
  ]);
  
  const [connectionInfo, setConnectionInfo] = useState<ConnectionInfo>({
    signaling: false,
    webrtc: false,
    desktop: false,
    lastUpdate: new Date()
  });
  
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);

  const addLog = useCallback((message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs(prev => [...prev.slice(-19), `${timestamp}: ${message}`]);
  }, []);

  const updateTestStatus = useCallback((testName: string, status: TestResult['status'], message?: string) => {
    setTests(prev => prev.map(test => 
      test.name === testName 
        ? { ...test, status, message }
        : test
    ));
  }, []);

  const runTests = async () => {
    setIsRunning(true);
    setLogs([]);
    addLog('Starting WebRTC integration tests...');
    
    // Reset test states
    setTests(prev => prev.map(test => ({ ...test, status: 'pending' })));
    
    try {
      const tester = new WebRTCIntegrationTest();
      
      // Override console.log to capture logs
      const originalLog = console.log;
      const originalWarn = console.warn;
      const originalError = console.error;
      
      console.log = (...args) => {
        addLog(args.join(' '));
        originalLog(...args);
      };
      
      console.warn = (...args) => {
        addLog(`⚠️ ${args.join(' ')}`);
        originalWarn(...args);
      };
      
      console.error = (...args) => {
        addLog(`❌ ${args.join(' ')}`);
        originalError(...args);
      };
      
      try {
        await tester.runTests();
        addLog('✅ All tests completed successfully!');
      } catch (error) {
        addLog(`❌ Test suite failed: ${error}`);
      } finally {
        // Restore console methods
        console.log = originalLog;
        console.warn = originalWarn;
        console.error = originalError;
      }
      
    } catch (error) {
      addLog(`❌ Failed to start tests: ${error}`);
    } finally {
      setIsRunning(false);
    }
  };

  const testSignalingConnection = async () => {
    addLog('Testing signaling server connection...');
    
    try {
      const ws = new WebSocket('ws://localhost:8765');
      
      ws.onopen = () => {
        addLog('✅ Connected to signaling server');
        setConnectionInfo(prev => ({ ...prev, signaling: true, lastUpdate: new Date() }));
        
        // Register as browser client
        ws.send(JSON.stringify({
          type: 'register',
          role: 'browser',
          targetApp: 'computer-use-desktop-app'
        }));
      };
      
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        addLog(`📥 Received: ${data.type}`);
        
        if (data.type === 'registration-success') {
          addLog(`✅ Successfully registered as client: ${data.client_id}`);
        } else if (data.type === 'pairing-success') {
          addLog(`🤝 Paired with desktop: ${data.paired_with}`);
          setConnectionInfo(prev => ({ ...prev, desktop: true }));
        }
      };
      
      ws.onerror = (error) => {
        addLog(`❌ WebSocket error: ${error}`);
        setConnectionInfo(prev => ({ ...prev, signaling: false }));
      };
      
      ws.onclose = () => {
        addLog('🔌 Signaling connection closed');
        setConnectionInfo(prev => ({ ...prev, signaling: false, desktop: false }));
      };
      
      // Clean up after 10 seconds
      setTimeout(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      }, 10000);
      
    } catch (error) {
      addLog(`❌ Failed to test signaling: ${error}`);
    }
  };

  const clearLogs = () => {
    setLogs([]);
  };

  return (
    <div className="webrtc-test-panel p-6 max-w-4xl mx-auto">
      <h2 className="text-2xl font-bold mb-6">WebRTC Desktop Integration Test</h2>
      
      {/* Connection Status */}
      <div className="connection-status mb-6 p-4 bg-gray-50 rounded-lg">
        <h3 className="text-lg font-semibold mb-3">Connection Status</h3>
        <div className="grid grid-cols-3 gap-4">
          <div className={`status-item p-2 rounded ${connectionInfo.signaling ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
            <div className="font-medium">Signaling Server</div>
            <div className="text-sm">{connectionInfo.signaling ? '🟢 Connected' : '🔴 Disconnected'}</div>
          </div>
          <div className={`status-item p-2 rounded ${connectionInfo.webrtc ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
            <div className="font-medium">WebRTC</div>
            <div className="text-sm">{connectionInfo.webrtc ? '🟢 Connected' : '⚪ Not Connected'}</div>
          </div>
          <div className={`status-item p-2 rounded ${connectionInfo.desktop ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
            <div className="font-medium">Desktop App</div>
            <div className="text-sm">{connectionInfo.desktop ? '🟢 Paired' : '🔴 Not Paired'}</div>
          </div>
        </div>
        <div className="text-sm text-gray-500 mt-2">
          Last updated: {connectionInfo.lastUpdate.toLocaleTimeString()}
        </div>
      </div>

      {/* Test Controls */}
      <div className="test-controls mb-6 flex gap-4">
        <button 
          onClick={runTests}
          disabled={isRunning}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
        >
          {isRunning ? 'Running Tests...' : 'Run Integration Tests'}
        </button>
        
        <button 
          onClick={testSignalingConnection}
          className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
        >
          Test Signaling Connection
        </button>
        
        <button 
          onClick={clearLogs}
          className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
        >
          Clear Logs
        </button>
      </div>

      {/* Test Results */}
      <div className="test-results mb-6">
        <h3 className="text-lg font-semibold mb-3">Test Results</h3>
        <div className="space-y-2">
          {tests.map((test, index) => (
            <div key={index} className="test-result flex items-center justify-between p-3 border rounded">
              <div className="flex items-center gap-3">
                <div className={`status-indicator w-3 h-3 rounded-full ${
                  test.status === 'passed' ? 'bg-green-500' :
                  test.status === 'failed' ? 'bg-red-500' :
                  test.status === 'running' ? 'bg-yellow-500 animate-pulse' :
                  test.status === 'skipped' ? 'bg-gray-400' :
                  'bg-gray-300'
                }`}></div>
                <span className="font-medium">{test.name}</span>
              </div>
              <div className="text-sm text-gray-600">
                {test.status.charAt(0).toUpperCase() + test.status.slice(1)}
                {test.message && (
                  <div className="text-xs text-gray-500 mt-1">{test.message}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Logs */}
      <div className="logs">
        <h3 className="text-lg font-semibold mb-3">Test Logs</h3>
        <div className="log-container bg-black text-green-400 p-4 rounded font-mono text-sm h-64 overflow-y-auto">
          {logs.length === 0 ? (
            <div className="text-gray-600">No logs yet. Run tests to see output.</div>
          ) : (
            logs.map((log, index) => (
              <div key={index} className="log-line">{log}</div>
            ))
          )}
        </div>
      </div>

      {/* Instructions */}
      <div className="instructions mt-6 p-4 bg-blue-50 rounded-lg">
        <h3 className="text-lg font-semibold mb-2">Instructions</h3>
        <ol className="list-decimal list-inside space-y-1 text-sm">
          <li>Make sure the WebRTC signaling server is running: <code className="bg-gray-200 px-1 rounded">python3 start-webrtc-system.py --signaling-only</code></li>
          <li>Optionally start the desktop bridge: <code className="bg-gray-200 px-1 rounded">python3 start-webrtc-system.py --bridge-only</code></li>
          <li>Click "Test Signaling Connection" to verify server connectivity</li>
          <li>Click "Run Integration Tests" to test the complete WebRTC integration</li>
        </ol>
        <div className="mt-2 text-xs text-gray-600">
          Note: Tests may show warnings in mock mode without the desktop bridge running.
        </div>
      </div>
    </div>
  );
};