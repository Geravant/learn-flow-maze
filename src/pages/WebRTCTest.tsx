import React from 'react';
import { WebRTCTestPanel } from '@/components/WebRTCTestPanel';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const WebRTCTest: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/')}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Button>
            <h1 className="text-3xl font-bold text-gray-800">
              WebRTC Desktop Integration Test
            </h1>
          </div>
        </div>

        {/* Info Card */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              📡 WebRTC Desktop Integration
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-sm text-gray-600 space-y-2">
              <p>
                This page tests the complete WebRTC integration between the browser-based 
                learn-flow-maze application and the desktop computer use backend.
              </p>
              <p>
                <strong>Components tested:</strong>
              </p>
              <ul className="list-disc list-inside ml-4 space-y-1">
                <li>WebRTC signaling server connectivity</li>
                <li>Browser-desktop app pairing</li>
                <li>Screenshot streaming with adaptive quality</li>
                <li>Input automation with safety checks</li>
                <li>Connection health monitoring</li>
              </ul>
              <p className="text-blue-600">
                <strong>Prerequisites:</strong> Make sure the WebRTC signaling server 
                is running on localhost:8765 and optionally the desktop bridge.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Test Panel */}
        <Card>
          <CardContent className="p-0">
            <WebRTCTestPanel />
          </CardContent>
        </Card>

        {/* System Architecture Info */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>🏗️ System Architecture</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <h3 className="font-semibold text-gray-800 mb-2">Browser Components</h3>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• WebRTCConnectionManager - Connection pooling</li>
                  <li>• WebRTCDesktopConnection - Individual connections</li>
                  <li>• DesktopScreenshotStream - Screenshot streaming</li>
                  <li>• DesktopInputAutomation - Input control</li>
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-gray-800 mb-2">Desktop Components</h3>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• WebRTC Signaling Server (Python)</li>
                  <li>• Desktop WebRTC Bridge (Python)</li>
                  <li>• Computer Use Tool Integration</li>
                  <li>• Anthropic Quickstarts Integration</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Command Examples */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>🚀 Quick Start Commands</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <h3 className="font-medium text-gray-800 mb-2">Start Signaling Server Only:</h3>
                <code className="block bg-gray-100 p-2 rounded text-sm">
                  cd src/services && python3 start-webrtc-system.py --signaling-only
                </code>
              </div>
              <div>
                <h3 className="font-medium text-gray-800 mb-2">Start Complete System:</h3>
                <code className="block bg-gray-100 p-2 rounded text-sm">
                  cd src/services && python3 start-webrtc-system.py --setup-env
                </code>
              </div>
              <div>
                <h3 className="font-medium text-gray-800 mb-2">Start Desktop Bridge Only (requires signaling server):</h3>
                <code className="block bg-gray-100 p-2 rounded text-sm">
                  cd src/services && python3 start-webrtc-system.py --bridge-only
                </code>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default WebRTCTest;