/**
 * WebRTC Data Channel Implementation for Browser-Desktop Communication
 * 
 * This service establishes a WebRTC data channel connection between the browser
 * and a desktop companion app for real-time desktop automation and screenshot streaming.
 */

export interface DesktopCommand {
  id: string;
  type: 'screenshot' | 'click' | 'key' | 'type' | 'drag' | 'scroll' | 'mouse-move';
  timestamp: number;
  payload?: {
    x?: number;
    y?: number;
    text?: string;
    key?: string;
    modifiers?: string[];
    deltaX?: number;
    deltaY?: number;
    button?: 'left' | 'right' | 'middle';
  };
}

export interface DesktopResponse {
  id: string;
  commandId: string;
  type: 'success' | 'error' | 'screenshot' | 'status';
  timestamp: number;
  payload?: {
    screenshot?: {
      base64: string;
      width: number;
      height: number;
      format: 'png' | 'jpeg';
    };
    error?: string;
    status?: string;
    executionTime?: number;
  };
}

export interface ConnectionStatus {
  connected: boolean;
  connectionState: RTCPeerConnectionState;
  dataChannelState: RTCDataChannelState;
  lastHeartbeat: number;
  latency: number;
}

export interface WebRTCDesktopEvents {
  'connection-state-change': { status: ConnectionStatus };
  'screenshot-received': { screenshot: DesktopResponse['payload']['screenshot'] };
  'command-response': { response: DesktopResponse };
  'error': { error: string };
  'heartbeat': { latency: number };
}

export class WebRTCDesktopConnection extends EventTarget {
  private peerConnection: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private signalingSocket: WebSocket | null = null;
  private connectionStatus: ConnectionStatus;
  private pendingCommands = new Map<string, { resolve: Function; reject: Function; timeout: NodeJS.Timeout }>();
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 5;
  private readonly commandTimeout = 30000; // 30 seconds
  private readonly heartbeatInterval_ms = 5000; // 5 seconds

  // WebRTC Configuration
  private readonly rtcConfiguration: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
    iceCandidatePoolSize: 10,
  };

  constructor(
    private signalingServerUrl: string = 'ws://localhost:8765', // Default signaling server
    private desktopAppId: string = 'computer-use-desktop-app'
  ) {
    super();
    
    this.connectionStatus = {
      connected: false,
      connectionState: 'new',
      dataChannelState: 'connecting',
      lastHeartbeat: 0,
      latency: 0
    };
  }

  /**
   * Initialize the WebRTC connection to desktop app
   */
  async connect(): Promise<void> {
    try {
      console.log('🔗 Initializing WebRTC connection to desktop app...');
      
      // Initialize signaling connection
      await this.initializeSignaling();
      
      // Create peer connection
      await this.createPeerConnection();
      
      // Create offer and start negotiation
      await this.createOffer();
      
      console.log('✅ WebRTC connection initialization started');
    } catch (error) {
      console.error('❌ Failed to initialize WebRTC connection:', error);
      throw new Error(`WebRTC connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Disconnect from desktop app
   */
  async disconnect(): Promise<void> {
    console.log('🔌 Disconnecting from desktop app...');
    
    // Stop heartbeat
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    
    // Reject all pending commands
    this.pendingCommands.forEach(({ reject, timeout }) => {
      clearTimeout(timeout);
      reject(new Error('Connection closed'));
    });
    this.pendingCommands.clear();
    
    // Close data channel
    if (this.dataChannel) {
      this.dataChannel.close();
      this.dataChannel = null;
    }
    
    // Close peer connection
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }
    
    // Close signaling socket
    if (this.signalingSocket) {
      this.signalingSocket.close();
      this.signalingSocket = null;
    }
    
    this.updateConnectionStatus({ connected: false, connectionState: 'closed', dataChannelState: 'closed' });
    console.log('✅ Disconnected from desktop app');
  }

  /**
   * Send a command to the desktop app
   */
  async sendCommand<T = any>(command: Omit<DesktopCommand, 'id' | 'timestamp'>): Promise<T> {
    if (!this.isConnected()) {
      throw new Error('Not connected to desktop app');
    }

    const fullCommand: DesktopCommand = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      ...command
    };

    console.log(`📤 Sending command: ${fullCommand.type}`, fullCommand);

    return new Promise((resolve, reject) => {
      // Set up timeout
      const timeout = setTimeout(() => {
        this.pendingCommands.delete(fullCommand.id);
        reject(new Error(`Command timeout: ${fullCommand.type}`));
      }, this.commandTimeout);

      // Store pending command
      this.pendingCommands.set(fullCommand.id, { resolve, reject, timeout });

      // Send command via data channel or signaling (for development)
      try {
        if (this.dataChannel && this.dataChannel.readyState === 'open') {
          // Use WebRTC data channel when available
          this.dataChannel.send(JSON.stringify(fullCommand));
        } else if (this.signalingSocket && this.signalingSocket.readyState === WebSocket.OPEN) {
          // Fall back to signaling server for development/testing
          this.signalingSocket.send(JSON.stringify({
            type: 'desktop-command',
            command: fullCommand
          }));
        } else {
          throw new Error('No connection available (data channel or signaling)');
        }
      } catch (error) {
        this.pendingCommands.delete(fullCommand.id);
        clearTimeout(timeout);
        reject(error);
      }
    });
  }

  /**
   * Take a screenshot of the desktop
   */
  async takeScreenshot(): Promise<{ base64: string; width: number; height: number; format: string }> {
    const response = await this.sendCommand({ type: 'screenshot' });
    return response.payload?.screenshot;
  }

  /**
   * Click at specific coordinates
   */
  async click(x: number, y: number, button: 'left' | 'right' | 'middle' = 'left'): Promise<void> {
    await this.sendCommand({
      type: 'click',
      payload: { x, y, button }
    });
  }

  /**
   * Type text
   */
  async type(text: string): Promise<void> {
    await this.sendCommand({
      type: 'type',
      payload: { text }
    });
  }

  /**
   * Press a key
   */
  async pressKey(key: string, modifiers: string[] = []): Promise<void> {
    await this.sendCommand({
      type: 'key',
      payload: { key, modifiers }
    });
  }

  /**
   * Move mouse to coordinates
   */
  async moveMouse(x: number, y: number): Promise<void> {
    await this.sendCommand({
      type: 'mouse-move',
      payload: { x, y }
    });
  }

  /**
   * Drag from one point to another
   */
  async drag(fromX: number, fromY: number, toX: number, toY: number): Promise<void> {
    await this.sendCommand({
      type: 'drag',
      payload: { x: fromX, y: fromY, deltaX: toX - fromX, deltaY: toY - fromY }
    });
  }

  /**
   * Scroll at coordinates
   */
  async scroll(x: number, y: number, deltaX: number, deltaY: number): Promise<void> {
    await this.sendCommand({
      type: 'scroll',
      payload: { x, y, deltaX, deltaY }
    });
  }

  /**
   * Check if connected to desktop app
   */
  isConnected(): boolean {
    return this.connectionStatus.connected && 
           this.dataChannel?.readyState === 'open';
  }

  /**
   * Get current connection status
   */
  getConnectionStatus(): ConnectionStatus {
    return { ...this.connectionStatus };
  }

  /**
   * Initialize WebSocket signaling connection
   */
  private async initializeSignaling(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.signalingSocket = new WebSocket(this.signalingServerUrl);
      
      this.signalingSocket.onopen = () => {
        console.log('🔗 Signaling server connected');
        // Register with signaling server using updated protocol
        this.signalingSocket!.send(JSON.stringify({
          type: 'register',
          role: 'browser',
          targetApp: this.desktopAppId
        }));
      };
      
      this.signalingSocket.onerror = (error) => {
        console.error('❌ Signaling server error:', error);
        reject(new Error('Failed to connect to signaling server'));
      };
      
      this.signalingSocket.onmessage = (event) => {
        this.handleSignalingMessage(JSON.parse(event.data));
      };
      
      this.signalingSocket.onclose = () => {
        console.log('🔌 Signaling server disconnected');
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
          setTimeout(() => this.attemptReconnect(), 2000 * (this.reconnectAttempts + 1));
        }
      };
      
      // Wait for registration success before resolving
      const messageHandler = (event: MessageEvent) => {
        const data = JSON.parse(event.data);
        if (data.type === 'registration-success') {
          console.log('✅ Successfully registered with signaling server');
          this.signalingSocket!.removeEventListener('message', messageHandler);
          resolve();
        } else if (data.type === 'error') {
          console.error('❌ Registration failed:', data.message);
          this.signalingSocket!.removeEventListener('message', messageHandler);
          reject(new Error(data.message));
        }
      };
      
      this.signalingSocket.addEventListener('message', messageHandler);
    });
  }

  /**
   * Create WebRTC peer connection
   */
  private async createPeerConnection(): Promise<void> {
    this.peerConnection = new RTCPeerConnection(this.rtcConfiguration);
    
    // Handle connection state changes
    this.peerConnection.onconnectionstatechange = () => {
      const state = this.peerConnection!.connectionState;
      console.log(`🔗 Connection state: ${state}`);
      
      this.updateConnectionStatus({ connectionState: state });
      
      if (state === 'connected') {
        this.reconnectAttempts = 0;
        this.startHeartbeat();
      } else if (state === 'failed' || state === 'disconnected') {
        this.attemptReconnect();
      }
    };
    
    // Handle ICE candidates
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.signalingSocket) {
        this.signalingSocket.send(JSON.stringify({
          type: 'ice-candidate',
          candidate: event.candidate
        }));
      }
    };
    
    // Create data channel
    this.createDataChannel();
    
    // Handle incoming data channels
    this.peerConnection.ondatachannel = (event) => {
      this.setupDataChannel(event.channel);
    };
  }

  /**
   * Create data channel for communication
   */
  private createDataChannel(): void {
    if (!this.peerConnection) return;
    
    this.dataChannel = this.peerConnection.createDataChannel('desktop-control', {
      ordered: true,
      maxRetransmits: 3
    });
    
    this.setupDataChannel(this.dataChannel);
  }

  /**
   * Setup data channel event handlers
   */
  private setupDataChannel(channel: RTCDataChannel): void {
    this.dataChannel = channel;
    
    channel.onopen = () => {
      console.log('📡 Data channel opened');
      this.updateConnectionStatus({ 
        connected: true, 
        dataChannelState: channel.readyState as RTCDataChannelState 
      });
    };
    
    channel.onclose = () => {
      console.log('📡 Data channel closed');
      this.updateConnectionStatus({ 
        connected: false, 
        dataChannelState: channel.readyState as RTCDataChannelState 
      });
    };
    
    channel.onerror = (error) => {
      console.error('❌ Data channel error:', error);
      this.dispatchTypedEvent('error', { error: 'Data channel error' });
    };
    
    channel.onmessage = (event) => {
      this.handleDesktopMessage(JSON.parse(event.data));
    };
  }

  /**
   * Create WebRTC offer
   */
  private async createOffer(): Promise<void> {
    if (!this.peerConnection) return;
    
    const offer = await this.peerConnection.createOffer();
    await this.peerConnection.setLocalDescription(offer);
    
    // Send offer via signaling
    if (this.signalingSocket) {
      this.signalingSocket.send(JSON.stringify({
        type: 'offer',
        sdp: offer
      }));
    }
  }

  /**
   * Handle signaling messages
   */
  private async handleSignalingMessage(message: any): Promise<void> {
    switch (message.type) {
      case 'registration-success':
        console.log('✅ Registration confirmed:', message.client_id);
        break;
        
      case 'pairing-success':
        console.log('🤝 Paired with desktop app:', message.paired_with);
        // Start WebRTC negotiation after pairing
        if (this.peerConnection) {
          await this.createOffer();
        }
        break;
        
      case 'answer':
        if (this.peerConnection) {
          await this.peerConnection.setRemoteDescription(new RTCSessionDescription(message.sdp));
        }
        break;
        
      case 'ice-candidate':
        if (this.peerConnection) {
          await this.peerConnection.addIceCandidate(new RTCIceCandidate(message.candidate));
        }
        break;
        
      case 'client-list':
        console.log('👥 Client list update:', {
          browsers: message.browsers?.length || 0,
          desktops: message.desktops?.length || 0,
          pairings: message.pairings?.length || 0
        });
        break;
        
      case 'desktop-response':
        // Handle responses from desktop (simulated data channel)
        this.handleDesktopMessage(message.response);
        break;
        
      case 'heartbeat-ack':
        // Update connection status with heartbeat response
        this.updateConnectionStatus({ lastHeartbeat: Date.now() });
        break;
        
      case 'error':
        console.error('❌ Signaling error:', message.message);
        this.dispatchTypedEvent('error', { error: message.message });
        break;
        
      default:
        console.warn('⚠️ Unknown signaling message:', message);
    }
  }

  /**
   * Handle messages from desktop app
   */
  private handleDesktopMessage(response: DesktopResponse): void {
    console.log(`📥 Received response: ${response.type}`, response);
    
    // Handle heartbeat responses
    if (response.type === 'status' && response.payload?.status === 'heartbeat') {
      const latency = Date.now() - response.timestamp;
      this.updateConnectionStatus({ lastHeartbeat: Date.now(), latency });
      this.dispatchTypedEvent('heartbeat', { latency });
      return;
    }
    
    // Handle screenshot responses
    if (response.type === 'screenshot' && response.payload?.screenshot) {
      this.dispatchTypedEvent('screenshot-received', { screenshot: response.payload.screenshot });
    }
    
    // Resolve pending command
    if (response.commandId && this.pendingCommands.has(response.commandId)) {
      const { resolve, timeout } = this.pendingCommands.get(response.commandId)!;
      clearTimeout(timeout);
      this.pendingCommands.delete(response.commandId);
      
      if (response.type === 'error') {
        // Note: We're resolving instead of rejecting to handle errors gracefully
        resolve({ error: response.payload?.error });
      } else {
        resolve(response);
      }
    }
    
    // Dispatch generic command response event
    this.dispatchTypedEvent('command-response', { response });
  }

  /**
   * Start heartbeat to maintain connection
   */
  private startHeartbeat(): void {
    if (this.heartbeatInterval) return;
    
    this.heartbeatInterval = setInterval(() => {
      if (this.isConnected()) {
        this.sendCommand({ type: 'screenshot' }).catch(console.warn); // Use screenshot as heartbeat
      }
    }, this.heartbeatInterval_ms);
  }

  /**
   * Attempt to reconnect
   */
  private async attemptReconnect(): Promise<void> {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('❌ Max reconnection attempts reached');
      this.dispatchTypedEvent('error', { error: 'Max reconnection attempts reached' });
      return;
    }
    
    this.reconnectAttempts++;
    console.log(`🔄 Attempting reconnection ${this.reconnectAttempts}/${this.maxReconnectAttempts}`);
    
    try {
      await this.disconnect();
      await new Promise(resolve => setTimeout(resolve, 2000 * this.reconnectAttempts));
      await this.connect();
    } catch (error) {
      console.error('❌ Reconnection failed:', error);
      setTimeout(() => this.attemptReconnect(), 5000);
    }
  }

  /**
   * Update connection status and dispatch event
   */
  private updateConnectionStatus(updates: Partial<ConnectionStatus>): void {
    this.connectionStatus = { ...this.connectionStatus, ...updates };
    this.dispatchTypedEvent('connection-state-change', { status: this.connectionStatus });
  }

  /**
   * Dispatch typed event
   */
  private dispatchTypedEvent<K extends keyof WebRTCDesktopEvents>(
    type: K,
    detail: WebRTCDesktopEvents[K]
  ): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /**
   * Add typed event listener
   */
  addEventListener<K extends keyof WebRTCDesktopEvents>(
    type: K,
    listener: (event: CustomEvent<WebRTCDesktopEvents[K]>) => void,
    options?: boolean | AddEventListenerOptions
  ): void {
    super.addEventListener(type, listener as EventListener, options);
  }

  /**
   * Remove typed event listener
   */
  removeEventListener<K extends keyof WebRTCDesktopEvents>(
    type: K,
    listener: (event: CustomEvent<WebRTCDesktopEvents[K]>) => void,
    options?: boolean | EventListenerOptions
  ): void {
    super.removeEventListener(type, listener as EventListener, options);
  }
}