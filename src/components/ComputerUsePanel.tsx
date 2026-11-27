import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { 
  Monitor, 
  MessageSquare, 
  Settings, 
  Play, 
  Pause, 
  Square, 
  RotateCcw,
  Maximize2,
  Minimize2,
  Split,
  Loader2,
  AlertCircle,
  CheckCircle,
  Camera,
  ArrowLeft,
  BookOpen,
  Wifi,
  WifiOff,
  Radio
} from 'lucide-react';
import { ChatPanel } from './ComputerUse/ChatPanel';
import { DesktopPanel } from './ComputerUse/DesktopPanel';
import { StatusBar } from './ComputerUse/StatusBar';
import { useComputerUseSession } from '@/hooks/useComputerUseSession';
import { WebRTCConnectionManager } from '@/services/WebRTCConnectionManager';

type LayoutMode = 'split' | 'chat-focused' | 'desktop-focused';

interface ComputerUsePanelProps {
  initialGoal?: string;
  onClose?: () => void;
}

interface SessionState {
  sessionActive: boolean;
  sessionId: string | null;
  goal: string;
  currentAction: string | null;
  actionProgress: number;
  agentStatus: 'idle' | 'thinking' | 'acting' | 'waiting' | 'error';
  desktopStatus: 'disconnected' | 'connected' | 'recording' | 'error';
  webrtcStatus: 'disconnected' | 'connecting' | 'connected' | 'paired' | 'error';
  lastScreenshot: string | null;
  highlightedRegions: any[];
  actionHistory: any[];
  error: string | null;
}

export const ComputerUsePanel: React.FC<ComputerUsePanelProps> = ({ 
  initialGoal = '', 
  onClose 
}) => {
  const [layout, setLayout] = useState<LayoutMode>('split');
  const [isExpanded, setIsExpanded] = useState(true);
  const {
    session,
    startSession,
    endSession,
    sendMessage,
    executeAction,
    takeScreenshot,
    isLoading
  } = useComputerUseSession();

  const [sessionState, setSessionState] = useState<SessionState>({
    sessionActive: false,
    sessionId: null,
    goal: initialGoal,
    currentAction: null,
    actionProgress: 0,
    agentStatus: 'idle',
    desktopStatus: 'disconnected',
    webrtcStatus: 'disconnected',
    lastScreenshot: null,
    highlightedRegions: [],
    actionHistory: [],
    error: null
  });

  // WebRTC Connection Manager
  const webRTCManager = useRef<WebRTCConnectionManager | null>(null);

  // Initialize WebRTC connection
  useEffect(() => {
    const initializeWebRTC = async () => {
      try {
        setSessionState(prev => ({ ...prev, webrtcStatus: 'connecting' }));
        
        webRTCManager.current = new WebRTCConnectionManager({
          maxConnections: 2,
          connectionTimeout: 10000,
          healthCheckInterval: 5000
        });

        // Set up event listeners
        webRTCManager.current.addEventListener('connection-added', () => {
          setSessionState(prev => ({ ...prev, webrtcStatus: 'connected' }));
        });

        webRTCManager.current.addEventListener('all-connections-lost', () => {
          setSessionState(prev => ({ ...prev, webrtcStatus: 'disconnected' }));
        });

        webRTCManager.current.addEventListener('connection-error', (event) => {
          console.warn('WebRTC connection error:', event.detail);
          setSessionState(prev => ({ ...prev, webrtcStatus: 'error', error: event.detail.error }));
        });

        // Try to connect to signaling server
        try {
          await webRTCManager.current.addConnection('ws://localhost:8765');
          setSessionState(prev => ({ ...prev, webrtcStatus: 'paired' }));
        } catch (error) {
          console.warn('WebRTC connection failed (will continue in mock mode):', error);
          setSessionState(prev => ({ ...prev, webrtcStatus: 'disconnected' }));
        }

      } catch (error) {
        console.error('Failed to initialize WebRTC:', error);
        setSessionState(prev => ({ 
          ...prev, 
          webrtcStatus: 'error', 
          error: `WebRTC initialization failed: ${error}` 
        }));
      }
    };

    initializeWebRTC();

    // Cleanup on unmount
    return () => {
      if (webRTCManager.current) {
        webRTCManager.current.disconnectAll('Component unmount');
      }
    };
  }, []);

  // Handle session start
  const handleStartSession = useCallback(async (goal: string) => {
    try {
      setSessionState(prev => ({ ...prev, goal, agentStatus: 'thinking' }));
      await startSession(goal);
      setSessionState(prev => ({ 
        ...prev, 
        sessionActive: true,
        sessionId: session?.id || crypto.randomUUID(),
        desktopStatus: 'connected',
        agentStatus: 'idle',
        error: null
      }));
    } catch (error) {
      setSessionState(prev => ({ 
        ...prev, 
        agentStatus: 'error',
        error: error instanceof Error ? error.message : 'Failed to start session'
      }));
    }
  }, [startSession, session]);

  // Handle user message
  const handleUserMessage = useCallback(async (message: string) => {
    if (!sessionState.sessionActive) {
      await handleStartSession(message);
      return;
    }

    try {
      setSessionState(prev => ({ ...prev, agentStatus: 'thinking' }));
      const response = await sendMessage(message);
      
      setSessionState(prev => ({
        ...prev,
        agentStatus: 'idle',
        currentAction: response.nextAction?.description || null,
        actionHistory: [...prev.actionHistory, { message, response, timestamp: Date.now() }]
      }));
    } catch (error) {
      setSessionState(prev => ({
        ...prev,
        agentStatus: 'error',
        error: error instanceof Error ? error.message : 'Failed to send message'
      }));
    }
  }, [sessionState.sessionActive, sendMessage, handleStartSession]);

  // Handle desktop action
  const handleDesktopAction = useCallback(async (action: { type: string; [key: string]: any }) => {
    try {
      setSessionState(prev => ({ ...prev, agentStatus: 'acting', currentAction: action.type }));
      
      switch (action.type) {
        case 'take-screenshot':
          const screenshot = await takeScreenshot();
          setSessionState(prev => ({ 
            ...prev, 
            lastScreenshot: screenshot.base64,
            agentStatus: 'idle',
            currentAction: null
          }));
          break;
        
        case 'start-recording':
          setSessionState(prev => ({ ...prev, desktopStatus: 'recording' }));
          break;
        
        case 'stop-recording':
          setSessionState(prev => ({ ...prev, desktopStatus: 'connected' }));
          break;
        
        default:
          const result = await executeAction(action);
          setSessionState(prev => ({
            ...prev,
            agentStatus: 'idle',
            currentAction: null,
            lastScreenshot: result.screenshot?.base64 || prev.lastScreenshot,
            highlightedRegions: result.highlightedRegions || []
          }));
      }
    } catch (error) {
      setSessionState(prev => ({
        ...prev,
        agentStatus: 'error',
        error: error instanceof Error ? error.message : 'Action failed'
      }));
    }
  }, [takeScreenshot, executeAction]);

  // Handle session end
  const handleEndSession = useCallback(async () => {
    try {
      await endSession();
      setSessionState({
        sessionActive: false,
        sessionId: null,
        goal: '',
        currentAction: null,
        actionProgress: 0,
        agentStatus: 'idle',
        desktopStatus: 'disconnected',
        lastScreenshot: null,
        highlightedRegions: [],
        actionHistory: [],
        error: null
      });
    } catch (error) {
      console.error('Failed to end session:', error);
    }
  }, [endSession]);

  // Take initial screenshot when session starts
  useEffect(() => {
    if (sessionState.sessionActive && !sessionState.lastScreenshot) {
      handleDesktopAction({ type: 'take-screenshot' });
    }
  }, [sessionState.sessionActive, sessionState.lastScreenshot, handleDesktopAction]);

  const getLayoutClasses = () => {
    switch (layout) {
      case 'chat-focused':
        return 'grid-cols-[2fr_1fr]';
      case 'desktop-focused':
        return 'grid-cols-[1fr_2fr]';
      default:
        return 'grid-cols-2';
    }
  };

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Compact Panel Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b bg-card">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Monitor className="w-5 h-5 text-primary" />
            <span className="font-semibold">Computer Use Mode</span>
          </div>
          
          {sessionState.sessionActive && (
            <Badge variant={sessionState.agentStatus === 'error' ? 'destructive' : 'secondary'}>
              {sessionState.agentStatus === 'thinking' && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
              {sessionState.agentStatus === 'acting' && <Play className="w-3 h-3 mr-1" />}
              {sessionState.agentStatus === 'error' && <AlertCircle className="w-3 h-3 mr-1" />}
              {sessionState.agentStatus === 'idle' && <CheckCircle className="w-3 h-3 mr-1" />}
              {sessionState.agentStatus.charAt(0).toUpperCase() + sessionState.agentStatus.slice(1)}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Layout Controls */}
          <div className="flex items-center border rounded-lg">
            <Button
              variant={layout === 'chat-focused' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setLayout('chat-focused')}
              className="rounded-r-none"
            >
              <MessageSquare className="w-4 h-4" />
            </Button>
            <Button
              variant={layout === 'split' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setLayout('split')}
              className="rounded-none border-x"
            >
              <Split className="w-4 h-4" />
            </Button>
            <Button
              variant={layout === 'desktop-focused' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setLayout('desktop-focused')}
              className="rounded-l-none"
            >
              <Monitor className="w-4 h-4" />
            </Button>
          </div>

          <Separator orientation="vertical" className="h-6" />

          {/* Session Controls */}
          {sessionState.sessionActive ? (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDesktopAction({ type: 'take-screenshot' })}
                disabled={isLoading}
              >
                <Camera className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleEndSession}
                disabled={isLoading}
              >
                <Square className="w-4 h-4" />
                End Session
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleStartSession(sessionState.goal || 'Help me with computer tasks')}
              disabled={isLoading}
            >
              <Play className="w-4 h-4 mr-1" />
              Start Session
            </Button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className={`flex-1 grid ${getLayoutClasses()} gap-1 p-1`}>
        <AnimatePresence mode="wait">
          {/* Chat Panel */}
          <motion.div
            key="chat-panel"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className={`${layout === 'desktop-focused' ? 'col-span-1' : ''}`}
          >
            <ChatPanel
              sessionActive={sessionState.sessionActive}
              agentStatus={sessionState.agentStatus}
              currentAction={sessionState.currentAction}
              actionHistory={sessionState.actionHistory}
              goal={sessionState.goal}
              onMessage={handleUserMessage}
              onGoalChange={(goal) => setSessionState(prev => ({ ...prev, goal }))}
              isMinimized={layout === 'desktop-focused'}
              error={sessionState.error}
            />
          </motion.div>

          {/* Desktop Panel */}
          <motion.div
            key="desktop-panel"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.2 }}
            className={`${layout === 'chat-focused' ? 'col-span-1' : ''}`}
          >
            <DesktopPanel
              sessionActive={sessionState.sessionActive}
              desktopStatus={sessionState.desktopStatus}
              currentScreenshot={sessionState.lastScreenshot}
              highlightedRegions={sessionState.highlightedRegions}
              currentAction={sessionState.currentAction}
              onAction={handleDesktopAction}
              isMinimized={layout === 'chat-focused'}
            />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Status Bar */}
      <StatusBar
        sessionActive={sessionState.sessionActive}
        agentStatus={sessionState.agentStatus}
        desktopStatus={sessionState.desktopStatus}
        webrtcStatus={sessionState.webrtcStatus}
        currentAction={sessionState.currentAction}
        actionProgress={sessionState.actionProgress}
        error={sessionState.error}
      />
    </div>
  );
};