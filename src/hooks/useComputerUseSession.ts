import { useState, useCallback, useRef, useEffect } from 'react';
import { ComputerUseSession, SessionResponse, ActionResult, ImageData } from '../services/ComputerUseSession';
import { SessionPersistenceService, SessionRecoveryInfo } from '../services/SessionPersistence';
import { openRouterService } from '../services/openRouterService';

interface ScreenshotData {
  base64: string;
  width: number;
  height: number;
  timestamp: Date;
}

interface ROI {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'click-target' | 'text-region' | 'change-area' | 'element';
  confidence: number;
  description?: string;
}

interface UseComputerUseSessionReturn {
  session: ComputerUseSession | null;
  isLoading: boolean;
  error: string | null;
  recoverableSessions: SessionRecoveryInfo[];
  startSession: (goal: string) => Promise<void>;
  endSession: () => Promise<void>;
  pauseSession: () => Promise<void>;
  resumeSession: () => Promise<void>;
  recoverSession: (sessionId: string) => Promise<void>;
  sendMessage: (message: string) => Promise<SessionResponse>;
  executeAction: (action: any) => Promise<ActionResult>;
  takeScreenshot: () => Promise<ImageData>;
  exportSession: () => Promise<string | null>;
  importSession: (importData: string) => Promise<boolean>;
  clearAllSessions: () => Promise<void>;
}

export const useComputerUseSession = (): UseComputerUseSessionReturn => {
  const [session, setSession] = useState<ComputerUseSession | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoverableSessions, setRecoverableSessions] = useState<SessionRecoveryInfo[]>([]);
  
  const persistenceService = useRef(new SessionPersistenceService()).current;

  // Load recoverable sessions on mount
  useEffect(() => {
    const loadRecoverableSessions = async () => {
      try {
        const sessions = await persistenceService.getRecoverableSessions();
        setRecoverableSessions(sessions);
      } catch (err) {
        console.warn('Failed to load recoverable sessions:', err);
      }
    };
    
    loadRecoverableSessions();
  }, [persistenceService]);

  // Auto-save session state periodically
  useEffect(() => {
    if (!session) return;

    const saveInterval = setInterval(async () => {
      try {
        await persistenceService.saveSession(session);
      } catch (err) {
        console.warn('Failed to auto-save session:', err);
      }
    }, 30000); // Save every 30 seconds

    return () => clearInterval(saveInterval);
  }, [session, persistenceService]);

  const startSession = useCallback(async (goal: string) => {
    setIsLoading(true);
    setError(null);
    
    try {
      const newSession = new ComputerUseSession(goal);
      await newSession.start();
      
      setSession(newSession);
      
      // Save initial session state
      await persistenceService.saveSession(newSession);
      
      // Refresh recoverable sessions
      const sessions = await persistenceService.getRecoverableSessions();
      setRecoverableSessions(sessions);
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start session');
    } finally {
      setIsLoading(false);
    }
  }, [persistenceService]);

  const endSession = useCallback(async () => {
    if (!session) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const summary = await session.end();
      
      // Save final session state
      await persistenceService.saveSession(session);
      
      setSession(null);
      
      // Refresh recoverable sessions
      const sessions = await persistenceService.getRecoverableSessions();
      setRecoverableSessions(sessions);
      
      console.log('Session ended:', summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to end session');
    } finally {
      setIsLoading(false);
    }
  }, [session, persistenceService]);

  const pauseSession = useCallback(async () => {
    if (!session) return;
    
    try {
      await session.pause();
      await persistenceService.saveSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to pause session');
    }
  }, [session, persistenceService]);

  const resumeSession = useCallback(async () => {
    if (!session) return;
    
    try {
      await session.resume();
      await persistenceService.saveSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resume session');
    }
  }, [session, persistenceService]);

  const recoverSession = useCallback(async (sessionId: string) => {
    setIsLoading(true);
    setError(null);
    
    try {
      const persistedSession = await persistenceService.loadSession(sessionId);
      if (!persistedSession) {
        throw new Error('Session not found or expired');
      }
      
      // Create new session instance from persisted data
      const recoveredSession = new ComputerUseSession(persistedSession.goal);
      // In a real implementation, you'd restore the full session state here
      
      await recoveredSession.start();
      setSession(recoveredSession);
      
      // Refresh recoverable sessions
      const sessions = await persistenceService.getRecoverableSessions();
      setRecoverableSessions(sessions);
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to recover session');
    } finally {
      setIsLoading(false);
    }
  }, [persistenceService]);

  const sendMessage = useCallback(async (message: string): Promise<SessionResponse> => {
    if (!session) {
      throw new Error('No active session');
    }

    setIsLoading(true);
    setError(null);
    
    try {
      const response = await session.executeUserRequest(message);
      
      // Auto-save session after processing message
      await persistenceService.saveSession(session);
      
      return response;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [session, persistenceService]);

  const executeAction = useCallback(async (action: any): Promise<ActionResult> => {
    if (!session) {
      throw new Error('No active session');
    }

    setIsLoading(true);
    setError(null);
    
    try {
      // Use the session's action execution
      const result = await session.executeAction(action, []);
      
      // Auto-save session after action
      await persistenceService.saveSession(session);
      
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute action');
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [session, persistenceService]);

  const takeScreenshot = useCallback(async (): Promise<ImageData> => {
    setIsLoading(true);
    setError(null);
    
    try {
      // Create a mock screenshot for now - in real implementation this would capture the desktop
      const canvas = document.createElement('canvas');
      canvas.width = 1920;
      canvas.height = 1080;
      const ctx = canvas.getContext('2d');
      
      if (ctx) {
        ctx.fillStyle = '#f0f0f0';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#333';
        ctx.font = '20px Arial';
        ctx.fillText('Computer Use Screenshot', 100, 100);
      }
      
      const base64 = canvas.toDataURL('image/png').split(',')[1];
      
      const screenshot: ImageData = {
        base64,
        width: canvas.width,
        height: canvas.height,
        format: 'png'
      };
      
      return screenshot;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to take screenshot');
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const exportSession = useCallback(async (): Promise<string | null> => {
    if (!session) return null;
    
    try {
      return await persistenceService.exportSession(session.getId());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export session');
      return null;
    }
  }, [session, persistenceService]);

  const importSession = useCallback(async (importData: string): Promise<boolean> => {
    try {
      const success = await persistenceService.importSession(importData);
      if (success) {
        // Refresh recoverable sessions
        const sessions = await persistenceService.getRecoverableSessions();
        setRecoverableSessions(sessions);
      }
      return success;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import session');
      return false;
    }
  }, [persistenceService]);

  const clearAllSessions = useCallback(async (): Promise<void> => {
    try {
      await persistenceService.clearAllSessions();
      setRecoverableSessions([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear sessions');
    }
  }, [persistenceService]);

  return {
    session,
    isLoading,
    error,
    recoverableSessions,
    startSession,
    endSession,
    pauseSession,
    resumeSession,
    recoverSession,
    sendMessage,
    executeAction,
    takeScreenshot,
    exportSession,
    importSession,
    clearAllSessions
  };
};

