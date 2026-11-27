import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import {
  Activity,
  Wifi,
  WifiOff,
  AlertCircle,
  CheckCircle,
  Clock,
  Loader2,
  Play,
  Monitor,
  Video,
  Square,
  Radio,
  Link
} from 'lucide-react';

interface StatusBarProps {
  sessionActive: boolean;
  agentStatus: 'idle' | 'thinking' | 'acting' | 'waiting' | 'error';
  desktopStatus: 'disconnected' | 'connected' | 'recording' | 'error';
  webrtcStatus?: 'disconnected' | 'connecting' | 'connected' | 'paired' | 'error';
  currentAction: string | null;
  actionProgress: number;
  error: string | null;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  sessionActive,
  agentStatus,
  desktopStatus,
  webrtcStatus = 'disconnected',
  currentAction,
  actionProgress,
  error
}) => {
  const getAgentStatusIcon = () => {
    switch (agentStatus) {
      case 'thinking':
        return <Loader2 className="w-3 h-3 animate-spin text-blue-500" />;
      case 'acting':
        return <Play className="w-3 h-3 text-green-500" />;
      case 'error':
        return <AlertCircle className="w-3 h-3 text-red-500" />;
      case 'idle':
        return <CheckCircle className="w-3 h-3 text-green-500" />;
      default:
        return <Clock className="w-3 h-3 text-gray-500" />;
    }
  };

  const getDesktopStatusIcon = () => {
    switch (desktopStatus) {
      case 'connected':
        return <Wifi className="w-3 h-3 text-green-500" />;
      case 'recording':
        return <Video className="w-3 h-3 text-red-500 animate-pulse" />;
      case 'error':
        return <AlertCircle className="w-3 h-3 text-red-500" />;
      default:
        return <WifiOff className="w-3 h-3 text-gray-500" />;
    }
  };

  const getAgentStatusText = () => {
    switch (agentStatus) {
      case 'thinking':
        return 'Analyzing...';
      case 'acting':
        return 'Executing action';
      case 'error':
        return 'Error occurred';
      case 'idle':
        return 'Ready';
      default:
        return 'Waiting';
    }
  };

  const getDesktopStatusText = () => {
    switch (desktopStatus) {
      case 'connected':
        return 'Connected';
      case 'recording':
        return 'Recording';
      case 'error':
        return 'Connection error';
      default:
        return 'Disconnected';
    }
  };

  const getWebRTCStatusIcon = () => {
    switch (webrtcStatus) {
      case 'connecting':
        return <Loader2 className="w-3 h-3 animate-spin text-blue-500" />;
      case 'connected':
        return <Radio className="w-3 h-3 text-yellow-500" />;
      case 'paired':
        return <Link className="w-3 h-3 text-green-500" />;
      case 'error':
        return <AlertCircle className="w-3 h-3 text-red-500" />;
      default:
        return <WifiOff className="w-3 h-3 text-gray-500" />;
    }
  };

  const getWebRTCStatusText = () => {
    switch (webrtcStatus) {
      case 'connecting':
        return 'Connecting...';
      case 'connected':
        return 'Signaling Connected';
      case 'paired':
        return 'Desktop Paired';
      case 'error':
        return 'Connection Error';
      default:
        return 'No Desktop';
    }
  };

  return (
    <div className="border-t bg-card/50 backdrop-blur-sm">
      <div className="px-4 py-2">
        <div className="flex items-center justify-between">
          {/* Left side - Session and Agent status */}
          <div className="flex items-center gap-4">
            {/* Session Status */}
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${
                sessionActive ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
              }`} />
              <span className="text-sm text-muted-foreground">
                {sessionActive ? 'Session Active' : 'Session Inactive'}
              </span>
            </div>

            <Separator orientation="vertical" className="h-4" />

            {/* Agent Status */}
            <div className="flex items-center gap-2">
              {getAgentStatusIcon()}
              <span className="text-sm">
                Agent: {getAgentStatusText()}
              </span>
            </div>

            <Separator orientation="vertical" className="h-4" />

            {/* Desktop Status */}
            <div className="flex items-center gap-2">
              {getDesktopStatusIcon()}
              <span className="text-sm">
                Desktop: {getDesktopStatusText()}
              </span>
            </div>

            <Separator orientation="vertical" className="h-4" />

            {/* WebRTC Status */}
            <div className="flex items-center gap-2">
              {getWebRTCStatusIcon()}
              <span className="text-sm">
                WebRTC: {getWebRTCStatusText()}
              </span>
            </div>
          </div>

          {/* Center - Current Action */}
          <AnimatePresence>
            {currentAction && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex items-center gap-3"
              >
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-500" />
                  <span className="text-sm font-medium">
                    {currentAction}
                  </span>
                </div>
                
                {actionProgress > 0 && (
                  <div className="w-32">
                    <Progress value={actionProgress} className="h-2" />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Right side - Error or additional info */}
          <div className="flex items-center gap-2">
            {error ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center gap-2 px-2 py-1 rounded-md bg-destructive/10 text-destructive"
              >
                <AlertCircle className="w-3 h-3" />
                <span className="text-sm max-w-xs truncate" title={error}>
                  {error}
                </span>
              </motion.div>
            ) : (
              <div className="flex items-center gap-3">
                {/* Performance indicators */}
                {sessionActive && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Latency: ~200ms</span>
                    <Separator orientation="vertical" className="h-3" />
                    <span>Quality: High</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Expanded progress bar for long actions */}
        <AnimatePresence>
          {currentAction && actionProgress > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-2"
            >
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground min-w-0 flex-1">
                  {currentAction}
                </span>
                <div className="w-48">
                  <Progress value={actionProgress} className="h-1" />
                </div>
                <span className="text-xs text-muted-foreground min-w-[3rem] text-right">
                  {Math.round(actionProgress)}%
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};