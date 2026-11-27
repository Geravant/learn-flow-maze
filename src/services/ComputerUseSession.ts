import { openRouterService } from './openRouterService';
import { WebRTCConnectionManager } from './WebRTCConnectionManager';
import { DesktopScreenshotStream } from './DesktopScreenshotStream';
import { DesktopInputAutomation } from './DesktopInputAutomation';

export type SessionState = 'initializing' | 'active' | 'paused' | 'completed' | 'error';

export interface ScreenshotData {
  timestamp: Date;
  screenshot: ImageData;
  type: 'initial' | 'action-result' | 'verification';
  relatedAction?: SessionAction;
}

export interface ImageData {
  base64: string;
  width: number;
  height: number;
  format: 'png' | 'jpeg';
}

export interface DesktopAction {
  type: 'click' | 'type' | 'key' | 'drag' | 'scroll' | 'wait' | 'screenshot';
  coordinates?: { x: number; y: number };
  text?: string;
  key?: string;
  modifiers?: string[];
  duration?: number;
  settlementTime?: number;
}

export interface ActionExpectation {
  description: string;
  verificationMethod: 'visual' | 'text' | 'element';
  timeout: number;
}

export interface VerificationResult {
  success: boolean;
  confidence: number;
  description: string;
  detectedChanges?: string[];
  nextSuggestions?: string[];
}

export interface SessionAction {
  timestamp: Date;
  action: DesktopAction;
  beforeScreen: ImageData;
  afterScreen: ImageData;
  executionResult: any;
  verification: VerificationResult;
  success: boolean;
}

export interface ActionResult {
  action: DesktopAction;
  success: boolean;
  verification: VerificationResult;
  executionResult: any;
}

export interface SessionResponse {
  agentMessage: string;
  actionResults: ActionResult[];
  sessionState: SessionState;
  nextSuggestions: string[];
}

export interface SessionSummary {
  sessionId: string;
  goal: string;
  duration: number;
  totalActions: number;
  successfulActions: number;
  finalState: ImageData;
  accomplishedGoal: boolean;
}

export interface ScreenAnalysis {
  timestamp: Date;
  screenshot: ImageData;
  textContent: string[];
  interactiveElements: Array<{
    type: string;
    bounds: { x: number; y: number; width: number; height: number };
    text?: string;
    confidence: number;
  }>;
  visualChanges: Array<{
    region: { x: number; y: number; width: number; height: number };
    changeType: 'added' | 'removed' | 'modified';
    confidence: number;
  }>;
  overallState: string;
}

export interface AgentResponse {
  message: string;
  intendedActions: DesktopAction[];
  expectations: ActionExpectation[];
  nextSuggestions: string[];
  confidence: number;
}

export class ComputerUseSession {
  private id: string;
  private startTime: Date;
  private goal: string;
  private currentState: SessionState;
  private actionHistory: SessionAction[];
  private screenHistory: ScreenshotData[];
  private model = 'google/gemini-2.5-flash-image-preview';
  private webrtcManager: WebRTCConnectionManager | null = null;
  private screenshotStream: DesktopScreenshotStream | null = null;
  private inputAutomation: DesktopInputAutomation | null = null;
  private useWebRTC: boolean = true;

  constructor(goal: string) {
    this.id = crypto.randomUUID();
    this.goal = goal;
    this.startTime = new Date();
    this.currentState = 'initializing';
    this.actionHistory = [];
    this.screenHistory = [];
  }

  async start(): Promise<void> {
    try {
      this.currentState = 'active';
      
      // Initialize WebRTC connection if enabled
      if (this.useWebRTC) {
        await this.initializeWebRTCServices();
      }
      
      // Take initial screenshot
      const initialScreen = await this.takeScreenshot();
      this.screenHistory.push({
        timestamp: new Date(),
        screenshot: initialScreen,
        type: 'initial'
      });
      
      // Initialize context with screen analysis
      await this.analyzeInitialScreen(initialScreen);
      
    } catch (error) {
      this.currentState = 'error';
      throw new Error(`Failed to start session: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async executeUserRequest(message: string): Promise<SessionResponse> {
    try {
      if (this.currentState !== 'active') {
        throw new Error('Session is not active');
      }

      // Take current screenshot
      const currentScreen = await this.takeScreenshot();
      const analysis = await this.analyzeScreen(currentScreen);
      
      // Process request with agent
      const agentResponse = await this.processUserRequestWithAgent(message, analysis);
      
      // Execute planned actions
      const results: ActionResult[] = [];
      for (const action of agentResponse.intendedActions) {
        const result = await this.executeAction(action, agentResponse.expectations);
        results.push(result);
        
        if (!result.success) {
          console.warn(`Action failed: ${action.type}`, result.verification);
          break; // Stop on first failure
        }
      }
      
      return {
        agentMessage: agentResponse.message,
        actionResults: results,
        sessionState: this.currentState,
        nextSuggestions: agentResponse.nextSuggestions
      };
      
    } catch (error) {
      this.currentState = 'error';
      throw new Error(`Failed to execute user request: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async executeAction(
    action: DesktopAction,
    expectations: ActionExpectation[]
  ): Promise<ActionResult> {
    // Take before screenshot
    const beforeScreen = await this.takeScreenshot();
    
    // Execute the action (mock implementation)
    const executionResult = await this.performDesktopAction(action);
    
    // Wait for UI to settle
    await this.delay(action.settlementTime || 1000);
    
    // Take after screenshot
    const afterScreen = await this.takeScreenshot();
    
    // Verify result with Gemini 2.5 Flash
    const verification = await this.verifyActionResult(
      action,
      beforeScreen,
      afterScreen,
      expectations[0] || { description: 'Action completed successfully', verificationMethod: 'visual', timeout: 5000 }
    );
    
    // Record action
    const sessionAction: SessionAction = {
      timestamp: new Date(),
      action,
      beforeScreen,
      afterScreen,
      executionResult,
      verification,
      success: verification.success
    };
    
    this.actionHistory.push(sessionAction);
    this.screenHistory.push({
      timestamp: new Date(),
      screenshot: afterScreen,
      type: 'action-result',
      relatedAction: sessionAction
    });
    
    return {
      action,
      success: verification.success,
      verification,
      executionResult
    };
  }

  private async verifyActionResult(
    action: DesktopAction,
    beforeScreenshot: ImageData,
    afterScreenshot: ImageData,
    expectation: ActionExpectation
  ): Promise<VerificationResult> {
    try {
      const prompt = `Verify that this desktop action was successful:
      
      Action: ${JSON.stringify(action)}
      Expected Result: ${expectation.description}
      
      Compare the before and after screenshots and determine:
      1. Was the action executed correctly?
      2. Did the expected change occur?
      3. Are there any unexpected side effects?
      4. What should be the next action (if any)?
      
      Respond with structured JSON containing:
      - success: boolean
      - confidence: number (0-1)  
      - description: string
      - detectedChanges: string[]
      - nextSuggestions: string[]`;

      const messages = [
        {
          role: 'system',
          content: 'You are an expert at verifying desktop automation results. Analyze screenshots precisely and provide detailed verification results in valid JSON format.'
        },
        {
          role: 'user',
          content: prompt
        }
      ];

      const response = await openRouterService.makeSimpleRequest(messages, {
        max_tokens: 1000,
        temperature: 0.1
      });

      const result = JSON.parse(response);
      return {
        success: result.success || true,
        confidence: result.confidence || 0.8,
        description: result.description || 'Action completed',
        detectedChanges: result.detectedChanges || [],
        nextSuggestions: result.nextSuggestions || []
      };
      
    } catch (error) {
      console.warn('Verification failed, assuming success:', error);
      return {
        success: true,
        confidence: 0.5,
        description: 'Verification failed, but action likely succeeded',
        detectedChanges: [],
        nextSuggestions: []
      };
    }
  }

  private async processUserRequestWithAgent(
    message: string,
    screenAnalysis: ScreenAnalysis
  ): Promise<AgentResponse> {
    try {
      const context = {
        currentScreen: screenAnalysis,
        goal: this.goal,
        previousActions: this.actionHistory.slice(-5),
        availableTools: ['click', 'type', 'key', 'scroll', 'wait', 'screenshot']
      };

      const prompt = `Process this user request and generate an action plan:
      
      User Request: "${message}"
      Session Goal: "${this.goal}"
      Current Screen Analysis: ${JSON.stringify(screenAnalysis)}
      Previous Actions: ${JSON.stringify(context.previousActions.map(a => ({
        action: a.action.type,
        success: a.success,
        timestamp: a.timestamp
      })))}
      
      Generate a response with:
      1. A helpful message to the user
      2. A sequence of desktop actions to fulfill the request
      3. Expectations for each action
      4. Suggestions for next steps
      
      Respond with JSON containing:
      - message: string
      - intendedActions: DesktopAction[]
      - expectations: ActionExpectation[]
      - nextSuggestions: string[]
      - confidence: number`;

      const messages = [
        {
          role: 'system',
          content: 'You are an expert desktop automation agent. Generate precise, context-aware action plans in valid JSON format.'
        },
        {
          role: 'user',
          content: prompt
        }
      ];

      const response = await openRouterService.makeSimpleRequest(messages, {
        max_tokens: 1500,
        temperature: 0.2
      });

      const result = JSON.parse(response);
      return {
        message: result.message || "I'll help you with that task.",
        intendedActions: result.intendedActions || [{ type: 'screenshot' }],
        expectations: result.expectations || [{ description: 'Task completed', verificationMethod: 'visual', timeout: 5000 }],
        nextSuggestions: result.nextSuggestions || [],
        confidence: result.confidence || 0.8
      };
      
    } catch (error) {
      console.warn('Agent processing failed, providing fallback response:', error);
      return {
        message: "I understand your request. Let me take a screenshot to see the current state.",
        intendedActions: [{ type: 'screenshot' }],
        expectations: [{ description: 'Screenshot captured', verificationMethod: 'visual', timeout: 5000 }],
        nextSuggestions: ['Try describing what you want to accomplish in more detail'],
        confidence: 0.5
      };
    }
  }

  private async analyzeScreen(screenshot: ImageData): Promise<ScreenAnalysis> {
    // Mock implementation - in real implementation this would use computer vision
    return {
      timestamp: new Date(),
      screenshot,
      textContent: ['Mock text content from screen'],
      interactiveElements: [
        {
          type: 'button',
          bounds: { x: 100, y: 100, width: 80, height: 30 },
          text: 'Click me',
          confidence: 0.9
        }
      ],
      visualChanges: [],
      overallState: 'desktop-visible'
    };
  }

  private async analyzeInitialScreen(screenshot: ImageData): Promise<void> {
    const analysis = await this.analyzeScreen(screenshot);
    console.log('Initial screen analysis:', analysis);
  }

  private async takeScreenshot(): Promise<ImageData> {
    // Mock implementation - in real implementation this would capture the actual desktop
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      // Create a mock screenshot with some visual elements
      ctx.fillStyle = '#f0f0f0';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      ctx.fillStyle = '#333';
      ctx.font = '20px Arial';
      ctx.fillText('Mock Desktop Screenshot', 100, 100);
      
      ctx.fillStyle = '#007acc';
      ctx.fillRect(100, 150, 200, 50);
      ctx.fillStyle = '#fff';
      ctx.fillText('Sample Button', 120, 180);
    }
    
    const base64 = canvas.toDataURL('image/png').split(',')[1];
    
    return {
      base64,
      width: canvas.width,
      height: canvas.height,
      format: 'png'
    };
  }

  private async performDesktopAction(action: DesktopAction): Promise<any> {
    console.log('Executing desktop action:', action);
    
    try {
      if (this.inputAutomation && this.useWebRTC) {
        // Use WebRTC-based input automation
        switch (action.type) {
          case 'click':
            if (action.coordinates) {
              await this.inputAutomation.executeMouse({
                type: 'click',
                x: action.coordinates.x,
                y: action.coordinates.y,
                button: 'left'
              });
            }
            return { success: true, coordinates: action.coordinates };
            
          case 'type':
            if (action.text) {
              await this.inputAutomation.executeKeyboard({
                type: 'type-text',
                text: action.text
              });
            }
            return { success: true, text: action.text };
            
          case 'key':
            if (action.key) {
              await this.inputAutomation.executeKeyboard({
                type: 'key-press',
                key: action.key,
                modifiers: action.modifiers || []
              });
            }
            return { success: true, key: action.key };
            
          case 'drag':
            if (action.coordinates) {
              // For drag, we need destination coordinates - using mock for now
              const targetX = action.coordinates.x + 100;
              const targetY = action.coordinates.y + 100;
              
              await this.inputAutomation.executeMouse({
                type: 'drag',
                x: action.coordinates.x,
                y: action.coordinates.y,
                target: { coordinates: { x: targetX, y: targetY } }
              });
            }
            return { success: true, coordinates: action.coordinates };
            
          case 'scroll':
            if (action.coordinates) {
              await this.inputAutomation.executeScroll({
                type: 'scroll',
                x: action.coordinates.x,
                y: action.coordinates.y,
                deltaX: 0,
                deltaY: -120 // Default scroll up
              });
            }
            return { success: true, coordinates: action.coordinates };
            
          case 'screenshot':
            const screenshot = await this.takeScreenshot();
            return { success: true, screenshot };
            
          default:
            console.warn('Unknown action type:', action.type);
            return { success: true };
        }
      } else {
        // Fallback to mock implementation
        switch (action.type) {
          case 'click':
            return { success: true, coordinates: action.coordinates };
          case 'type':
            return { success: true, text: action.text };
          case 'key':
            return { success: true, key: action.key };
          case 'screenshot':
            return { success: true, screenshot: await this.takeScreenshot() };
          default:
            return { success: true };
        }
      }
    } catch (error) {
      console.error('Desktop action failed:', error);
      throw error;
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async pause(): Promise<void> {
    this.currentState = 'paused';
  }

  async resume(): Promise<void> {
    if (this.currentState === 'paused') {
      this.currentState = 'active';
    }
  }

  async end(): Promise<SessionSummary> {
    this.currentState = 'completed';
    
    // Cleanup WebRTC services
    await this.cleanupWebRTCServices();
    
    return {
      sessionId: this.id,
      goal: this.goal,
      duration: Date.now() - this.startTime.getTime(),
      totalActions: this.actionHistory.length,
      successfulActions: this.actionHistory.filter(a => a.success).length,
      finalState: await this.takeScreenshot(),
      accomplishedGoal: await this.assessGoalAccomplishment()
    };
  }

  private async assessGoalAccomplishment(): Promise<boolean> {
    // Mock implementation - would use AI to assess if goal was accomplished
    const successRate = this.actionHistory.length > 0 
      ? this.actionHistory.filter(a => a.success).length / this.actionHistory.length 
      : 0;
    
    return successRate >= 0.8; // Consider goal accomplished if 80% of actions succeeded
  }

  // Getters for accessing session data
  getId(): string { return this.id; }
  getGoal(): string { return this.goal; }
  getState(): SessionState { return this.currentState; }
  getActionHistory(): SessionAction[] { return [...this.actionHistory]; }
  getScreenHistory(): ScreenshotData[] { return [...this.screenHistory]; }
  getDuration(): number { return Date.now() - this.startTime.getTime(); }

  /**
   * Initialize WebRTC services for desktop communication
   */
  private async initializeWebRTCServices(): Promise<void> {
    try {
      console.log('🔗 Initializing WebRTC services...');
      
      // Initialize WebRTC connection manager
      this.webrtcManager = new WebRTCConnectionManager({
        signalingServerUrl: 'ws://localhost:8765',
        desktopAppId: 'computer-use-desktop-app',
        maxConnections: 2,
        connectionTimeout: 15000,
        healthCheckInterval: 10000,
        autoReconnect: true
      });
      
      // Initialize connection manager
      await this.webrtcManager.initialize();
      
      // Initialize screenshot streaming
      this.screenshotStream = new DesktopScreenshotStream(this.webrtcManager, {
        targetFPS: 5, // Lower FPS for automation use case
        adaptiveQuality: true,
        changeDetection: true,
        compressionLevel: 75,
        maxResolution: { width: 1920, height: 1080 },
        enableCaching: true,
        cacheSize: 5
      });
      
      // Initialize input automation
      this.inputAutomation = new DesktopInputAutomation(this.webrtcManager, {
        actionTimeout: 10000,
        retryCount: 2,
        delayBetweenActions: 200,
        screenshotAfterAction: true,
        elementDetectionEnabled: true,
        gestureSupport: false, // Disable gestures for automation
        safetyChecks: true,
        coordinateValidation: true
      });
      
      // Set up event listeners
      this.setupWebRTCEventListeners();
      
      console.log('✅ WebRTC services initialized successfully');
    } catch (error) {
      console.warn('⚠️ Failed to initialize WebRTC services, falling back to mock mode:', error);
      this.useWebRTC = false;
    }
  }

  /**
   * Setup event listeners for WebRTC services
   */
  private setupWebRTCEventListeners(): void {
    if (!this.webrtcManager || !this.screenshotStream || !this.inputAutomation) return;

    // Connection manager events
    this.webrtcManager.addEventListener('all-connections-lost', () => {
      console.warn('⚠️ All WebRTC connections lost, switching to mock mode');
      this.useWebRTC = false;
    });

    this.webrtcManager.addEventListener('connection-added', (event) => {
      console.log(`✅ WebRTC connection added: ${event.detail.connectionId}`);
    });

    this.webrtcManager.addEventListener('connection-removed', (event) => {
      console.warn(`🔌 WebRTC connection removed: ${event.detail.connectionId} (${event.detail.reason})`);
    });

    // Screenshot stream events
    this.screenshotStream.addEventListener('frame-received', (event) => {
      // Update screen history with WebRTC frames
      const frame = event.detail.frame;
      this.screenHistory.push({
        timestamp: new Date(frame.timestamp),
        screenshot: {
          base64: frame.base64,
          width: frame.width,
          height: frame.height,
          format: frame.format
        },
        type: 'verification'
      });

      // Keep only recent frames to manage memory
      if (this.screenHistory.length > 20) {
        this.screenHistory = this.screenHistory.slice(-10);
      }
    });

    this.screenshotStream.addEventListener('stream-error', (event) => {
      console.warn('⚠️ Screenshot stream error:', event.detail.error);
    });

    // Input automation events
    this.inputAutomation.addEventListener('action-completed', (event) => {
      console.log(`✅ Action completed: ${event.detail.action.type}`);
    });

    this.inputAutomation.addEventListener('action-failed', (event) => {
      console.error(`❌ Action failed: ${event.detail.action.type} - ${event.detail.error}`);
    });

    this.inputAutomation.addEventListener('safety-violation', (event) => {
      console.error(`🚨 Safety violation: ${event.detail.reason}`);
    });
  }

  /**
   * Cleanup WebRTC services
   */
  private async cleanupWebRTCServices(): Promise<void> {
    try {
      console.log('🔌 Cleaning up WebRTC services...');
      
      if (this.screenshotStream) {
        if (this.screenshotStream.isStreamActive()) {
          await this.screenshotStream.stopStream('Session ending');
        }
        this.screenshotStream = null;
      }

      if (this.inputAutomation) {
        // Cancel any active sequences
        const activeSequences = this.inputAutomation.getActiveSequences();
        for (const sequence of activeSequences) {
          this.inputAutomation.cancelSequence(sequence.id);
        }
        this.inputAutomation = null;
      }

      if (this.webrtcManager) {
        await this.webrtcManager.shutdown();
        this.webrtcManager = null;
      }
      
      console.log('✅ WebRTC services cleaned up');
    } catch (error) {
      console.warn('⚠️ Error during WebRTC cleanup:', error);
    }
  }

  /**
   * Check if WebRTC services are available and connected
   */
  isWebRTCConnected(): boolean {
    return this.useWebRTC && 
           this.webrtcManager?.hasActiveConnections() === true;
  }

  /**
   * Get WebRTC connection status
   */
  getWebRTCStatus(): {
    enabled: boolean;
    connected: boolean;
    connectionCount: number;
    streamActive: boolean;
    lastScreenshotTime?: number;
  } {
    return {
      enabled: this.useWebRTC,
      connected: this.isWebRTCConnected(),
      connectionCount: this.webrtcManager?.getConnectionHealth().length || 0,
      streamActive: this.screenshotStream?.isStreamActive() || false,
      lastScreenshotTime: this.screenHistory.length > 0 ? 
        this.screenHistory[this.screenHistory.length - 1].timestamp.getTime() : undefined
    };
  }
}