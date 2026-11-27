# Computer Use Mode Design Document

## Overview

This document outlines the comprehensive design for adding a computer use mode to the learn-flow-maze system, inspired by the Anthropic computer use demo and incorporating screen analysis best practices from SeeAction. The system will provide a dual-pane interface combining AI agent chat (using the existing card flow system) with real-time desktop demonstration capabilities, using Google's Gemini 2.5 Flash Image Preview model for advanced screen analysis and verification.

## Architecture Analysis

### Anthropic Computer Use Demo Insights

Based on analysis of `/Users/Igor.Gerasimov/IdeaProjects/anthropic-quickstarts/computer-use-demo`:

**Key Components:**
- **Streamlit Interface**: Dual-tab layout with Chat and HTTP Exchange Logs
- **Sampling Loop**: Async agent interaction with tool execution (`loop.py`)
- **Computer Tool**: Screenshot + desktop automation via xdotool (`tools/computer.py`)
- **Tool Collection**: Modular tool system with bash, edit, and computer tools
- **WebRTC-free Approach**: Direct desktop access without browser-to-desktop communication

**Critical Patterns:**
- **State Management**: Session state tracking for messages, tools, and responses
- **Real-time Feedback**: Live screenshot updates with action execution
- **Error Handling**: Robust retry and validation mechanisms  
- **Tool Versioning**: Multiple API versions for different capabilities
- **Scaling Coordinates**: Dynamic resolution scaling for different screen sizes

### SeeAction Screen Analysis Insights

Based on analysis of `/Users/Igor.Gerasimov/PycharmProjects/SeeAction`:

**Key Components:**
- **Change Detection**: Frame-by-frame difference analysis using SSIM
- **ROI Extraction**: Region of Interest identification for focused analysis
- **Context Collection**: Maintains application context across interactions
- **OCR Integration**: Tesseract for text extraction from screen regions
- **Video Processing**: Frame extraction and temporal analysis

**Best Practices:**
- **Structural Similarity**: Uses SSIM for robust change detection
- **Contour Analysis**: OpenCV contours for precise region identification
- **Context Retention**: Maintains conversation context for better understanding
- **Multi-modal Analysis**: Combines visual and textual screen information
- **Pipeline Architecture**: Modular processing pipeline for screen analysis

## System Design

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────┐
│                Computer Use Mode                        │
├─────────────────────────────────────────────────────────┤
│  ┌─────────────────┐    ┌─────────────────────────────┐ │
│  │   Chat Panel    │    │    Desktop Viewer Panel    │ │
│  │                 │    │                             │ │
│  │ • Card Flow UI  │    │ • Live Screenshot Feed     │ │
│  │ • Agent Chat    │    │ • Action Highlights        │ │
│  │ • Task Progress │    │ • Region of Interest       │ │
│  │ • Error Display │    │ • Zoom/Pan Controls        │ │
│  └─────────────────┘    └─────────────────────────────┘ │
├─────────────────────────────────────────────────────────┤
│              Computer Use Service Layer                 │
├─────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐  ┌──────────┐ │
│  │ Screen Analysis │  │ Agent Interface │  │ Desktop  │ │
│  │                 │  │                 │  │ Automation│ │
│  │ • Change Detect │  │ • Gemini 2.5    │  │          │ │
│  │ • ROI Extract   │  │ • Tool Execute  │  │ • Mouse  │ │
│  │ • OCR Process   │  │ • State Manage  │  │ • Keyboard│ │
│  │ • Context Track │  │ • Error Handle  │  │ • Screen │ │
│  └─────────────────┘  └─────────────────┘  └──────────┘ │
└─────────────────────────────────────────────────────────┘
```

### Core Components

#### 1. Computer Use Panel Component

```typescript
interface ComputerUsePanel extends React.Component {
  // State management
  state: ComputerUseState
  
  // UI layout
  render(): JSX.Element
  
  // Event handlers
  onUserMessage(message: string): void
  onScreenAction(action: ScreenAction): void
  onModeSwitch(mode: 'chat' | 'desktop'): void
}

interface ComputerUseState {
  // Chat state (leveraging existing card flow)
  messages: ChatMessage[]
  currentCard: LearningCard | null
  isAgentThinking: boolean
  
  // Desktop state
  currentScreenshot: ScreenshotData
  highlightedRegions: ROI[]
  isRecording: boolean
  
  // Session state
  sessionActive: boolean
  agentCapabilities: ToolCapability[]
  lastAction: DesktopAction | null
}
```

#### 2. Screen Analysis Engine

```typescript
class ScreenAnalysisEngine {
  private changeDetector: ChangeDetector
  private roiExtractor: ROIExtractor
  private ocrProcessor: OCRProcessor
  private contextTracker: ContextTracker

  // Core analysis methods
  async analyzeScreenChange(before: ImageData, after: ImageData): Promise<ScreenAnalysis>
  async extractTextFromRegion(screenshot: ImageData, roi: ROI): Promise<string>
  async identifyInteractableElements(screenshot: ImageData): Promise<InteractableElement[]>
  async trackApplicationContext(screenshot: ImageData): Promise<ApplicationContext>
  
  // SeeAction-inspired methods
  async detectSignificantChanges(frames: ImageData[]): Promise<ChangeEvent[]>
  async extractRegionsOfInterest(diffImage: ImageData): Promise<ROI[]>
  async maintainConversationContext(analysis: ScreenAnalysis): Promise<void>
}

interface ScreenAnalysis {
  changes: ChangeRegion[]
  interactableElements: InteractableElement[]
  textContent: ExtractedText[]
  applicationContext: ApplicationContext
  confidence: number
}
```

#### 3. Agent Interface Service

```typescript
class ComputerUseAgentService {
  private model: 'google/gemini-2.5-flash-image-preview' // Using Gemini 2.5 Flash for screen verification
  private toolCollection: DesktopToolCollection
  private contextManager: ConversationContextManager
  
  // Core agent methods
  async processUserRequest(message: string, context: ScreenAnalysis): Promise<AgentResponse>
  async executeDesktopAction(action: DesktopAction): Promise<ActionResult>
  async verifyActionResult(expected: ActionExpectation, actual: ScreenAnalysis): Promise<VerificationResult>
  
  // Context management
  async updateConversationContext(message: ChatMessage, analysis: ScreenAnalysis): Promise<void>
  async generateActionPlan(goal: string, currentState: ScreenAnalysis): Promise<ActionPlan>
}

interface AgentResponse {
  message: string
  intendedActions: DesktopAction[]
  expectations: ActionExpectation[]
  confidence: number
  reasoning: string
}
```

#### 4. Desktop Automation Layer

```typescript
class DesktopAutomationService {
  // Core automation methods
  async takeScreenshot(): Promise<ImageData>
  async clickAt(coordinates: Coordinates, button?: MouseButton): Promise<ActionResult>
  async typeText(text: string, options?: TypingOptions): Promise<ActionResult>
  async dragFromTo(from: Coordinates, to: Coordinates): Promise<ActionResult>
  async pressKey(key: KeyCode, modifiers?: KeyModifier[]): Promise<ActionResult>
  async scrollAt(coordinates: Coordinates, direction: ScrollDirection, amount: number): Promise<ActionResult>
  
  // Advanced actions
  async waitForElementChange(roi: ROI, timeout: number): Promise<ChangeEvent>
  async verifyExpectedChange(expectation: ActionExpectation, timeout: number): Promise<boolean>
  
  // Screen recording
  async startRecording(): Promise<void>
  async stopRecording(): Promise<RecordingData>
}

interface DesktopAction {
  type: 'click' | 'type' | 'key' | 'drag' | 'scroll' | 'wait'
  coordinates?: Coordinates
  text?: string
  key?: KeyCode
  modifiers?: KeyModifier[]
  duration?: number
}
```

### Integration with Existing System

#### 1. Card Flow Integration

```typescript
// Extend existing card system for computer use context
interface ComputerUseCard extends LearningCard {
  type: 'computer-use-demo' | 'computer-use-tutorial' | 'computer-use-assistance'
  desktopContext: {
    targetApplication: string
    requiredSetup: string[]
    expectedOutcome: string
    validationCriteria: ActionExpectation[]
  }
}

class ComputerUseCardRenderer extends CardRenderer {
  render(card: ComputerUseCard): JSX.Element {
    return (
      <div className="computer-use-card">
        <CardHeader card={card} />
        <DesktopInstructions instructions={card.desktopContext} />
        <ActionProgress actions={card.desktopContext.validationCriteria} />
      </div>
    )
  }
}
```

#### 2. Service Integration

```typescript
// Extend existing OpenRouter service for computer use
class ComputerUseOpenRouterService extends OpenRouterService {
  async analyzeScreenshot(screenshot: ImageData, context: string): Promise<ScreenUnderstanding> {
    const messages = [
      {
        role: 'system',
        content: 'You are an expert at analyzing computer screens and understanding user interfaces. Analyze the screenshot and provide structured information about what you see.'
      },
      {
        role: 'user', 
        content: [
          { type: 'text', text: context },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${screenshot.base64}` } }
        ]
      }
    ];
    
    const response = await this.makeRequest('/chat/completions', {
      model: 'google/gemini-2.5-flash-image-preview',
      messages,
      max_tokens: 1000,
      temperature: 0.1
    });
    
    return JSON.parse(response.choices[0].message.content);
  }
  
  async generateDesktopActions(goal: string, screenAnalysis: ScreenAnalysis): Promise<ActionPlan> {
    const prompt = `Given this screen analysis: ${JSON.stringify(screenAnalysis)}
    Generate a step-by-step action plan to achieve: "${goal}"
    
    Format as JSON with steps array containing action objects.`;
    
    const messages = [
      { role: 'system', content: 'You are an expert at desktop automation. Generate precise, executable action sequences.' },
      { role: 'user', content: prompt }
    ];
    
    const response = await this.makeRequest('/chat/completions', {
      model: 'google/gemini-2.5-flash-image-preview', 
      messages,
      max_tokens: 800,
      temperature: 0.2
    });
    
    return JSON.parse(response.choices[0].message.content);
  }
}
```

### User Interface Design

#### 1. Layout Structure

```typescript
// Main computer use panel with dual-pane layout
const ComputerUsePanel: React.FC = () => {
  const [layout, setLayout] = useState<'split' | 'chat-focused' | 'desktop-focused'>('split');
  const [chatState, setChatState] = useState<ChatState>();
  const [desktopState, setDesktopState] = useState<DesktopState>();
  
  return (
    <div className="computer-use-panel">
      <PanelHeader 
        layout={layout} 
        onLayoutChange={setLayout}
        sessionActive={desktopState?.sessionActive}
      />
      
      <div className={`panel-content ${layout}`}>
        <ChatPanel 
          state={chatState}
          onMessage={handleUserMessage}
          className={layout === 'desktop-focused' ? 'minimized' : ''}
        />
        
        <DesktopPanel
          state={desktopState}
          onAction={handleDesktopAction}
          className={layout === 'chat-focused' ? 'minimized' : ''}
        />
      </div>
      
      <StatusBar 
        agentStatus={chatState?.agentStatus}
        desktopStatus={desktopState?.automationStatus}
      />
    </div>
  );
};
```

#### 2. Chat Panel (Reusing Card Flow)

```typescript
const ChatPanel: React.FC<ChatPanelProps> = ({ state, onMessage, className }) => {
  return (
    <div className={`chat-panel ${className}`}>
      <CardFlow 
        cards={state.cards}
        currentCard={state.currentCard}
        onCardComplete={handleCardComplete}
      />
      
      <AgentMessages messages={state.agentMessages} />
      
      <ChatInput 
        onSend={onMessage}
        placeholder="Describe what you want to accomplish..."
        disabled={state.isAgentWorking}
      />
      
      {state.isAgentWorking && (
        <AgentThinking 
          currentAction={state.currentAction}
          progress={state.actionProgress}
        />
      )}
    </div>
  );
};
```

#### 3. Desktop Panel

```typescript
const DesktopPanel: React.FC<DesktopPanelProps> = ({ state, onAction, className }) => {
  return (
    <div className={`desktop-panel ${className}`}>
      <DesktopControls
        isRecording={state.isRecording}
        onStartRecording={() => onAction({ type: 'start-recording' })}
        onStopRecording={() => onAction({ type: 'stop-recording' })}
        onTakeScreenshot={() => onAction({ type: 'take-screenshot' })}
      />
      
      <ScreenshotViewer
        screenshot={state.currentScreenshot}
        highlightedRegions={state.highlightedRegions}
        onRegionClick={handleRegionClick}
        zoom={state.zoomLevel}
        onZoomChange={handleZoomChange}
      />
      
      {state.lastAction && (
        <ActionFeedback
          action={state.lastAction}
          result={state.lastActionResult}
          onRetry={() => onAction({ type: 'retry-action' })}
        />
      )}
      
      <DesktopInsights
        screenAnalysis={state.lastAnalysis}
        interactableElements={state.interactableElements}
        extractedText={state.extractedText}
      />
    </div>
  );
};
```

### Screen Analysis Implementation

#### 1. Change Detection (SeeAction-inspired)

```typescript
class ChangeDetector {
  private ssimThreshold = 0.8;
  private minChangeArea = 100;
  
  async detectChanges(before: ImageData, after: ImageData): Promise<ChangeRegion[]> {
    // Convert to grayscale for SSIM analysis
    const gray1 = this.convertToGrayscale(before);
    const gray2 = this.convertToGrayscale(after);
    
    // Calculate structural similarity
    const ssimResult = await this.calculateSSIM(gray1, gray2);
    
    if (ssimResult.score > this.ssimThreshold) {
      return []; // No significant changes
    }
    
    // Find contours of changed regions
    const contours = await this.findChangeContours(ssimResult.diffImage);
    
    // Convert contours to regions of interest
    const regions = contours
      .filter(contour => this.calculateContourArea(contour) > this.minChangeArea)
      .map(contour => this.contourToROI(contour));
    
    return regions;
  }
  
  private async calculateSSIM(img1: ImageData, img2: ImageData): Promise<SSIMResult> {
    // Implementation using structural similarity algorithm
    // Returns score (0-1) and difference image
  }
}
```

#### 2. ROI Extraction

```typescript
class ROIExtractor {
  private padding = 20;
  private minSize = { width: 64, height: 64 };
  
  async extractInterestRegions(screenshot: ImageData, changes: ChangeRegion[]): Promise<ROI[]> {
    const rois: ROI[] = [];
    
    for (const change of changes) {
      // Add padding around changed region
      const expandedRegion = this.expandRegion(change.bounds, this.padding);
      
      // Ensure minimum size
      const sizedRegion = this.ensureMinimumSize(expandedRegion, this.minSize);
      
      // Extract sub-image
      const regionImage = this.extractSubImage(screenshot, sizedRegion);
      
      // Analyze region content
      const analysis = await this.analyzeRegionContent(regionImage);
      
      rois.push({
        bounds: sizedRegion,
        image: regionImage,
        analysis,
        confidence: this.calculateConfidence(analysis)
      });
    }
    
    return this.filterOverlappingROIs(rois);
  }
  
  private async analyzeRegionContent(image: ImageData): Promise<ROIAnalysis> {
    // OCR for text content
    const textContent = await this.ocrProcessor.extractText(image);
    
    // Element detection
    const elements = await this.detectInteractableElements(image);
    
    // Visual classification
    const classification = await this.classifyRegionType(image);
    
    return {
      textContent,
      elements,
      classification,
      timestamp: Date.now()
    };
  }
}
```

### Agent Integration with Gemini 2.5 Flash

#### 1. Screen Verification Service

```typescript
class ScreenVerificationService {
  private model = 'google/gemini-2.5-flash-image-preview';
  
  async verifyActionResult(
    action: DesktopAction, 
    beforeScreenshot: ImageData, 
    afterScreenshot: ImageData,
    expectation: ActionExpectation
  ): Promise<VerificationResult> {
    
    const prompt = `Verify that this desktop action was successful:
    
    Action: ${JSON.stringify(action)}
    Expected Result: ${expectation.description}
    
    Compare the before and after screenshots and determine:
    1. Was the action executed correctly?
    2. Did the expected change occur?
    3. Are there any unexpected side effects?
    4. What should be the next action (if any)?
    
    Respond with structured JSON.`;
    
    const messages = [
      {
        role: 'system',
        content: 'You are an expert at verifying desktop automation results. Analyze screenshots precisely and provide detailed verification results.'
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${beforeScreenshot.base64}` } },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${afterScreenshot.base64}` } }
        ]
      }
    ];
    
    const response = await this.openRouterService.makeRequest('/chat/completions', {
      model: this.model,
      messages,
      max_tokens: 1000,
      temperature: 0.1
    });
    
    return JSON.parse(response.choices[0].message.content);
  }
  
  async generateNextAction(
    currentState: ScreenAnalysis,
    goal: string,
    actionHistory: DesktopAction[]
  ): Promise<DesktopAction | null> {
    
    const context = {
      currentScreen: currentState,
      goal,
      previousActions: actionHistory.slice(-5), // Last 5 actions for context
      availableTools: this.getAvailableTools()
    };
    
    const prompt = `Given the current screen state and goal, determine the next action:
    
    Goal: ${goal}
    Current Screen: ${JSON.stringify(currentState)}
    Previous Actions: ${JSON.stringify(actionHistory.slice(-3))}
    
    Generate the next specific action to take, or return null if the goal is achieved.
    Consider:
    - What interactive elements are visible?
    - What text is present that might be relevant?
    - What changed from previous actions?
    - What is the most logical next step?
    
    Respond with a single DesktopAction object or null.`;
    
    const messages = [
      {
        role: 'system', 
        content: 'You are an expert desktop automation agent. Generate precise, context-aware actions.'
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${currentState.screenshot.base64}` } }
        ]
      }
    ];
    
    const response = await this.openRouterService.makeRequest('/chat/completions', {
      model: this.model,
      messages,
      max_tokens: 500,
      temperature: 0.2
    });
    
    const result = JSON.parse(response.choices[0].message.content);
    return result;
  }
}
```

### Session Management

#### 1. Computer Use Session

```typescript
class ComputerUseSession {
  private id: string;
  private startTime: Date;
  private goal: string;
  private currentState: SessionState;
  private actionHistory: SessionAction[];
  private screenHistory: ScreenshotData[];
  
  constructor(goal: string) {
    this.id = crypto.randomUUID();
    this.goal = goal;
    this.startTime = new Date();
    this.currentState = 'initializing';
    this.actionHistory = [];
    this.screenHistory = [];
  }
  
  async start(): Promise<void> {
    this.currentState = 'active';
    
    // Take initial screenshot
    const initialScreen = await this.desktopService.takeScreenshot();
    this.screenHistory.push({
      timestamp: new Date(),
      screenshot: initialScreen,
      type: 'initial'
    });
    
    // Initialize context with Gemini 2.5 Flash
    const analysis = await this.screenAnalysis.analyzeScreen(initialScreen);
    await this.agentService.initializeSession(this.goal, analysis);
  }
  
  async executeUserRequest(message: string): Promise<SessionResponse> {
    const currentScreen = await this.desktopService.takeScreenshot();
    const analysis = await this.screenAnalysis.analyzeScreen(currentScreen);
    
    // Process request with agent
    const agentResponse = await this.agentService.processUserRequest(message, {
      currentScreen: analysis,
      goal: this.goal,
      actionHistory: this.actionHistory.slice(-10)
    });
    
    // Execute planned actions
    const results: ActionResult[] = [];
    for (const action of agentResponse.intendedActions) {
      const result = await this.executeAction(action, agentResponse.expectations);
      results.push(result);
      
      if (!result.success) {
        break; // Stop on first failure
      }
    }
    
    return {
      agentMessage: agentResponse.message,
      actionResults: results,
      sessionState: this.currentState,
      nextSuggestions: agentResponse.nextSuggestions
    };
  }
  
  private async executeAction(
    action: DesktopAction, 
    expectations: ActionExpectation[]
  ): Promise<ActionResult> {
    // Take before screenshot
    const beforeScreen = await this.desktopService.takeScreenshot();
    
    // Execute the action
    const executionResult = await this.desktopService.executeAction(action);
    
    // Wait for UI to settle
    await this.delay(action.settlementTime || 1000);
    
    // Take after screenshot
    const afterScreen = await this.desktopService.takeScreenshot();
    
    // Verify result with Gemini 2.5 Flash
    const verification = await this.screenVerification.verifyActionResult(
      action,
      beforeScreen,
      afterScreen,
      expectations[0] // Use first expectation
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
  
  async pause(): Promise<void> {
    this.currentState = 'paused';
  }
  
  async resume(): Promise<void> {
    this.currentState = 'active';
  }
  
  async end(): Promise<SessionSummary> {
    this.currentState = 'completed';
    
    return {
      sessionId: this.id,
      goal: this.goal,
      duration: Date.now() - this.startTime.getTime(),
      totalActions: this.actionHistory.length,
      successfulActions: this.actionHistory.filter(a => a.success).length,
      finalState: await this.desktopService.takeScreenshot(),
      accomplishedGoal: await this.assessGoalAccomplishment()
    };
  }
}
```

### Error Handling and Recovery

#### 1. Robust Error Handling

```typescript
class ComputerUseErrorHandler {
  async handleActionFailure(
    action: DesktopAction,
    error: Error,
    context: ErrorContext
  ): Promise<RecoveryAction> {
    
    // Analyze failure type
    const failureType = this.classifyFailure(error, context);
    
    switch (failureType) {
      case 'element-not-found':
        return this.handleElementNotFound(action, context);
      
      case 'action-timeout':
        return this.handleActionTimeout(action, context);
      
      case 'unexpected-state':
        return this.handleUnexpectedState(action, context);
      
      case 'system-error':
        return this.handleSystemError(action, error, context);
      
      default:
        return this.handleGenericFailure(action, error, context);
    }
  }
  
  private async handleElementNotFound(
    action: DesktopAction, 
    context: ErrorContext
  ): Promise<RecoveryAction> {
    // Take fresh screenshot
    const currentScreen = await this.desktopService.takeScreenshot();
    
    // Re-analyze screen with Gemini 2.5 Flash
    const analysis = await this.screenAnalysis.analyzeScreen(currentScreen);
    
    // Ask agent for alternative approach
    const recovery = await this.agentService.generateRecoveryAction(
      action,
      'element-not-found',
      analysis
    );
    
    return recovery;
  }
  
  private async handleActionTimeout(
    action: DesktopAction,
    context: ErrorContext
  ): Promise<RecoveryAction> {
    // Wait a bit longer for slow applications
    await this.delay(2000);
    
    // Check if action actually succeeded (delayed response)
    const verification = await this.verifyActionResult(action, context);
    
    if (verification.success) {
      return { type: 'continue', message: 'Action succeeded after delay' };
    }
    
    // Retry with modified parameters
    return {
      type: 'retry',
      modifiedAction: { ...action, timeout: action.timeout * 1.5 },
      message: 'Retrying with increased timeout'
    };
  }
}
```

### Performance Optimization

#### 1. Screenshot Optimization

```typescript
class ScreenshotOptimizer {
  private cache = new Map<string, ImageData>();
  private lastScreenshot: ImageData | null = null;
  
  async takeOptimizedScreenshot(): Promise<ImageData> {
    const currentTime = Date.now();
    
    // Rate limiting: don't take screenshots too frequently
    if (this.lastScreenshotTime && (currentTime - this.lastScreenshotTime) < 500) {
      return this.lastScreenshot!;
    }
    
    const screenshot = await this.desktopService.takeRawScreenshot();
    
    // Only process if significantly different from last
    if (this.lastScreenshot) {
      const similarity = await this.calculateSimilarity(screenshot, this.lastScreenshot);
      if (similarity > 0.95) {
        return this.lastScreenshot; // Return cached version
      }
    }
    
    // Optimize image size for analysis
    const optimized = await this.optimizeForAnalysis(screenshot);
    
    this.lastScreenshot = optimized;
    this.lastScreenshotTime = currentTime;
    
    return optimized;
  }
  
  private async optimizeForAnalysis(screenshot: ImageData): Promise<ImageData> {
    // Scale down large screenshots while preserving important details
    if (screenshot.width > 1920 || screenshot.height > 1080) {
      return this.scaleDown(screenshot, 1920, 1080);
    }
    
    return screenshot;
  }
}
```

### Security Considerations

#### 1. Permission Management

```typescript
class ComputerUsePermissionManager {
  private allowedActions = new Set<string>();
  private deniedRegions: Rectangle[] = [];
  
  checkActionPermission(action: DesktopAction): PermissionResult {
    // Check if action type is allowed
    if (!this.allowedActions.has(action.type)) {
      return { allowed: false, reason: 'Action type not permitted' };
    }
    
    // Check if action targets sensitive screen regions
    if (action.coordinates) {
      for (const deniedRegion of this.deniedRegions) {
        if (this.pointInRectangle(action.coordinates, deniedRegion)) {
          return { allowed: false, reason: 'Target region is protected' };
        }
      }
    }
    
    // Check for sensitive text content
    if (action.text && this.containsSensitiveContent(action.text)) {
      return { allowed: false, reason: 'Text contains sensitive information' };
    }
    
    return { allowed: true };
  }
  
  async requestPermission(action: DesktopAction): Promise<boolean> {
    // Show user permission dialog for sensitive actions
    return new Promise((resolve) => {
      this.showPermissionDialog(action, resolve);
    });
  }
}
```

## Implementation Plan

### Phase 1: Core Infrastructure (Week 1-2)
1. **Screen Analysis Engine**: Implement change detection and ROI extraction
2. **Desktop Automation Service**: Basic screenshot and mouse/keyboard automation
3. **Agent Service Integration**: Connect Gemini 2.5 Flash for screen analysis
4. **Basic UI Components**: Dual-pane layout with screenshot viewer

### Phase 2: Agent Intelligence (Week 3-4)
1. **Action Planning**: Goal-based action sequence generation
2. **Verification System**: Result validation with Gemini 2.5 Flash
3. **Error Handling**: Recovery mechanisms for common failures
4. **Context Management**: Conversation and session state tracking

### Phase 3: UI Polish & Integration (Week 5-6)
1. **Card Flow Integration**: Extend existing card system for computer use
2. **Interactive Controls**: ROI highlighting, zoom, annotation tools
3. **Session Management**: Recording, playback, and sharing capabilities
4. **Performance Optimization**: Caching, rate limiting, image optimization

### Phase 4: Advanced Features (Week 7-8)
1. **Multi-step Workflows**: Complex task decomposition
2. **Learning Integration**: Tutorial mode with guided interactions
3. **Accessibility Features**: Screen reader support, high contrast modes
4. **Security Hardening**: Permission system, safe action filtering

## Testing Strategy

### 1. Unit Testing
- Screen analysis algorithms (change detection, ROI extraction)
- Desktop automation primitives (click, type, drag)
- Agent service integration (Gemini 2.5 Flash requests/responses)
- UI components (chat panel, desktop panel, controls)

### 2. Integration Testing  
- End-to-end user workflows (request → action → verification)
- Cross-platform desktop automation (Windows, macOS, Linux)
- Agent conversation flows with context retention
- Error scenarios and recovery mechanisms

### 3. User Acceptance Testing
- Real-world task completion (browsing, document editing, etc.)
- Performance under various screen resolutions and applications
- Accessibility with assistive technologies
- Security validation with sensitive applications

## Conclusion

This computer use mode design provides a comprehensive foundation for adding desktop automation capabilities to the learn-flow-maze system. By combining the robust architecture patterns from the Anthropic demo, the advanced screen analysis techniques from SeeAction, and the power of Google's Gemini 2.5 Flash Image Preview model for intelligent screen understanding, the system will deliver an intuitive and powerful computer use experience.

The dual-pane interface preserves the familiar card flow interaction model while adding real-time desktop visualization and control. The modular architecture ensures extensibility and maintainability, while the phased implementation plan provides a clear path to deployment.

Key innovations include:
- **Intelligent Screen Analysis**: SeeAction-inspired change detection and ROI extraction
- **Gemini 2.5 Flash Integration**: Advanced screen understanding and action verification
- **Card Flow Compatibility**: Seamless integration with existing learning infrastructure  
- **Session Management**: Comprehensive tracking and recovery capabilities
- **Security-First Design**: Permission management and safe action filtering

This design positions the system to become a leading platform for AI-assisted desktop interaction and computer literacy education.