/**
 * Desktop Input Automation Service
 * 
 * Provides comprehensive desktop input automation via WebRTC including mouse control,
 * keyboard input, gesture recognition, and intelligent action sequencing.
 */

import { WebRTCConnectionManager } from './WebRTCConnectionManager';

export interface MouseAction {
  type: 'click' | 'double-click' | 'right-click' | 'middle-click' | 'mouse-down' | 'mouse-up' | 'move' | 'drag';
  x: number;
  y: number;
  button?: 'left' | 'right' | 'middle';
  modifiers?: KeyModifier[];
  duration?: number;
  target?: ElementTarget;
}

export interface KeyboardAction {
  type: 'key-press' | 'key-down' | 'key-up' | 'type-text' | 'paste' | 'shortcut';
  key?: string;
  text?: string;
  modifiers?: KeyModifier[];
  repeat?: number;
  delay?: number;
}

export interface ScrollAction {
  type: 'scroll' | 'wheel';
  x: number;
  y: number;
  deltaX: number;
  deltaY: number;
  smooth?: boolean;
}

export interface GestureAction {
  type: 'pinch' | 'zoom' | 'rotate' | 'swipe' | 'tap' | 'long-press';
  centerX: number;
  centerY: number;
  scale?: number;
  angle?: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  fingers?: number;
  duration?: number;
}

export interface CompositeAction {
  id: string;
  name: string;
  description: string;
  actions: (MouseAction | KeyboardAction | ScrollAction | GestureAction | DelayAction)[];
  parallel?: boolean; // Execute actions in parallel or sequence
  retryCount?: number;
  timeout?: number;
}

export interface DelayAction {
  type: 'delay';
  duration: number;
  reason?: string;
}

export interface ElementTarget {
  selector?: string;
  text?: string;
  image?: string; // Base64 image for visual matching
  coordinates?: { x: number; y: number };
  region?: { x: number; y: number; width: number; height: number };
  confidence?: number;
}

export interface ActionResult {
  success: boolean;
  executionTime: number;
  error?: string;
  screenshot?: { base64: string; width: number; height: number };
  detectedElements?: ElementTarget[];
  nextSuggestions?: string[];
}

export interface ActionSequence {
  id: string;
  actions: CompositeAction[];
  currentIndex: number;
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed';
  results: ActionResult[];
  startTime: number;
  endTime?: number;
}

export type KeyModifier = 'ctrl' | 'alt' | 'shift' | 'meta' | 'cmd' | 'super';

export interface AutomationConfig {
  actionTimeout: number;
  retryCount: number;
  delayBetweenActions: number;
  screenshotAfterAction: boolean;
  elementDetectionEnabled: boolean;
  gestureSupport: boolean;
  safetyChecks: boolean;
  coordinateValidation: boolean;
}

export interface AutomationStats {
  totalActions: number;
  successfulActions: number;
  failedActions: number;
  averageExecutionTime: number;
  sequencesCompleted: number;
  elementsDetected: number;
  screenshotsTaken: number;
}

export interface InputAutomationEvents {
  'action-started': { action: MouseAction | KeyboardAction | ScrollAction | GestureAction };
  'action-completed': { action: any; result: ActionResult };
  'action-failed': { action: any; error: string; retryable: boolean };
  'sequence-started': { sequence: ActionSequence };
  'sequence-completed': { sequence: ActionSequence; results: ActionResult[] };
  'sequence-failed': { sequence: ActionSequence; error: string };
  'element-detected': { elements: ElementTarget[]; screenshot: string };
  'safety-violation': { action: any; reason: string };
}

export class DesktopInputAutomation extends EventTarget {
  private connectionManager: WebRTCConnectionManager;
  private config: AutomationConfig;
  private stats: AutomationStats;
  private activeSequences = new Map<string, ActionSequence>();
  private safetyChecker: SafetyChecker;
  private elementDetector: ElementDetector;
  private gestureProcessor: GestureProcessor;

  constructor(
    connectionManager: WebRTCConnectionManager,
    config: Partial<AutomationConfig> = {}
  ) {
    super();
    
    this.connectionManager = connectionManager;
    this.config = {
      actionTimeout: 10000,
      retryCount: 3,
      delayBetweenActions: 100,
      screenshotAfterAction: true,
      elementDetectionEnabled: true,
      gestureSupport: true,
      safetyChecks: true,
      coordinateValidation: true,
      ...config
    };

    this.initializeStats();
    this.safetyChecker = new SafetyChecker(this.config);
    this.elementDetector = new ElementDetector(this.config);
    this.gestureProcessor = new GestureProcessor(this.config);
  }

  /**
   * Execute a mouse action
   */
  async executeMouse(action: MouseAction): Promise<ActionResult> {
    this.dispatchTypedEvent('action-started', { action });
    const startTime = Date.now();

    try {
      // Safety and validation checks
      if (this.config.safetyChecks) {
        const safetyResult = this.safetyChecker.validateMouseAction(action);
        if (!safetyResult.allowed) {
          throw new Error(`Safety violation: ${safetyResult.reason}`);
        }
      }

      // Coordinate validation
      if (this.config.coordinateValidation) {
        await this.validateCoordinates(action.x, action.y);
      }

      let result: ActionResult;

      switch (action.type) {
        case 'click':
          await this.connectionManager.click(action.x, action.y, action.button || 'left');
          result = { success: true, executionTime: Date.now() - startTime };
          break;

        case 'double-click':
          await this.connectionManager.click(action.x, action.y, action.button || 'left');
          await this.delay(50);
          await this.connectionManager.click(action.x, action.y, action.button || 'left');
          result = { success: true, executionTime: Date.now() - startTime };
          break;

        case 'right-click':
          await this.connectionManager.click(action.x, action.y, 'right');
          result = { success: true, executionTime: Date.now() - startTime };
          break;

        case 'move':
          await this.connectionManager.moveMouse(action.x, action.y);
          result = { success: true, executionTime: Date.now() - startTime };
          break;

        case 'drag':
          if (!action.target?.coordinates) {
            throw new Error('Drag action requires target coordinates');
          }
          await this.connectionManager.drag(
            action.x, action.y,
            action.target.coordinates.x, action.target.coordinates.y
          );
          result = { success: true, executionTime: Date.now() - startTime };
          break;

        default:
          throw new Error(`Unsupported mouse action: ${action.type}`);
      }

      // Take screenshot if configured
      if (this.config.screenshotAfterAction) {
        const screenshot = await this.connectionManager.takeScreenshot();
        result.screenshot = screenshot;

        // Detect elements if enabled
        if (this.config.elementDetectionEnabled) {
          result.detectedElements = await this.elementDetector.detectElements(screenshot);
          this.dispatchTypedEvent('element-detected', {
            elements: result.detectedElements,
            screenshot: screenshot.base64
          });
        }
      }

      this.updateStats(true, result.executionTime);
      this.dispatchTypedEvent('action-completed', { action, result });

      return result;

    } catch (error) {
      const result: ActionResult = {
        success: false,
        executionTime: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      };

      this.updateStats(false, result.executionTime);
      this.dispatchTypedEvent('action-failed', {
        action,
        error: result.error!,
        retryable: this.isRetryableError(error)
      });

      throw error;
    }
  }

  /**
   * Execute a keyboard action
   */
  async executeKeyboard(action: KeyboardAction): Promise<ActionResult> {
    this.dispatchTypedEvent('action-started', { action });
    const startTime = Date.now();

    try {
      // Safety checks
      if (this.config.safetyChecks) {
        const safetyResult = this.safetyChecker.validateKeyboardAction(action);
        if (!safetyResult.allowed) {
          throw new Error(`Safety violation: ${safetyResult.reason}`);
        }
      }

      let result: ActionResult;

      switch (action.type) {
        case 'type-text':
          if (!action.text) throw new Error('Text is required for type-text action');
          await this.connectionManager.type(action.text);
          result = { success: true, executionTime: Date.now() - startTime };
          break;

        case 'key-press':
          if (!action.key) throw new Error('Key is required for key-press action');
          await this.connectionManager.pressKey(action.key, action.modifiers || []);
          result = { success: true, executionTime: Date.now() - startTime };
          break;

        case 'shortcut':
          if (!action.key || !action.modifiers) {
            throw new Error('Key and modifiers are required for shortcut action');
          }
          await this.connectionManager.pressKey(action.key, action.modifiers);
          result = { success: true, executionTime: Date.now() - startTime };
          break;

        default:
          throw new Error(`Unsupported keyboard action: ${action.type}`);
      }

      // Add delay if specified
      if (action.delay) {
        await this.delay(action.delay);
      }

      this.updateStats(true, result.executionTime);
      this.dispatchTypedEvent('action-completed', { action, result });

      return result;

    } catch (error) {
      const result: ActionResult = {
        success: false,
        executionTime: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      };

      this.updateStats(false, result.executionTime);
      this.dispatchTypedEvent('action-failed', {
        action,
        error: result.error!,
        retryable: this.isRetryableError(error)
      });

      throw error;
    }
  }

  /**
   * Execute a scroll action
   */
  async executeScroll(action: ScrollAction): Promise<ActionResult> {
    this.dispatchTypedEvent('action-started', { action });
    const startTime = Date.now();

    try {
      await this.connectionManager.scroll(action.x, action.y, action.deltaX, action.deltaY);
      
      const result: ActionResult = {
        success: true,
        executionTime: Date.now() - startTime
      };

      this.updateStats(true, result.executionTime);
      this.dispatchTypedEvent('action-completed', { action, result });

      return result;

    } catch (error) {
      const result: ActionResult = {
        success: false,
        executionTime: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      };

      this.updateStats(false, result.executionTime);
      throw error;
    }
  }

  /**
   * Execute a gesture action
   */
  async executeGesture(action: GestureAction): Promise<ActionResult> {
    if (!this.config.gestureSupport) {
      throw new Error('Gesture support is disabled');
    }

    this.dispatchTypedEvent('action-started', { action });
    const startTime = Date.now();

    try {
      const gestureCommands = this.gestureProcessor.processGesture(action);
      
      for (const command of gestureCommands) {
        switch (command.type) {
          case 'click':
            await this.connectionManager.click(command.x!, command.y!, command.button);
            break;
          case 'drag':
            await this.connectionManager.drag(command.x!, command.y!, command.targetX!, command.targetY!);
            break;
          case 'scroll':
            await this.connectionManager.scroll(command.x!, command.y!, command.deltaX!, command.deltaY!);
            break;
        }
        
        if (command.delay) {
          await this.delay(command.delay);
        }
      }

      const result: ActionResult = {
        success: true,
        executionTime: Date.now() - startTime
      };

      this.updateStats(true, result.executionTime);
      this.dispatchTypedEvent('action-completed', { action, result });

      return result;

    } catch (error) {
      const result: ActionResult = {
        success: false,
        executionTime: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      };

      this.updateStats(false, result.executionTime);
      throw error;
    }
  }

  /**
   * Execute a composite action
   */
  async executeComposite(action: CompositeAction): Promise<ActionResult[]> {
    const results: ActionResult[] = [];

    try {
      if (action.parallel) {
        // Execute actions in parallel
        const promises = action.actions.map(subAction => this.executeAction(subAction));
        const parallelResults = await Promise.allSettled(promises);
        
        for (const promiseResult of parallelResults) {
          if (promiseResult.status === 'fulfilled') {
            results.push(promiseResult.value);
          } else {
            results.push({
              success: false,
              executionTime: 0,
              error: promiseResult.reason.message
            });
          }
        }
      } else {
        // Execute actions sequentially
        for (const subAction of action.actions) {
          const result = await this.executeAction(subAction);
          results.push(result);
          
          // Stop on failure unless retries are configured
          if (!result.success && !action.retryCount) {
            break;
          }
          
          // Add delay between actions
          if (this.config.delayBetweenActions > 0) {
            await this.delay(this.config.delayBetweenActions);
          }
        }
      }

      return results;

    } catch (error) {
      throw new Error(`Composite action failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Execute an action sequence
   */
  async executeSequence(sequence: ActionSequence): Promise<ActionResult[]> {
    this.activeSequences.set(sequence.id, sequence);
    sequence.status = 'running';
    sequence.startTime = Date.now();
    
    this.dispatchTypedEvent('sequence-started', { sequence });

    try {
      const allResults: ActionResult[] = [];

      for (let i = 0; i < sequence.actions.length; i++) {
        sequence.currentIndex = i;
        const action = sequence.actions[i];
        
        const results = await this.executeComposite(action);
        allResults.push(...results);
        sequence.results.push(...results);
        
        // Check if sequence should continue
        const hasFailures = results.some(r => !r.success);
        if (hasFailures && !action.retryCount) {
          throw new Error(`Sequence failed at action ${i}: ${action.name}`);
        }
      }

      sequence.status = 'completed';
      sequence.endTime = Date.now();
      
      this.stats.sequencesCompleted++;
      this.dispatchTypedEvent('sequence-completed', { sequence, results: allResults });
      
      return allResults;

    } catch (error) {
      sequence.status = 'failed';
      sequence.endTime = Date.now();
      
      this.dispatchTypedEvent('sequence-failed', {
        sequence,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      
      throw error;
    } finally {
      this.activeSequences.delete(sequence.id);
    }
  }

  /**
   * Get automation statistics
   */
  getStats(): AutomationStats {
    return { ...this.stats };
  }

  /**
   * Get active sequences
   */
  getActiveSequences(): ActionSequence[] {
    return Array.from(this.activeSequences.values());
  }

  /**
   * Cancel a running sequence
   */
  cancelSequence(sequenceId: string): boolean {
    const sequence = this.activeSequences.get(sequenceId);
    if (sequence) {
      sequence.status = 'failed';
      sequence.endTime = Date.now();
      this.activeSequences.delete(sequenceId);
      return true;
    }
    return false;
  }

  /**
   * Update configuration
   */
  updateConfig(updates: Partial<AutomationConfig>): void {
    this.config = { ...this.config, ...updates };
    this.safetyChecker.updateConfig(this.config);
    this.elementDetector.updateConfig(this.config);
    this.gestureProcessor.updateConfig(this.config);
  }

  /**
   * Execute any action type
   */
  private async executeAction(action: any): Promise<ActionResult> {
    if ('type' in action) {
      switch (action.type) {
        case 'delay':
          await this.delay(action.duration);
          return { success: true, executionTime: action.duration };
        default:
          // Determine action category and execute
          if (['click', 'double-click', 'right-click', 'move', 'drag'].includes(action.type)) {
            return this.executeMouse(action as MouseAction);
          } else if (['key-press', 'type-text', 'shortcut'].includes(action.type)) {
            return this.executeKeyboard(action as KeyboardAction);
          } else if (['scroll', 'wheel'].includes(action.type)) {
            return this.executeScroll(action as ScrollAction);
          } else if (['pinch', 'zoom', 'rotate', 'swipe'].includes(action.type)) {
            return this.executeGesture(action as GestureAction);
          }
      }
    }
    
    throw new Error(`Unknown action type: ${JSON.stringify(action)}`);
  }

  /**
   * Validate coordinates are within screen bounds
   */
  private async validateCoordinates(x: number, y: number): Promise<void> {
    try {
      const screenshot = await this.connectionManager.takeScreenshot();
      if (x < 0 || x >= screenshot.width || y < 0 || y >= screenshot.height) {
        throw new Error(`Coordinates (${x}, ${y}) are outside screen bounds (${screenshot.width}x${screenshot.height})`);
      }
    } catch (error) {
      // If we can't get screen bounds, allow the action to proceed
      console.warn('Could not validate coordinates:', error);
    }
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: any): boolean {
    const retryableErrors = [
      'timeout',
      'connection',
      'network',
      'temporary'
    ];
    
    const errorMessage = error instanceof Error ? error.message.toLowerCase() : '';
    return retryableErrors.some(keyword => errorMessage.includes(keyword));
  }

  /**
   * Initialize statistics
   */
  private initializeStats(): void {
    this.stats = {
      totalActions: 0,
      successfulActions: 0,
      failedActions: 0,
      averageExecutionTime: 0,
      sequencesCompleted: 0,
      elementsDetected: 0,
      screenshotsTaken: 0
    };
  }

  /**
   * Update statistics
   */
  private updateStats(success: boolean, executionTime: number): void {
    this.stats.totalActions++;
    if (success) {
      this.stats.successfulActions++;
    } else {
      this.stats.failedActions++;
    }
    
    // Update average execution time
    this.stats.averageExecutionTime = this.stats.averageExecutionTime === 0
      ? executionTime
      : (this.stats.averageExecutionTime * 0.9) + (executionTime * 0.1);
  }

  /**
   * Delay helper
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Dispatch typed event
   */
  private dispatchTypedEvent<K extends keyof InputAutomationEvents>(
    type: K,
    detail: InputAutomationEvents[K]
  ): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /**
   * Add typed event listener
   */
  addEventListener<K extends keyof InputAutomationEvents>(
    type: K,
    listener: (event: CustomEvent<InputAutomationEvents[K]>) => void,
    options?: boolean | AddEventListenerOptions
  ): void {
    super.addEventListener(type, listener as EventListener, options);
  }
}

/**
 * Safety Checker for validating actions
 */
class SafetyChecker {
  constructor(private config: AutomationConfig) {}

  validateMouseAction(action: MouseAction): { allowed: boolean; reason?: string } {
    if (!this.config.safetyChecks) return { allowed: true };
    
    // Add safety rules here
    return { allowed: true };
  }

  validateKeyboardAction(action: KeyboardAction): { allowed: boolean; reason?: string } {
    if (!this.config.safetyChecks) return { allowed: true };
    
    // Prevent dangerous key combinations
    const dangerousKeys = ['alt+f4', 'ctrl+alt+del', 'cmd+q'];
    const shortcut = action.modifiers?.join('+') + '+' + action.key;
    
    if (dangerousKeys.includes(shortcut?.toLowerCase())) {
      return { allowed: false, reason: 'Dangerous key combination blocked' };
    }
    
    return { allowed: true };
  }

  updateConfig(config: AutomationConfig): void {
    this.config = config;
  }
}

/**
 * Element Detector for identifying UI elements
 */
class ElementDetector {
  constructor(private config: AutomationConfig) {}

  async detectElements(screenshot: { base64: string; width: number; height: number }): Promise<ElementTarget[]> {
    if (!this.config.elementDetectionEnabled) return [];
    
    // Mock element detection - in real implementation would use computer vision
    return [
      {
        coordinates: { x: 100, y: 100 },
        region: { x: 50, y: 50, width: 100, height: 50 },
        confidence: 0.9,
        text: 'Button'
      }
    ];
  }

  updateConfig(config: AutomationConfig): void {
    this.config = config;
  }
}

/**
 * Gesture Processor for converting gestures to basic actions
 */
class GestureProcessor {
  constructor(private config: AutomationConfig) {}

  processGesture(gesture: GestureAction): Array<{
    type: string;
    x?: number;
    y?: number;
    targetX?: number;
    targetY?: number;
    button?: string;
    deltaX?: number;
    deltaY?: number;
    delay?: number;
  }> {
    const commands: any[] = [];
    
    switch (gesture.type) {
      case 'tap':
        commands.push({
          type: 'click',
          x: gesture.centerX,
          y: gesture.centerY,
          button: 'left'
        });
        break;
        
      case 'swipe':
        const distance = 100;
        let targetX = gesture.centerX;
        let targetY = gesture.centerY;
        
        switch (gesture.direction) {
          case 'up': targetY -= distance; break;
          case 'down': targetY += distance; break;
          case 'left': targetX -= distance; break;
          case 'right': targetX += distance; break;
        }
        
        commands.push({
          type: 'drag',
          x: gesture.centerX,
          y: gesture.centerY,
          targetX,
          targetY
        });
        break;
        
      case 'pinch':
      case 'zoom':
        // Convert to scroll for zoom simulation
        commands.push({
          type: 'scroll',
          x: gesture.centerX,
          y: gesture.centerY,
          deltaX: 0,
          deltaY: gesture.scale && gesture.scale > 1 ? 120 : -120
        });
        break;
    }
    
    return commands;
  }

  updateConfig(config: AutomationConfig): void {
    this.config = config;
  }
}