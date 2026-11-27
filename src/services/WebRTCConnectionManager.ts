/**
 * WebRTC Connection Manager
 * 
 * High-level manager for WebRTC connections to desktop applications.
 * Handles connection pooling, failover, load balancing, and connection health monitoring.
 */

import { WebRTCDesktopConnection, ConnectionStatus, DesktopCommand, DesktopResponse } from './WebRTCDesktopConnection';

export interface ConnectionConfig {
  signalingServerUrl: string;
  desktopAppId: string;
  maxConnections: number;
  connectionTimeout: number;
  healthCheckInterval: number;
  autoReconnect: boolean;
}

export interface ConnectionHealth {
  connectionId: string;
  status: ConnectionStatus;
  responseTime: number;
  errorCount: number;
  lastError?: string;
  uptime: number;
  commandsProcessed: number;
}

export interface LoadBalancingStrategy {
  type: 'round-robin' | 'least-latency' | 'least-loaded' | 'failover';
  fallbackStrategy?: LoadBalancingStrategy;
}

export interface WebRTCManagerEvents {
  'connection-added': { connectionId: string; connection: WebRTCDesktopConnection };
  'connection-removed': { connectionId: string; reason: string };
  'connection-health-update': { connectionId: string; health: ConnectionHealth };
  'all-connections-lost': { reason: string };
  'primary-connection-changed': { previousId?: string; newId: string };
}

export class WebRTCConnectionManager extends EventTarget {
  private connections = new Map<string, WebRTCDesktopConnection>();
  private connectionHealth = new Map<string, ConnectionHealth>();
  private config: ConnectionConfig;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private primaryConnectionId: string | null = null;
  private loadBalancingStrategy: LoadBalancingStrategy = { type: 'least-latency' };
  private commandCounter = 0;

  constructor(config: Partial<ConnectionConfig> = {}) {
    super();
    
    this.config = {
      signalingServerUrl: 'ws://localhost:8765',
      desktopAppId: 'computer-use-desktop-app',
      maxConnections: 3,
      connectionTimeout: 15000,
      healthCheckInterval: 10000,
      autoReconnect: true,
      ...config
    };

    this.startHealthMonitoring();
  }

  /**
   * Initialize and establish connections to desktop applications
   */
  async initialize(): Promise<void> {
    console.log('🔗 Initializing WebRTC Connection Manager...');
    
    try {
      // Create primary connection
      await this.createConnection('primary');
      
      // Create backup connections if configured
      if (this.config.maxConnections > 1) {
        for (let i = 1; i < this.config.maxConnections; i++) {
          this.createConnection(`backup-${i}`).catch(error => {
            console.warn(`⚠️ Failed to create backup connection ${i}:`, error);
          });
        }
      }
      
      console.log('✅ WebRTC Connection Manager initialized');
    } catch (error) {
      console.error('❌ Failed to initialize WebRTC Connection Manager:', error);
      throw error;
    }
  }

  /**
   * Create a new WebRTC connection
   */
  async createConnection(connectionId: string): Promise<WebRTCDesktopConnection> {
    if (this.connections.has(connectionId)) {
      throw new Error(`Connection ${connectionId} already exists`);
    }

    console.log(`🔗 Creating connection: ${connectionId}`);
    
    const connection = new WebRTCDesktopConnection(
      this.config.signalingServerUrl,
      this.config.desktopAppId
    );

    // Set up event listeners
    this.setupConnectionEventListeners(connectionId, connection);
    
    // Store connection and initialize health tracking
    this.connections.set(connectionId, connection);
    this.initializeConnectionHealth(connectionId);
    
    try {
      // Connect with timeout
      await Promise.race([
        connection.connect(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Connection timeout')), this.config.connectionTimeout)
        )
      ]);
      
      // Set as primary if none exists
      if (!this.primaryConnectionId) {
        this.setPrimaryConnection(connectionId);
      }
      
      this.dispatchTypedEvent('connection-added', { connectionId, connection });
      console.log(`✅ Connection established: ${connectionId}`);
      
      return connection;
    } catch (error) {
      console.error(`❌ Failed to establish connection ${connectionId}:`, error);
      this.removeConnection(connectionId, `Connection failed: ${error}`);
      throw error;
    }
  }

  /**
   * Remove and cleanup a connection
   */
  async removeConnection(connectionId: string, reason: string = 'Manual removal'): Promise<void> {
    const connection = this.connections.get(connectionId);
    if (!connection) return;

    console.log(`🔌 Removing connection: ${connectionId} (${reason})`);
    
    try {
      await connection.disconnect();
    } catch (error) {
      console.warn(`⚠️ Error disconnecting ${connectionId}:`, error);
    }
    
    this.connections.delete(connectionId);
    this.connectionHealth.delete(connectionId);
    
    // Handle primary connection removal
    if (this.primaryConnectionId === connectionId) {
      this.primaryConnectionId = null;
      this.selectNewPrimaryConnection();
    }
    
    this.dispatchTypedEvent('connection-removed', { connectionId, reason });
    
    // Check if all connections are lost
    if (this.connections.size === 0) {
      this.dispatchTypedEvent('all-connections-lost', { reason: 'No connections available' });
      
      if (this.config.autoReconnect) {
        setTimeout(() => this.attemptAutoReconnect(), 2000);
      }
    }
  }

  /**
   * Execute a command using load balancing
   */
  async executeCommand<T = any>(command: Omit<DesktopCommand, 'id' | 'timestamp'>): Promise<T> {
    const connection = this.selectConnection();
    if (!connection.connection) {
      throw new Error('No available connections');
    }

    const startTime = Date.now();
    
    try {
      const result = await connection.connection.sendCommand<T>(command);
      
      // Update health metrics
      this.updateConnectionHealth(connection.id, {
        responseTime: Date.now() - startTime,
        commandsProcessed: this.connectionHealth.get(connection.id)!.commandsProcessed + 1
      });
      
      return result;
    } catch (error) {
      // Update error metrics
      const health = this.connectionHealth.get(connection.id)!;
      this.updateConnectionHealth(connection.id, {
        errorCount: health.errorCount + 1,
        lastError: error instanceof Error ? error.message : 'Unknown error'
      });
      
      // Try failover if available
      if (this.connections.size > 1) {
        console.warn(`⚠️ Command failed on ${connection.id}, trying failover...`);
        return this.executeCommandWithFailover(command, [connection.id]);
      }
      
      throw error;
    }
  }

  /**
   * Take screenshot using best available connection
   */
  async takeScreenshot(): Promise<{ base64: string; width: number; height: number; format: string }> {
    return this.executeCommand({ type: 'screenshot' });
  }

  /**
   * Click at coordinates
   */
  async click(x: number, y: number, button: 'left' | 'right' | 'middle' = 'left'): Promise<void> {
    return this.executeCommand({
      type: 'click',
      payload: { x, y, button }
    });
  }

  /**
   * Type text
   */
  async type(text: string): Promise<void> {
    return this.executeCommand({
      type: 'type',
      payload: { text }
    });
  }

  /**
   * Press key with modifiers
   */
  async pressKey(key: string, modifiers: string[] = []): Promise<void> {
    return this.executeCommand({
      type: 'key',
      payload: { key, modifiers }
    });
  }

  /**
   * Move mouse
   */
  async moveMouse(x: number, y: number): Promise<void> {
    return this.executeCommand({
      type: 'mouse-move',
      payload: { x, y }
    });
  }

  /**
   * Drag operation
   */
  async drag(fromX: number, fromY: number, toX: number, toY: number): Promise<void> {
    return this.executeCommand({
      type: 'drag',
      payload: { x: fromX, y: fromY, deltaX: toX - fromX, deltaY: toY - fromY }
    });
  }

  /**
   * Scroll operation
   */
  async scroll(x: number, y: number, deltaX: number, deltaY: number): Promise<void> {
    return this.executeCommand({
      type: 'scroll',
      payload: { x, y, deltaX, deltaY }
    });
  }

  /**
   * Get all connection health information
   */
  getConnectionHealth(): ConnectionHealth[] {
    return Array.from(this.connectionHealth.values());
  }

  /**
   * Get specific connection health
   */
  getConnectionHealthById(connectionId: string): ConnectionHealth | undefined {
    return this.connectionHealth.get(connectionId);
  }

  /**
   * Check if manager has any active connections
   */
  hasActiveConnections(): boolean {
    return Array.from(this.connections.values()).some(conn => conn.isConnected());
  }

  /**
   * Get primary connection ID
   */
  getPrimaryConnectionId(): string | null {
    return this.primaryConnectionId;
  }

  /**
   * Set load balancing strategy
   */
  setLoadBalancingStrategy(strategy: LoadBalancingStrategy): void {
    this.loadBalancingStrategy = strategy;
    console.log(`🔄 Load balancing strategy set to: ${strategy.type}`);
  }

  /**
   * Shutdown all connections
   */
  async shutdown(): Promise<void> {
    console.log('🔌 Shutting down WebRTC Connection Manager...');
    
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
    
    const disconnectPromises = Array.from(this.connections.entries()).map(
      ([id, connection]) => this.removeConnection(id, 'Manager shutdown')
    );
    
    await Promise.allSettled(disconnectPromises);
    console.log('✅ WebRTC Connection Manager shutdown complete');
  }

  /**
   * Setup event listeners for a connection
   */
  private setupConnectionEventListeners(connectionId: string, connection: WebRTCDesktopConnection): void {
    connection.addEventListener('connection-state-change', (event) => {
      this.updateConnectionHealth(connectionId, { status: event.detail.status });
      
      // Handle connection failures
      if (!event.detail.status.connected && this.config.autoReconnect) {
        setTimeout(() => this.handleConnectionFailure(connectionId), 1000);
      }
    });

    connection.addEventListener('error', (event) => {
      console.error(`❌ Connection error on ${connectionId}:`, event.detail.error);
      const health = this.connectionHealth.get(connectionId);
      if (health) {
        this.updateConnectionHealth(connectionId, {
          errorCount: health.errorCount + 1,
          lastError: event.detail.error
        });
      }
    });

    connection.addEventListener('heartbeat', (event) => {
      this.updateConnectionHealth(connectionId, { 
        responseTime: event.detail.latency 
      });
    });
  }

  /**
   * Initialize connection health tracking
   */
  private initializeConnectionHealth(connectionId: string): void {
    this.connectionHealth.set(connectionId, {
      connectionId,
      status: {
        connected: false,
        connectionState: 'new',
        dataChannelState: 'connecting',
        lastHeartbeat: 0,
        latency: 0
      },
      responseTime: 0,
      errorCount: 0,
      uptime: Date.now(),
      commandsProcessed: 0
    });
  }

  /**
   * Update connection health metrics
   */
  private updateConnectionHealth(connectionId: string, updates: Partial<ConnectionHealth>): void {
    const currentHealth = this.connectionHealth.get(connectionId);
    if (!currentHealth) return;

    const updatedHealth = { ...currentHealth, ...updates };
    this.connectionHealth.set(connectionId, updatedHealth);
    
    this.dispatchTypedEvent('connection-health-update', { 
      connectionId, 
      health: updatedHealth 
    });
  }

  /**
   * Select connection based on load balancing strategy
   */
  private selectConnection(): { id: string; connection: WebRTCDesktopConnection } {
    const availableConnections = Array.from(this.connections.entries())
      .filter(([_, conn]) => conn.isConnected());
    
    if (availableConnections.length === 0) {
      throw new Error('No available connections');
    }

    let selectedConnection: [string, WebRTCDesktopConnection];

    switch (this.loadBalancingStrategy.type) {
      case 'round-robin':
        selectedConnection = availableConnections[this.commandCounter % availableConnections.length];
        this.commandCounter++;
        break;
        
      case 'least-latency':
        selectedConnection = availableConnections.reduce((best, current) => {
          const currentLatency = this.connectionHealth.get(current[0])?.status.latency || Infinity;
          const bestLatency = this.connectionHealth.get(best[0])?.status.latency || Infinity;
          return currentLatency < bestLatency ? current : best;
        });
        break;
        
      case 'least-loaded':
        selectedConnection = availableConnections.reduce((best, current) => {
          const currentLoad = this.connectionHealth.get(current[0])?.commandsProcessed || 0;
          const bestLoad = this.connectionHealth.get(best[0])?.commandsProcessed || 0;
          return currentLoad < bestLoad ? current : best;
        });
        break;
        
      case 'failover':
      default:
        // Use primary connection if available, otherwise first available
        selectedConnection = this.primaryConnectionId && 
          this.connections.get(this.primaryConnectionId)?.isConnected() ?
          [this.primaryConnectionId, this.connections.get(this.primaryConnectionId)!] :
          availableConnections[0];
    }

    return { id: selectedConnection[0], connection: selectedConnection[1] };
  }

  /**
   * Execute command with failover logic
   */
  private async executeCommandWithFailover<T = any>(
    command: Omit<DesktopCommand, 'id' | 'timestamp'>,
    excludeIds: string[] = []
  ): Promise<T> {
    const availableConnections = Array.from(this.connections.entries())
      .filter(([id, conn]) => conn.isConnected() && !excludeIds.includes(id));
    
    if (availableConnections.length === 0) {
      throw new Error('No failover connections available');
    }

    for (const [id, connection] of availableConnections) {
      try {
        return await connection.sendCommand<T>(command);
      } catch (error) {
        console.warn(`⚠️ Failover attempt failed on ${id}:`, error);
        excludeIds.push(id);
      }
    }
    
    throw new Error('All failover attempts failed');
  }

  /**
   * Handle connection failure
   */
  private async handleConnectionFailure(connectionId: string): Promise<void> {
    console.log(`🔧 Handling connection failure for: ${connectionId}`);
    
    try {
      const connection = this.connections.get(connectionId);
      if (connection && !connection.isConnected()) {
        await connection.connect();
        console.log(`✅ Reconnected: ${connectionId}`);
      }
    } catch (error) {
      console.error(`❌ Reconnection failed for ${connectionId}:`, error);
      await this.removeConnection(connectionId, 'Reconnection failed');
    }
  }

  /**
   * Select new primary connection
   */
  private selectNewPrimaryConnection(): void {
    const availableConnections = Array.from(this.connections.entries())
      .filter(([_, conn]) => conn.isConnected());
    
    if (availableConnections.length > 0) {
      const previousId = this.primaryConnectionId;
      this.primaryConnectionId = availableConnections[0][0];
      console.log(`🔄 Primary connection changed: ${previousId} → ${this.primaryConnectionId}`);
      
      this.dispatchTypedEvent('primary-connection-changed', {
        previousId: previousId || undefined,
        newId: this.primaryConnectionId
      });
    }
  }

  /**
   * Set primary connection
   */
  private setPrimaryConnection(connectionId: string): void {
    const previousId = this.primaryConnectionId;
    this.primaryConnectionId = connectionId;
    
    this.dispatchTypedEvent('primary-connection-changed', {
      previousId: previousId || undefined,
      newId: connectionId
    });
  }

  /**
   * Start health monitoring
   */
  private startHealthMonitoring(): void {
    this.healthCheckInterval = setInterval(() => {
      this.performHealthCheck();
    }, this.config.healthCheckInterval);
  }

  /**
   * Perform health check on all connections
   */
  private performHealthCheck(): void {
    for (const [id, connection] of this.connections) {
      const health = this.connectionHealth.get(id);
      if (!health) continue;

      // Update uptime
      this.updateConnectionHealth(id, {
        uptime: Date.now() - health.uptime
      });

      // Check if connection is stale
      const now = Date.now();
      if (health.status.lastHeartbeat > 0 && (now - health.status.lastHeartbeat) > 30000) {
        console.warn(`⚠️ Connection ${id} appears stale, attempting reconnection...`);
        this.handleConnectionFailure(id);
      }
    }
  }

  /**
   * Attempt auto-reconnection
   */
  private async attemptAutoReconnect(): Promise<void> {
    if (this.connections.size > 0) return; // Some connections still exist
    
    console.log('🔄 Attempting auto-reconnection...');
    
    try {
      await this.createConnection('auto-reconnect-primary');
    } catch (error) {
      console.error('❌ Auto-reconnection failed:', error);
      // Retry after delay
      setTimeout(() => this.attemptAutoReconnect(), 5000);
    }
  }

  /**
   * Dispatch typed event
   */
  private dispatchTypedEvent<K extends keyof WebRTCManagerEvents>(
    type: K,
    detail: WebRTCManagerEvents[K]
  ): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /**
   * Add typed event listener
   */
  addEventListener<K extends keyof WebRTCManagerEvents>(
    type: K,
    listener: (event: CustomEvent<WebRTCManagerEvents[K]>) => void,
    options?: boolean | AddEventListenerOptions
  ): void {
    super.addEventListener(type, listener as EventListener, options);
  }

  /**
   * Remove typed event listener
   */
  removeEventListener<K extends keyof WebRTCManagerEvents>(
    type: K,
    listener: (event: CustomEvent<WebRTCManagerEvents[K]>) => void,
    options?: boolean | EventListenerOptions
  ): void {
    super.removeEventListener(type, listener as EventListener, options);
  }
}