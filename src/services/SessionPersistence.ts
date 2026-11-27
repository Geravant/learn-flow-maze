import { ComputerUseSession, SessionState, SessionAction, ScreenshotData, SessionSummary } from './ComputerUseSession';

export interface PersistedSession {
  id: string;
  goal: string;
  startTime: string;
  currentState: SessionState;
  actionHistory: SessionAction[];
  screenHistory: ScreenshotData[];
  lastActivity: string;
  version: string;
}

export interface SessionRecoveryInfo {
  sessionId: string;
  goal: string;
  lastActivity: Date;
  state: SessionState;
  actionCount: number;
  canRecover: boolean;
  isExpired: boolean;
}

export class SessionPersistenceService {
  private readonly STORAGE_KEY = 'computer-use-sessions';
  private readonly VERSION = '1.0.0';
  private readonly EXPIRY_HOURS = 24; // Sessions expire after 24 hours
  private readonly MAX_SESSIONS = 10; // Keep max 10 sessions

  /**
   * Save session state to localStorage
   */
  async saveSession(session: ComputerUseSession): Promise<void> {
    try {
      const persistedSession: PersistedSession = {
        id: session.getId(),
        goal: session.getGoal(),
        startTime: new Date().toISOString(),
        currentState: session.getState(),
        actionHistory: session.getActionHistory(),
        screenHistory: session.getScreenHistory(),
        lastActivity: new Date().toISOString(),
        version: this.VERSION
      };

      const sessions = await this.getAllSessions();
      sessions[session.getId()] = persistedSession;

      // Clean up old sessions
      await this.cleanupOldSessions(sessions);

      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(sessions));
    } catch (error) {
      console.error('Failed to save session:', error);
      throw new Error(`Session persistence failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Load session from localStorage
   */
  async loadSession(sessionId: string): Promise<PersistedSession | null> {
    try {
      const sessions = await this.getAllSessions();
      const session = sessions[sessionId];

      if (!session) {
        return null;
      }

      // Check if session has expired
      if (this.isSessionExpired(session)) {
        await this.deleteSession(sessionId);
        return null;
      }

      return session;
    } catch (error) {
      console.error('Failed to load session:', error);
      return null;
    }
  }

  /**
   * Get all recoverable sessions
   */
  async getRecoverableSessions(): Promise<SessionRecoveryInfo[]> {
    try {
      const sessions = await this.getAllSessions();
      const recoverable: SessionRecoveryInfo[] = [];

      for (const [sessionId, session] of Object.entries(sessions)) {
        const isExpired = this.isSessionExpired(session);
        const canRecover = !isExpired && (session.currentState === 'active' || session.currentState === 'paused');

        recoverable.push({
          sessionId,
          goal: session.goal,
          lastActivity: new Date(session.lastActivity),
          state: session.currentState,
          actionCount: session.actionHistory.length,
          canRecover,
          isExpired
        });
      }

      // Sort by last activity (most recent first)
      return recoverable.sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime());
    } catch (error) {
      console.error('Failed to get recoverable sessions:', error);
      return [];
    }
  }

  /**
   * Delete a specific session
   */
  async deleteSession(sessionId: string): Promise<void> {
    try {
      const sessions = await this.getAllSessions();
      delete sessions[sessionId];
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(sessions));
    } catch (error) {
      console.error('Failed to delete session:', error);
    }
  }

  /**
   * Clear all sessions
   */
  async clearAllSessions(): Promise<void> {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
    } catch (error) {
      console.error('Failed to clear sessions:', error);
    }
  }

  /**
   * Export session for backup/sharing
   */
  async exportSession(sessionId: string): Promise<string | null> {
    try {
      const session = await this.loadSession(sessionId);
      if (!session) {
        return null;
      }

      // Create a sanitized export (remove screenshots to reduce size)
      const exportData = {
        ...session,
        screenHistory: session.screenHistory.map(item => ({
          ...item,
          screenshot: {
            ...item.screenshot,
            base64: '[REMOVED]' // Remove base64 data to reduce export size
          }
        })),
        actionHistory: session.actionHistory.map(action => ({
          ...action,
          beforeScreen: { ...action.beforeScreen, base64: '[REMOVED]' },
          afterScreen: { ...action.afterScreen, base64: '[REMOVED]' }
        }))
      };

      return JSON.stringify(exportData, null, 2);
    } catch (error) {
      console.error('Failed to export session:', error);
      return null;
    }
  }

  /**
   * Import session from backup
   */
  async importSession(importData: string): Promise<boolean> {
    try {
      const session = JSON.parse(importData) as PersistedSession;
      
      // Validate session structure
      if (!this.validateSessionStructure(session)) {
        throw new Error('Invalid session structure');
      }

      const sessions = await this.getAllSessions();
      sessions[session.id] = session;

      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(sessions));
      return true;
    } catch (error) {
      console.error('Failed to import session:', error);
      return false;
    }
  }

  /**
   * Create session summary for completed sessions
   */
  async createSessionSummary(sessionId: string): Promise<SessionSummary | null> {
    try {
      const session = await this.loadSession(sessionId);
      if (!session) {
        return null;
      }

      const startTime = new Date(session.startTime);
      const lastActivity = new Date(session.lastActivity);
      const successfulActions = session.actionHistory.filter(a => a.success).length;

      return {
        sessionId: session.id,
        goal: session.goal,
        duration: lastActivity.getTime() - startTime.getTime(),
        totalActions: session.actionHistory.length,
        successfulActions,
        finalState: session.screenHistory[session.screenHistory.length - 1]?.screenshot || {
          base64: '',
          width: 0,
          height: 0,
          format: 'png'
        },
        accomplishedGoal: successfulActions / Math.max(session.actionHistory.length, 1) >= 0.8
      };
    } catch (error) {
      console.error('Failed to create session summary:', error);
      return null;
    }
  }

  /**
   * Get storage usage statistics
   */
  async getStorageStats(): Promise<{
    totalSessions: number;
    totalSize: number;
    oldestSession: Date | null;
    newestSession: Date | null;
  }> {
    try {
      const sessions = await this.getAllSessions();
      const sessionList = Object.values(sessions);
      
      let totalSize = 0;
      let oldestSession: Date | null = null;
      let newestSession: Date | null = null;

      for (const session of sessionList) {
        const sessionData = JSON.stringify(session);
        totalSize += new Blob([sessionData]).size;

        const sessionDate = new Date(session.lastActivity);
        if (!oldestSession || sessionDate < oldestSession) {
          oldestSession = sessionDate;
        }
        if (!newestSession || sessionDate > newestSession) {
          newestSession = sessionDate;
        }
      }

      return {
        totalSessions: sessionList.length,
        totalSize,
        oldestSession,
        newestSession
      };
    } catch (error) {
      console.error('Failed to get storage stats:', error);
      return {
        totalSessions: 0,
        totalSize: 0,
        oldestSession: null,
        newestSession: null
      };
    }
  }

  private async getAllSessions(): Promise<Record<string, PersistedSession>> {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      return data ? JSON.parse(data) : {};
    } catch (error) {
      console.error('Failed to parse sessions data:', error);
      return {};
    }
  }

  private isSessionExpired(session: PersistedSession): boolean {
    const lastActivity = new Date(session.lastActivity);
    const expiryTime = new Date(lastActivity.getTime() + (this.EXPIRY_HOURS * 60 * 60 * 1000));
    return new Date() > expiryTime;
  }

  private async cleanupOldSessions(sessions: Record<string, PersistedSession>): Promise<void> {
    const sessionList = Object.entries(sessions);
    
    // Remove expired sessions
    for (const [sessionId, session] of sessionList) {
      if (this.isSessionExpired(session)) {
        delete sessions[sessionId];
      }
    }

    // If we still have too many sessions, remove the oldest ones
    const remainingSessions = Object.entries(sessions);
    if (remainingSessions.length > this.MAX_SESSIONS) {
      // Sort by last activity (oldest first)
      remainingSessions.sort((a, b) => 
        new Date(a[1].lastActivity).getTime() - new Date(b[1].lastActivity).getTime()
      );

      // Remove oldest sessions
      const sessionsToRemove = remainingSessions.slice(0, remainingSessions.length - this.MAX_SESSIONS);
      for (const [sessionId] of sessionsToRemove) {
        delete sessions[sessionId];
      }
    }
  }

  private validateSessionStructure(session: any): session is PersistedSession {
    return (
      typeof session === 'object' &&
      typeof session.id === 'string' &&
      typeof session.goal === 'string' &&
      typeof session.startTime === 'string' &&
      typeof session.currentState === 'string' &&
      Array.isArray(session.actionHistory) &&
      Array.isArray(session.screenHistory) &&
      typeof session.lastActivity === 'string' &&
      typeof session.version === 'string'
    );
  }
}