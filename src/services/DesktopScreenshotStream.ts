/**
 * Desktop Screenshot Streaming Service
 * 
 * Provides optimized desktop screenshot streaming via WebRTC with adaptive quality,
 * change detection, and intelligent caching for computer use applications.
 */

import { WebRTCConnectionManager } from './WebRTCConnectionManager';

export interface ScreenshotFrame {
  id: string;
  timestamp: number;
  base64: string;
  width: number;
  height: number;
  format: 'png' | 'jpeg';
  quality: number;
  compressionRatio: number;
  changeRegions?: ChangeRegion[];
}

export interface ChangeRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  changeType: 'added' | 'removed' | 'modified';
  confidence: number;
}

export interface StreamConfig {
  targetFPS: number;
  maxFPS: number;
  adaptiveQuality: boolean;
  changeDetection: boolean;
  compressionLevel: number;
  maxResolution: { width: number; height: number };
  minChangeThreshold: number;
  enableCaching: boolean;
  cacheSize: number;
}

export interface StreamStats {
  framesReceived: number;
  bytesReceived: number;
  averageFPS: number;
  averageLatency: number;
  compressionRatio: number;
  cacheHitRate: number;
  changeDetectionAccuracy: number;
  lastFrameTime: number;
}

export interface StreamQuality {
  resolution: { width: number; height: number };
  fps: number;
  quality: number;
  compressionLevel: number;
  adaptiveEnabled: boolean;
}

export interface DesktopStreamEvents {
  'frame-received': { frame: ScreenshotFrame };
  'quality-changed': { quality: StreamQuality; reason: string };
  'stream-started': { config: StreamConfig };
  'stream-stopped': { reason: string; stats: StreamStats };
  'change-detected': { regions: ChangeRegion[]; frame: ScreenshotFrame };
  'stream-error': { error: string; recoverable: boolean };
  'cache-updated': { cacheSize: number; hitRate: number };
}

export class DesktopScreenshotStream extends EventTarget {
  private connectionManager: WebRTCConnectionManager;
  private isStreaming = false;
  private streamInterval: NodeJS.Timeout | null = null;
  private frameCache = new Map<string, ScreenshotFrame>();
  private previousFrame: ScreenshotFrame | null = null;
  private config: StreamConfig;
  private stats: StreamStats;
  private qualityController: QualityController;
  private changeDetector: ChangeDetector;

  constructor(
    connectionManager: WebRTCConnectionManager,
    config: Partial<StreamConfig> = {}
  ) {
    super();
    
    this.connectionManager = connectionManager;
    this.config = {
      targetFPS: 10,
      maxFPS: 30,
      adaptiveQuality: true,
      changeDetection: true,
      compressionLevel: 80,
      maxResolution: { width: 1920, height: 1080 },
      minChangeThreshold: 0.05,
      enableCaching: true,
      cacheSize: 10,
      ...config
    };

    this.initializeStats();
    this.qualityController = new QualityController(this.config);
    this.changeDetector = new ChangeDetector(this.config);
    
    this.setupConnectionManagerListeners();
  }

  /**
   * Start the screenshot stream
   */
  async startStream(): Promise<void> {
    if (this.isStreaming) {
      console.warn('⚠️ Stream already running');
      return;
    }

    if (!this.connectionManager.hasActiveConnections()) {
      throw new Error('No active WebRTC connections available');
    }

    console.log('🎥 Starting desktop screenshot stream...');
    this.isStreaming = true;
    this.initializeStats();
    
    // Calculate frame interval
    const frameInterval = Math.max(1000 / this.config.targetFPS, 1000 / this.config.maxFPS);
    
    this.streamInterval = setInterval(() => {
      this.captureFrame().catch(error => {
        console.error('❌ Frame capture error:', error);
        this.dispatchTypedEvent('stream-error', { 
          error: error.message, 
          recoverable: true 
        });
      });
    }, frameInterval);

    this.dispatchTypedEvent('stream-started', { config: this.config });
    console.log(`✅ Screenshot stream started at ${this.config.targetFPS} FPS`);
  }

  /**
   * Stop the screenshot stream
   */
  async stopStream(reason: string = 'Manual stop'): Promise<void> {
    if (!this.isStreaming) {
      console.warn('⚠️ Stream not running');
      return;
    }

    console.log(`🛑 Stopping screenshot stream: ${reason}`);
    this.isStreaming = false;
    
    if (this.streamInterval) {
      clearInterval(this.streamInterval);
      this.streamInterval = null;
    }

    this.dispatchTypedEvent('stream-stopped', { reason, stats: this.getStats() });
    console.log('✅ Screenshot stream stopped');
  }

  /**
   * Capture a single frame
   */
  async captureFrame(): Promise<ScreenshotFrame> {
    const startTime = Date.now();
    
    try {
      // Get screenshot from connection manager
      const screenshot = await this.connectionManager.takeScreenshot();
      
      // Create frame object
      let frame: ScreenshotFrame = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        base64: screenshot.base64,
        width: screenshot.width,
        height: screenshot.height,
        format: screenshot.format as 'png' | 'jpeg',
        quality: this.qualityController.getCurrentQuality(),
        compressionRatio: 1.0 // Will be calculated
      };

      // Apply quality optimization
      if (this.config.adaptiveQuality) {
        frame = await this.qualityController.optimizeFrame(frame, this.stats);
      }

      // Detect changes if enabled
      if (this.config.changeDetection && this.previousFrame) {
        frame.changeRegions = await this.changeDetector.detectChanges(this.previousFrame, frame);
        
        if (frame.changeRegions.length > 0) {
          this.dispatchTypedEvent('change-detected', { regions: frame.changeRegions, frame });
        }
      }

      // Update cache
      if (this.config.enableCaching) {
        this.updateFrameCache(frame);
      }

      // Update stats
      this.updateStats(frame, Date.now() - startTime);
      
      // Store as previous frame
      this.previousFrame = frame;
      
      // Dispatch frame event
      this.dispatchTypedEvent('frame-received', { frame });
      
      return frame;
      
    } catch (error) {
      console.error('❌ Failed to capture frame:', error);
      throw error;
    }
  }

  /**
   * Get a cached frame by ID
   */
  getCachedFrame(frameId: string): ScreenshotFrame | undefined {
    return this.frameCache.get(frameId);
  }

  /**
   * Get current stream statistics
   */
  getStats(): StreamStats {
    return { ...this.stats };
  }

  /**
   * Get current stream quality settings
   */
  getCurrentQuality(): StreamQuality {
    return this.qualityController.getCurrentQualitySettings();
  }

  /**
   * Update stream configuration
   */
  updateConfig(updates: Partial<StreamConfig>): void {
    const oldFPS = this.config.targetFPS;
    this.config = { ...this.config, ...updates };
    
    // Update quality controller
    this.qualityController.updateConfig(this.config);
    this.changeDetector.updateConfig(this.config);
    
    // Restart stream if FPS changed and streaming
    if (updates.targetFPS && updates.targetFPS !== oldFPS && this.isStreaming) {
      console.log(`🔄 Restarting stream with new FPS: ${updates.targetFPS}`);
      this.stopStream('Configuration change').then(() => this.startStream());
    }
    
    console.log('⚙️ Stream configuration updated:', updates);
  }

  /**
   * Force quality change
   */
  setQuality(quality: Partial<StreamQuality>): void {
    this.qualityController.setQuality(quality);
    this.dispatchTypedEvent('quality-changed', { 
      quality: this.qualityController.getCurrentQualitySettings(),
      reason: 'Manual override'
    });
  }

  /**
   * Check if stream is currently running
   */
  isStreamActive(): boolean {
    return this.isStreaming;
  }

  /**
   * Get recent frames from cache
   */
  getRecentFrames(count: number = 5): ScreenshotFrame[] {
    const frames = Array.from(this.frameCache.values())
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, count);
    
    return frames;
  }

  /**
   * Clear frame cache
   */
  clearCache(): void {
    this.frameCache.clear();
    console.log('🗑️ Frame cache cleared');
  }

  /**
   * Initialize statistics
   */
  private initializeStats(): void {
    this.stats = {
      framesReceived: 0,
      bytesReceived: 0,
      averageFPS: 0,
      averageLatency: 0,
      compressionRatio: 1.0,
      cacheHitRate: 0,
      changeDetectionAccuracy: 0,
      lastFrameTime: 0
    };
  }

  /**
   * Update frame cache
   */
  private updateFrameCache(frame: ScreenshotFrame): void {
    // Add new frame
    this.frameCache.set(frame.id, frame);
    
    // Remove oldest frames if cache is full
    if (this.frameCache.size > this.config.cacheSize) {
      const oldestFrame = Array.from(this.frameCache.entries())
        .sort(([, a], [, b]) => a.timestamp - b.timestamp)[0];
      
      this.frameCache.delete(oldestFrame[0]);
    }
    
    // Calculate cache hit rate (simplified)
    const hitRate = Math.min(this.frameCache.size / this.config.cacheSize, 1.0);
    this.stats.cacheHitRate = hitRate;
    
    this.dispatchTypedEvent('cache-updated', { 
      cacheSize: this.frameCache.size, 
      hitRate 
    });
  }

  /**
   * Update stream statistics
   */
  private updateStats(frame: ScreenshotFrame, latency: number): void {
    this.stats.framesReceived++;
    this.stats.lastFrameTime = frame.timestamp;
    
    // Calculate bytes from base64 (approximate)
    const frameSize = Math.floor((frame.base64.length * 3) / 4);
    this.stats.bytesReceived += frameSize;
    
    // Update average latency
    this.stats.averageLatency = this.stats.averageLatency === 0 
      ? latency 
      : (this.stats.averageLatency * 0.9) + (latency * 0.1);
    
    // Update average FPS (based on last 10 frames)
    const currentFPS = 1000 / Math.max(latency, 1);
    this.stats.averageFPS = this.stats.averageFPS === 0 
      ? currentFPS 
      : (this.stats.averageFPS * 0.9) + (currentFPS * 0.1);
    
    // Update compression ratio
    this.stats.compressionRatio = frame.compressionRatio;
  }

  /**
   * Setup connection manager event listeners
   */
  private setupConnectionManagerListeners(): void {
    this.connectionManager.addEventListener('all-connections-lost', () => {
      if (this.isStreaming) {
        this.stopStream('All connections lost');
      }
    });

    this.connectionManager.addEventListener('connection-health-update', (event) => {
      if (this.config.adaptiveQuality) {
        this.qualityController.adjustForConnectionHealth(event.detail.health);
      }
    });
  }

  /**
   * Dispatch typed event
   */
  private dispatchTypedEvent<K extends keyof DesktopStreamEvents>(
    type: K,
    detail: DesktopStreamEvents[K]
  ): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /**
   * Add typed event listener
   */
  addEventListener<K extends keyof DesktopStreamEvents>(
    type: K,
    listener: (event: CustomEvent<DesktopStreamEvents[K]>) => void,
    options?: boolean | AddEventListenerOptions
  ): void {
    super.addEventListener(type, listener as EventListener, options);
  }

  /**
   * Remove typed event listener
   */
  removeEventListener<K extends keyof DesktopStreamEvents>(
    type: K,
    listener: (event: CustomEvent<DesktopStreamEvents[K]>) => void,
    options?: boolean | EventListenerOptions
  ): void {
    super.removeEventListener(type, listener as EventListener, options);
  }
}

/**
 * Quality Controller for adaptive streaming
 */
class QualityController {
  private currentQuality = 80;
  private currentResolution: { width: number; height: number };
  private adaptiveEnabled = true;

  constructor(private config: StreamConfig) {
    this.currentResolution = { ...config.maxResolution };
    this.currentQuality = config.compressionLevel;
    this.adaptiveEnabled = config.adaptiveQuality;
  }

  async optimizeFrame(frame: ScreenshotFrame, stats: StreamStats): Promise<ScreenshotFrame> {
    if (!this.adaptiveEnabled) return frame;

    // Adjust quality based on performance
    if (stats.averageLatency > 1000 && this.currentQuality > 50) {
      this.currentQuality = Math.max(50, this.currentQuality - 10);
    } else if (stats.averageLatency < 200 && this.currentQuality < 90) {
      this.currentQuality = Math.min(90, this.currentQuality + 5);
    }

    // Apply quality settings to frame (in real implementation)
    frame.quality = this.currentQuality;
    frame.compressionRatio = this.calculateCompressionRatio(frame);

    return frame;
  }

  getCurrentQuality(): number {
    return this.currentQuality;
  }

  getCurrentQualitySettings(): StreamQuality {
    return {
      resolution: { ...this.currentResolution },
      fps: this.config.targetFPS,
      quality: this.currentQuality,
      compressionLevel: this.config.compressionLevel,
      adaptiveEnabled: this.adaptiveEnabled
    };
  }

  setQuality(quality: Partial<StreamQuality>): void {
    if (quality.quality !== undefined) {
      this.currentQuality = Math.max(1, Math.min(100, quality.quality));
    }
    if (quality.resolution) {
      this.currentResolution = { ...quality.resolution };
    }
    if (quality.adaptiveEnabled !== undefined) {
      this.adaptiveEnabled = quality.adaptiveEnabled;
    }
  }

  updateConfig(config: StreamConfig): void {
    this.config = config;
    this.adaptiveEnabled = config.adaptiveQuality;
  }

  adjustForConnectionHealth(health: any): void {
    if (health.responseTime > 1000 && this.currentQuality > 60) {
      this.currentQuality = Math.max(60, this.currentQuality - 5);
    } else if (health.responseTime < 300 && this.currentQuality < 85) {
      this.currentQuality = Math.min(85, this.currentQuality + 2);
    }
  }

  private calculateCompressionRatio(frame: ScreenshotFrame): number {
    // Mock calculation - in real implementation would compare compressed vs uncompressed size
    const baseSize = frame.width * frame.height * 4; // RGBA
    const compressedSize = (frame.base64.length * 3) / 4;
    return compressedSize / baseSize;
  }
}

/**
 * Change Detector for identifying screen changes
 */
class ChangeDetector {
  constructor(private config: StreamConfig) {}

  async detectChanges(previousFrame: ScreenshotFrame, currentFrame: ScreenshotFrame): Promise<ChangeRegion[]> {
    if (!this.config.changeDetection) return [];

    // Mock change detection - in real implementation would use image processing
    // to compare frames and identify changed regions
    
    const mockChanges: ChangeRegion[] = [];
    
    // Simulate some random changes for demonstration
    if (Math.random() < 0.3) { // 30% chance of change
      mockChanges.push({
        x: Math.floor(Math.random() * currentFrame.width * 0.8),
        y: Math.floor(Math.random() * currentFrame.height * 0.8),
        width: 100 + Math.floor(Math.random() * 200),
        height: 50 + Math.floor(Math.random() * 100),
        changeType: ['added', 'removed', 'modified'][Math.floor(Math.random() * 3)] as any,
        confidence: 0.7 + Math.random() * 0.3
      });
    }

    return mockChanges;
  }

  updateConfig(config: StreamConfig): void {
    this.config = config;
  }
}