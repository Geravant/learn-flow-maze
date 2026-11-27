# UI Logic Abstraction Design Document

## Executive Summary

This document presents a comprehensive plan to extract UI functionality from learning-specific logic in the learn-flow-maze system, enabling reuse with other non-educational agents. The current architecture tightly couples learning domain concepts with UI components, making it impossible to reuse the sophisticated UI patterns (card-based interactions, navigation, progressive loading) with other types of content.

## Current Architecture Analysis

### Core UI Components and Their Learning Dependencies

#### 1. **LearningCard Component** (`src/components/LearningCard.tsx`)
**UI Functionality (Reusable)**:
- Card-based presentation with sections
- Swipe gesture handling (4-directional)
- Double-tap detection and interaction
- Progressive content loading with placeholders
- Image generation and display
- Radial navigation panel integration
- Loading states with contextual animations

**Learning Logic Dependencies (To Abstract)**:
- `LearningCard` interface from `openRouterService`
- `ProgressiveCard` interface from `progressiveCardService`
- Learning-specific sections: definition, keyPoints, examples, visualAid, connections
- Quiz generation integration
- Educational content validation

#### 2. **LearnSession Component** (`src/components/LearnSession.tsx`)
**UI Functionality (Reusable)**:
- Session management and state coordination
- Card navigation and history tracking
- Loading state orchestration with jokes/placeholders
- Modal management (quiz, tutor, navigation)
- Session statistics display
- Topic suggestion and selection UI

**Learning Logic Dependencies (To Abstract)**:
- Learning-specific session statistics (conceptsMastered, accuracyRate)
- Educational card generation services
- Quiz and assessment logic
- Learning progression tracking
- Educational content caching

#### 3. **NavigationPanel Component** (`src/components/NavigationPanel.tsx`)
**UI Functionality (Reusable)**:
- Slide-out panel with backdrop
- Card preview and navigation
- Progress visualization
- History and next topics display

**Learning Logic Dependencies (To Abstract)**:
- `CachedCard` structure with learning-specific fields
- Learning-specific metadata (difficulty, mastery level)
- Educational progress indicators

### Service Layer Analysis

#### Content Generation Services (Learning-Specific)
- `openRouterService`: LLM-based learning card generation
- `progressiveCardService`: Educational content structuring
- `wikiCardService`: Wikipedia-based educational content
- `jokeGenerationService`: Educational humor generation
- `progressiveQuizService`: Assessment generation

#### Infrastructure Services (Reusable)
- `cardCacheService`: Generic content caching with position tracking
- `cardLoadingService`: Generic progressive loading patterns
- `textTokenService`: Content analysis and tokenization
- `imageGenerationService`: Visual content generation
- `apiKeyManager`: API key management

## Proposed Abstraction Architecture

### 1. Generic Card System

#### 1.1 Core Interfaces

```typescript
// Generic card content interface
export interface CardContent {
  id: string;
  title: string;
  sections: CardSection[];
  metadata: Record<string, any>;
  tags?: string[];
  createdAt: Date;
  lastModified: Date;
}

// Generic card section
export interface CardSection {
  id: string;
  type: string; // "text", "list", "image", "code", "custom"
  title?: string;
  content: any;
  loading?: boolean;
  error?: string;
  priority: number; // For progressive loading order
  metadata: Record<string, any>;
}

// Generic cached card
export interface CachedCard {
  id: string;
  content: CardContent;
  generatedAssets?: {
    images?: string[];
    audio?: string[];
    videos?: string[];
  };
  loadingProgress: number; // 0-100
  isFullyLoaded: boolean;
  stackPosition?: number;
  lastAccessed: Date;
  createdAt: Date;
  metadata: Record<string, any>;
}
```

#### 1.2 Content Provider Interface

```typescript
// Generic content generation interface
export interface ContentProvider {
  name: string;
  generateContent(prompt: string, options?: any): Promise<CardContent>;
  generateSection(
    cardId: string, 
    sectionType: string, 
    context: any
  ): Promise<CardSection>;
  validateContent(content: CardContent): boolean;
  getSupportedSectionTypes(): string[];
}

// Progressive content loading
export interface ProgressiveContentProvider extends ContentProvider {
  generateProgressively(
    prompt: string,
    onSectionComplete: (section: CardSection) => void,
    options?: any
  ): Promise<CardContent>;
}
```

### 2. Abstracted UI Components

#### 2.1 Generic Card Component

```typescript
// Generic card display component
export interface GenericCardProps {
  content: CardContent;
  cachedAssets?: {
    images?: string[];
    audio?: string[];
    videos?: string[];
  };
  actions: CardActions;
  isActive?: boolean;
  renderCustomSection?: (section: CardSection) => React.ReactNode;
  theme?: CardTheme;
}

export interface CardActions {
  onSwipeUp?: (content: CardContent) => void;
  onSwipeDown?: (content: CardContent) => void;
  onSwipeLeft?: (content: CardContent) => void;
  onSwipeRight?: (content: CardContent) => void;
  onDoubleTap?: (content: CardContent, location: {x: number, y: number}) => void;
  onLongPress?: (content: CardContent) => void;
  onSectionTap?: (section: CardSection, content: CardContent) => void;
}

export interface CardTheme {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  sectionStyles: Record<string, React.CSSProperties>;
}
```

#### 2.2 Generic Session Manager

```typescript
export interface GenericSessionProps {
  contentProvider: ContentProvider;
  initialPrompt?: string;
  sessionConfig: SessionConfiguration;
  onComplete?: (stats: SessionStats) => void;
  onError?: (error: Error) => void;
}

export interface SessionConfiguration {
  name: string;
  maxCacheSize: number;
  enableProgressiveLoading: boolean;
  enableAssetGeneration: boolean;
  supportedGestures: string[];
  theme: CardTheme;
  placeholderProvider?: PlaceholderProvider;
}

export interface PlaceholderProvider {
  generatePlaceholder(prompt: string): Promise<string>;
  generateSectionPlaceholder(sectionType: string, context: any): Promise<string>;
}
```

### 3. Abstraction Layer Services

#### 3.1 Generic Card Cache Service

```typescript
class GenericCardCacheService {
  private cardStack: {
    cards: CachedCard[];
    currentPosition: number;
    maxHistoryDisplay: number;
    maxNextDisplay: number;
  };

  // Generic stack operations
  addCard(content: CardContent): void;
  getCurrentCard(): CachedCard | null;
  getHistory(limit?: number): CachedCard[];
  getNext(limit?: number): CachedCard[];
  navigateToNext(): CachedCard | null;
  navigateToPrevious(): CachedCard | null;
  jumpToCard(cardId: string): CachedCard | null;

  // Content-agnostic caching
  updateCardProgress(cardId: string, progress: number): void;
  markCardComplete(cardId: string): void;
  preloadCards(prompts: string[], provider: ContentProvider): Promise<void>;
}
```

#### 3.2 Generic Loading Service

```typescript
class GenericLoadingService {
  async loadContentProgressively(
    provider: ProgressiveContentProvider,
    prompt: string,
    onProgress: (progress: number, section?: CardSection) => void
  ): Promise<CardContent>;

  async generateAssets(
    content: CardContent,
    assetTypes: string[],
    onAssetComplete: (type: string, asset: any) => void
  ): Promise<Record<string, any>>;

  createPlaceholderCard(
    prompt: string,
    placeholderProvider?: PlaceholderProvider
  ): Promise<CardContent>;
}
```

### 4. Learning-Specific Implementation

#### 4.1 Learning Content Provider

```typescript
class LearningContentProvider implements ProgressiveContentProvider {
  name = "educational";

  async generateContent(topic: string): Promise<CardContent> {
    const learningCard = await openRouterService.generateLearningCard(topic);
    
    return {
      id: crypto.randomUUID(),
      title: learningCard.title,
      sections: [
        {
          id: "definition",
          type: "text",
          title: "Definition",
          content: learningCard.definition,
          priority: 1,
          metadata: {}
        },
        {
          id: "keyPoints",
          type: "list",
          title: "Key Points",
          content: learningCard.keyPoints,
          priority: 2,
          metadata: {}
        },
        // ... other learning-specific sections
      ],
      metadata: {
        difficulty: learningCard.difficulty,
        subject: learningCard.subject,
        estimatedReadTime: learningCard.estimatedReadTime
      },
      createdAt: new Date(),
      lastModified: new Date()
    };
  }

  getSupportedSectionTypes(): string[] {
    return ["definition", "keyPoints", "examples", "visualAid", "connections"];
  }
}
```

#### 4.2 Learning Placeholder Provider

```typescript
class LearningPlaceholderProvider implements PlaceholderProvider {
  async generatePlaceholder(topic: string): Promise<string> {
    return await jokeGenerationService.generateLoadingJoke(topic, true);
  }

  async generateSectionPlaceholder(sectionType: string, context: any): Promise<string> {
    switch (sectionType) {
      case "definition":
        return `🤔 Crafting a crystal-clear explanation of ${context.topic}...`;
      case "keyPoints":
        return `🎯 Identifying the most important concepts...`;
      case "examples":
        return `💡 Finding perfect examples to illustrate the concept...`;
      default:
        return `⚡ Generating ${sectionType} content...`;
    }
  }
}
```

### 5. Migration Strategy

#### Phase 1: Create Abstraction Layer (Week 1-2)

**Step 1.1: Define Core Interfaces**
- Create `src/abstractions/` directory
- Implement generic card interfaces
- Define content provider contracts
- Create theme and configuration types

**Step 1.2: Implement Generic Services**
- Extract non-learning logic from `CardCacheService`
- Create `GenericCardCacheService` with position-based stack (following card-stack-refactoring.md)
- Implement `GenericLoadingService` with progressive patterns
- Create asset management utilities

**Files to Create**:
- `src/abstractions/interfaces.ts` - Core type definitions
- `src/abstractions/services/GenericCardCacheService.ts` 
- `src/abstractions/services/GenericLoadingService.ts`
- `src/abstractions/providers/ContentProvider.ts`

#### Phase 2: Create Generic UI Components (Week 2-3)

**Step 2.1: Extract UI Logic from LearningCard**
- Create `GenericCard` component with swipe handling
- Implement section rendering system
- Add theme support and customization
- Extract gesture handling logic

**Step 2.2: Extract Session Management**
- Create `GenericSession` component
- Implement provider-based content loading
- Add configuration-driven behavior
- Extract navigation and modal management

**Files to Create**:
- `src/abstractions/components/GenericCard.tsx`
- `src/abstractions/components/GenericSession.tsx` 
- `src/abstractions/components/GenericNavigationPanel.tsx`
- `src/abstractions/hooks/useCardGestures.ts`
- `src/abstractions/hooks/useSessionState.ts`

#### Phase 3: Implement Learning Provider (Week 3-4)

**Step 3.1: Learning Content Adaptation**
- Create `LearningContentProvider` implementing content generation
- Implement `LearningPlaceholderProvider` for educational humor
- Create learning-specific section renderers
- Add educational metadata handling

**Step 3.2: Progressive Loading Integration**
- Implement progressive card generation (following progressive-loading-implementation.md)
- Replace loading screens with placeholder cards
- Add real-time content swapping
- Integrate joke-based placeholders

**Files to Create**:
- `src/providers/LearningContentProvider.ts`
- `src/providers/LearningPlaceholderProvider.ts`
- `src/providers/LearningAssetProvider.ts`
- `src/components/learning/LearningSectionRenderers.tsx`

#### Phase 4: Update Existing Components (Week 4-5)

**Step 4.1: Refactor Current Components**
- Update `LearnSession` to use `GenericSession`
- Update `LearningCard` to use `GenericCard`
- Update `NavigationPanel` to use generic interfaces
- Migrate from filter-based to stack-based navigation

**Step 4.2: Remove Learning Dependencies**
- Replace direct service calls with provider pattern
- Remove hardcoded learning logic from UI components
- Update type imports and dependencies
- Clean up obsolete interfaces

#### Phase 5: Testing and Documentation (Week 5-6)

**Step 5.1: Create Example Implementations**
- Create "Code Explorer" agent using abstraction layer
- Create "Document Analyzer" agent for demos
- Create "Recipe Generator" agent to show versatility

**Step 5.2: Comprehensive Testing**
- Unit tests for all abstraction components
- Integration tests with different providers
- Performance testing with various content types
- User experience validation

### 6. Example Alternative Implementations

#### 6.1 Code Explorer Agent

```typescript
class CodeContentProvider implements ProgressiveContentProvider {
  name = "code-explorer";

  async generateContent(filePath: string): Promise<CardContent> {
    const analysis = await analyzeCodeFile(filePath);
    
    return {
      id: crypto.randomUUID(),
      title: `${path.basename(filePath)} - Code Analysis`,
      sections: [
        {
          id: "summary",
          type: "text",
          title: "File Summary",
          content: analysis.summary,
          priority: 1,
          metadata: { language: analysis.language }
        },
        {
          id: "functions",
          type: "code",
          title: "Key Functions", 
          content: analysis.keyFunctions,
          priority: 2,
          metadata: { language: analysis.language }
        },
        {
          id: "dependencies",
          type: "list",
          title: "Dependencies",
          content: analysis.dependencies,
          priority: 3,
          metadata: {}
        }
      ],
      metadata: {
        language: analysis.language,
        complexity: analysis.complexity,
        fileSize: analysis.fileSize
      },
      createdAt: new Date(),
      lastModified: new Date()
    };
  }
}

// Usage
const codeSession = (
  <GenericSession
    contentProvider={new CodeContentProvider()}
    initialPrompt="src/utils/helper.ts"
    sessionConfig={{
      name: "Code Explorer",
      maxCacheSize: 50,
      enableProgressiveLoading: true,
      enableAssetGeneration: false,
      supportedGestures: ["swipe", "doubleTap"],
      theme: codeExplorerTheme,
      placeholderProvider: new CodePlaceholderProvider()
    }}
    onComplete={(stats) => console.log("Code exploration complete:", stats)}
  />
);
```

#### 6.2 Document Analyzer Agent

```typescript
class DocumentContentProvider implements ProgressiveContentProvider {
  name = "document-analyzer";

  async generateContent(documentUrl: string): Promise<CardContent> {
    const analysis = await analyzeDocument(documentUrl);
    
    return {
      id: crypto.randomUUID(),
      title: analysis.title,
      sections: [
        {
          id: "summary",
          type: "text", 
          title: "Document Summary",
          content: analysis.summary,
          priority: 1,
          metadata: {}
        },
        {
          id: "keyInsights",
          type: "list",
          title: "Key Insights",
          content: analysis.keyInsights,
          priority: 2,
          metadata: {}
        },
        {
          id: "quotes",
          type: "custom",
          title: "Notable Quotes",
          content: analysis.quotes,
          priority: 3,
          metadata: { component: "QuoteRenderer" }
        }
      ],
      metadata: {
        documentType: analysis.type,
        wordCount: analysis.wordCount,
        readingTime: analysis.estimatedReadTime
      },
      createdAt: new Date(),
      lastModified: new Date()
    };
  }
}
```

### 7. Benefits of the Abstraction

#### 7.1 Technical Benefits

**Reusability**: UI patterns can be used with any content type
- Card-based interfaces for code exploration
- Swipe navigation for document analysis  
- Progressive loading for any content generation
- Gesture handling for various interaction patterns

**Maintainability**: Clear separation of concerns
- UI logic isolated from content generation
- Consistent interfaces across all content types
- Single source of truth for UI behavior
- Easier testing and debugging

**Extensibility**: Easy to add new content types
- Plug-and-play content providers
- Configurable themes and behaviors
- Custom section renderers
- Asset generation pipeline

#### 7.2 Business Benefits

**Faster Development**: Reuse existing UI patterns
- No need to rebuild card interfaces
- Gesture handling already implemented
- Loading patterns pre-built
- Navigation systems ready-to-use

**Consistent UX**: Same interaction patterns across agents
- Users learn once, apply everywhere
- Predictable behavior across different content
- Unified design language
- Better user adoption

**Scalability**: Support multiple agent types
- Educational content (current)
- Code analysis and exploration
- Document summarization and analysis
- Recipe and cooking assistance
- Financial data analysis
- Creative writing assistance

### 8. Implementation Considerations

#### 8.1 Performance Optimization

**Content Provider Caching**:
- Cache generated content across sessions
- Implement provider-specific cache strategies
- Pre-load related content based on usage patterns

**Asset Management**:
- Lazy load images and media
- Implement asset caching strategies
- Support multiple asset sources and formats

**Progressive Enhancement**:
- Ensure core functionality works without advanced features
- Graceful degradation for lower-powered devices
- Configurable performance modes

#### 8.2 Error Handling

**Provider Error Management**:
- Graceful fallbacks when content generation fails
- User-friendly error messages
- Retry mechanisms with backoff
- Provider health monitoring

**UI Error States**:
- Placeholder content for failed sections
- Visual error indicators
- Recovery actions for users
- Debug information for developers

#### 8.3 Accessibility

**Universal Design**:
- Screen reader support for all card content
- Keyboard navigation alternatives to swipe gestures
- High contrast and large text options
- Voice control integration

**Content Accessibility**:
- Alt text for generated images
- Text alternatives for visual content
- Configurable reading speeds
- Multi-language support

### 9. Testing Strategy

#### 9.1 Unit Testing

**Abstraction Layer Tests**:
- Generic service functionality
- Content provider contracts
- UI component behavior
- State management logic

**Provider Implementation Tests**:
- Learning content generation
- Code analysis accuracy
- Document processing pipeline
- Error handling scenarios

#### 9.2 Integration Testing

**Cross-Provider Compatibility**:
- UI components with different providers
- Cache service with various content types
- Navigation with different metadata structures
- Asset generation across providers

**User Experience Tests**:
- Gesture handling consistency
- Loading state transitions
- Content presentation quality
- Performance across content types

#### 9.3 Performance Testing

**Content Generation Speed**:
- Provider response times
- Progressive loading efficiency
- Cache hit rates
- Memory usage patterns

**UI Responsiveness**:
- Gesture response times
- Animation performance
- Memory usage during navigation
- Battery impact on mobile

### 10. Future Roadmap

#### 10.1 Phase 6: Advanced Features (Month 2)

**Enhanced Personalization**:
- User preference learning across agents
- Content recommendation systems
- Adaptive UI based on usage patterns
- Cross-agent knowledge transfer

**Collaboration Features**:
- Shared card collections
- Collaborative content creation
- Social learning features
- Content rating and reviews

#### 10.2 Phase 7: Platform Integration (Month 3)

**Third-Party Integrations**:
- External content sources (APIs, databases)
- Cloud synchronization
- Export capabilities (PDF, presentations)
- Integration with productivity tools

**Developer Tools**:
- Provider development SDK
- Content debugging tools
- Performance monitoring dashboard
- A/B testing framework

### 11. Migration Risks and Mitigation

#### 11.1 Technical Risks

**Breaking Changes**: 
- *Risk*: Existing learning functionality breaks during migration
- *Mitigation*: Incremental migration with feature flags, comprehensive testing

**Performance Degradation**:
- *Risk*: Abstraction layer adds overhead
- *Mitigation*: Performance benchmarking, optimization passes, caching strategies

**Complexity Increase**:
- *Risk*: Code becomes harder to understand and maintain
- *Mitigation*: Clear documentation, training, gradual introduction

#### 11.2 User Experience Risks

**Feature Regression**:
- *Risk*: Users lose familiar functionality
- *Mitigation*: Feature parity validation, user testing, feedback loops

**Learning Curve**:
- *Risk*: Development team needs time to adapt
- *Mitigation*: Documentation, examples, training sessions

## 12. MCP Client Integration Module

### 12.1 Overview

The Model Context Protocol (MCP) client integration extends the abstraction layer to support dynamic tool discovery and execution from external providers. This enables agents to access external services, APIs, and tools without modifying core code, significantly expanding the platform's capabilities.

### 12.2 MCP Client Architecture (TypeScript Translation)

#### 12.2.1 Core Interfaces

```typescript
// Core MCP types
export interface MCPTool {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
  serverName: string;
}

export interface MCPCallToolResult {
  content: Array<{
    type: string;
    text?: string;
    data?: any;
  }>;
  isError?: boolean;
}

export interface MCPServerConfig {
  name: string;
  type: 'stdio' | 'sse' | 'http-stream' | 'streaming-http';
  disabled?: boolean;
  timeout?: number;
}

export interface MCPServerLocalConfig extends MCPServerConfig {
  type: 'stdio';
  command: string;
  args: string[];
  env?: Record<string, string>;
  encoding?: string;
  encodingErrorHandler?: string;
}

export interface MCPServerRemoteConfig extends MCPServerConfig {
  type: 'sse' | 'http-stream' | 'streaming-http';
  url: string;
  headers?: Record<string, string>;
  verify?: boolean;
}

export type MCPServerConfiguration = MCPServerLocalConfig | MCPServerRemoteConfig;

export interface MCPConfiguration {
  servers: MCPServerConfiguration[];
  disconnectedServers: Array<{
    name: string;
    error: string;
    timestamp: Date;
  }>;
}
```

#### 12.2.2 Abstract MCP Client Base

```typescript
import { EventEmitter } from 'events';

export abstract class MCPClientBase extends EventEmitter {
  protected server: MCPServerConfiguration;
  protected tools: MCPTool[] = [];
  protected error: string = '';
  protected log: string[] = [];
  protected isConnected: boolean = false;

  constructor(server: MCPServerConfiguration) {
    super();
    this.server = server;
  }

  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;
  abstract callTool(name: string, args: Record<string, any>): Promise<MCPCallToolResult>;
  abstract listTools(): Promise<MCPTool[]>;

  protected abstract createTransport(): Promise<any>;

  protected async executeWithSession<T>(
    operation: (session: any) => Promise<T>,
    timeoutMs: number = 60000
  ): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const transport = await this.createTransport();
      // Session creation and management logic
      const result = await operation(transport);
      return result;
    } catch (error) {
      this.error = `Operation failed: ${error}`;
      this.log.push(`Error: ${error}`);
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  getStatus(): {
    connected: boolean;
    error: string;
    toolCount: number;
    lastActivity: Date;
  } {
    return {
      connected: this.isConnected,
      error: this.error,
      toolCount: this.tools.length,
      lastActivity: new Date()
    };
  }
}
```

#### 12.2.3 Local MCP Client Implementation

```typescript
import { spawn, ChildProcess } from 'child_process';
import { Readable, Writable } from 'stream';

export class MCPClientLocal extends MCPClientBase {
  private process?: ChildProcess;
  private stdin?: Writable;
  private stdout?: Readable;

  constructor(server: MCPServerLocalConfig) {
    super(server);
  }

  protected async createTransport(): Promise<{
    stdin: Writable;
    stdout: Readable;
    process: ChildProcess;
  }> {
    const serverConfig = this.server as MCPServerLocalConfig;
    
    return new Promise((resolve, reject) => {
      const childProcess = spawn(serverConfig.command, serverConfig.args, {
        env: { ...process.env, ...serverConfig.env },
        stdio: ['pipe', 'pipe', 'pipe']
      });

      childProcess.on('error', reject);
      childProcess.on('spawn', () => {
        resolve({
          stdin: childProcess.stdin!,
          stdout: childProcess.stdout!,
          process: childProcess
        });
      });
    });
  }

  async connect(): Promise<void> {
    try {
      const { stdin, stdout, process: childProcess } = await this.createTransport();
      this.stdin = stdin;
      this.stdout = stdout;
      this.process = childProcess;
      
      // Initialize MCP session
      await this.initializeSession();
      this.isConnected = true;
      this.emit('connected');
      
    } catch (error) {
      this.error = `Connection failed: ${error}`;
      this.isConnected = false;
      this.emit('error', error);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (this.process) {
      this.process.kill();
      this.process = undefined;
    }
    this.stdin = undefined;
    this.stdout = undefined;
    this.isConnected = false;
    this.emit('disconnected');
  }

  async callTool(name: string, args: Record<string, any>): Promise<MCPCallToolResult> {
    if (!this.isConnected) {
      throw new Error('Client not connected');
    }

    return this.executeWithSession(async (transport) => {
      // MCP protocol tool call implementation
      const request = {
        jsonrpc: '2.0',
        id: Math.random(),
        method: 'tools/call',
        params: {
          name: name,
          arguments: args
        }
      };

      return this.sendRequest(request, transport);
    });
  }

  async listTools(): Promise<MCPTool[]> {
    if (!this.isConnected) {
      throw new Error('Client not connected');
    }

    return this.executeWithSession(async (transport) => {
      const request = {
        jsonrpc: '2.0',
        id: Math.random(),
        method: 'tools/list'
      };

      const response = await this.sendRequest(request, transport);
      return response.result?.tools || [];
    });
  }

  private async initializeSession(): Promise<void> {
    // MCP initialization protocol
    const initRequest = {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: {}
        },
        clientInfo: {
          name: 'learn-flow-maze',
          version: '1.0.0'
        }
      }
    };

    await this.sendRequest(initRequest, {
      stdin: this.stdin!,
      stdout: this.stdout!
    });
  }

  private async sendRequest(request: any, transport: any): Promise<any> {
    return new Promise((resolve, reject) => {
      const requestStr = JSON.stringify(request) + '\n';
      
      transport.stdin.write(requestStr);
      
      // Setup response handling
      let buffer = '';
      const onData = (data: Buffer) => {
        buffer += data.toString();
        
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (line.trim()) {
            try {
              const response = JSON.parse(line);
              if (response.id === request.id) {
                transport.stdout.off('data', onData);
                resolve(response);
                return;
              }
            } catch (e) {
              // Invalid JSON, continue
            }
          }
        }
      };
      
      transport.stdout.on('data', onData);
      
      // Timeout handling
      setTimeout(() => {
        transport.stdout.off('data', onData);
        reject(new Error('Request timeout'));
      }, this.server.timeout || 30000);
    });
  }
}
```

#### 12.2.4 Remote MCP Client Implementation

```typescript
import axios, { AxiosInstance } from 'axios';
import EventSource from 'eventsource';

export class MCPClientRemote extends MCPClientBase {
  private httpClient?: AxiosInstance;
  private eventSource?: EventSource;

  constructor(server: MCPServerRemoteConfig) {
    super(server);
  }

  protected async createTransport(): Promise<{
    http: AxiosInstance;
    eventSource?: EventSource;
  }> {
    const serverConfig = this.server as MCPServerRemoteConfig;
    
    const httpClient = axios.create({
      baseURL: serverConfig.url,
      headers: serverConfig.headers,
      timeout: serverConfig.timeout || 30000,
      httpsAgent: serverConfig.verify !== false ? undefined : {
        rejectUnauthorized: false
      }
    });

    let eventSource: EventSource | undefined;
    
    if (serverConfig.type === 'sse') {
      eventSource = new EventSource(serverConfig.url, {
        headers: serverConfig.headers
      });
    }

    return { http: httpClient, eventSource };
  }

  async connect(): Promise<void> {
    try {
      const { http, eventSource } = await this.createTransport();
      this.httpClient = http;
      this.eventSource = eventSource;
      
      if (eventSource) {
        eventSource.onopen = () => {
          this.isConnected = true;
          this.emit('connected');
        };
        
        eventSource.onerror = (error) => {
          this.error = `SSE connection error: ${error}`;
          this.isConnected = false;
          this.emit('error', error);
        };
      } else {
        // For HTTP streaming, test connection
        await this.httpClient.get('/health');
        this.isConnected = true;
        this.emit('connected');
      }
      
    } catch (error) {
      this.error = `Remote connection failed: ${error}`;
      this.isConnected = false;
      this.emit('error', error);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = undefined;
    }
    this.httpClient = undefined;
    this.isConnected = false;
    this.emit('disconnected');
  }

  async callTool(name: string, args: Record<string, any>): Promise<MCPCallToolResult> {
    if (!this.isConnected || !this.httpClient) {
      throw new Error('Client not connected');
    }

    return this.executeWithSession(async () => {
      const response = await this.httpClient!.post('/tools/call', {
        jsonrpc: '2.0',
        id: Math.random(),
        method: 'tools/call',
        params: {
          name: name,
          arguments: args
        }
      });

      return response.data.result;
    });
  }

  async listTools(): Promise<MCPTool[]> {
    if (!this.isConnected || !this.httpClient) {
      throw new Error('Client not connected');
    }

    return this.executeWithSession(async () => {
      const response = await this.httpClient!.post('/tools/list', {
        jsonrpc: '2.0',
        id: Math.random(),
        method: 'tools/list'
      });

      return response.data.result?.tools || [];
    });
  }
}
```

#### 12.2.5 MCP Configuration Manager (Singleton)

```typescript
export class MCPConfig {
  private static instance: MCPConfig;
  private static lock = false;
  
  private configuration: MCPConfiguration;
  private clients: Map<string, MCPClientBase> = new Map();
  private tools: Map<string, MCPTool> = new Map();
  private healthCheckInterval?: NodeJS.Timeout;

  private constructor() {
    this.configuration = {
      servers: [],
      disconnectedServers: []
    };
    this.startHealthCheck();
  }

  static getInstance(): MCPConfig {
    if (!MCPConfig.instance && !MCPConfig.lock) {
      MCPConfig.lock = true;
      MCPConfig.instance = new MCPConfig();
      MCPConfig.lock = false;
    }
    return MCPConfig.instance;
  }

  async updateConfiguration(configStr: string): Promise<void> {
    try {
      const newConfig = JSON.parse(configStr) as MCPConfiguration;
      
      // Disconnect old clients
      for (const [name, client] of this.clients) {
        if (!newConfig.servers.find(s => s.name === name)) {
          await client.disconnect();
          this.clients.delete(name);
        }
      }

      // Initialize new/updated servers
      for (const serverConfig of newConfig.servers) {
        if (serverConfig.disabled) continue;
        
        await this.initializeServer(serverConfig);
      }

      this.configuration = newConfig;
      
    } catch (error) {
      throw new Error(`Configuration update failed: ${error}`);
    }
  }

  private async initializeServer(config: MCPServerConfiguration): Promise<void> {
    try {
      let client: MCPClientBase;
      
      if (config.type === 'stdio') {
        client = new MCPClientLocal(config as MCPServerLocalConfig);
      } else {
        client = new MCPClientRemote(config as MCPServerRemoteConfig);
      }

      client.on('error', (error) => {
        this.handleServerError(config.name, error);
      });

      await client.connect();
      const tools = await client.listTools();
      
      // Register tools with server prefix
      for (const tool of tools) {
        const prefixedName = `${config.name}.${tool.name}`;
        this.tools.set(prefixedName, {
          ...tool,
          serverName: config.name
        });
      }
      
      this.clients.set(config.name, client);
      
    } catch (error) {
      this.handleServerError(config.name, error);
    }
  }

  private handleServerError(serverName: string, error: any): void {
    this.configuration.disconnectedServers.push({
      name: serverName,
      error: error.toString(),
      timestamp: new Date()
    });
    
    // Remove tools from disconnected server
    for (const [toolName, tool] of this.tools) {
      if (tool.serverName === serverName) {
        this.tools.delete(toolName);
      }
    }
  }

  async callTool(toolName: string, args: Record<string, any>): Promise<MCPCallToolResult> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      throw new Error(`Tool not found: ${toolName}`);
    }

    const client = this.clients.get(tool.serverName);
    if (!client) {
      throw new Error(`Server not connected: ${tool.serverName}`);
    }

    return client.callTool(tool.name, args);
  }

  getTool(toolName: string): MCPTool | undefined {
    return this.tools.get(toolName);
  }

  getAllTools(): MCPTool[] {
    return Array.from(this.tools.values());
  }

  getServersStatus(): Array<{
    name: string;
    connected: boolean;
    error: string;
    toolCount: number;
  }> {
    const status = [];
    
    for (const [name, client] of this.clients) {
      const clientStatus = client.getStatus();
      status.push({
        name,
        connected: clientStatus.connected,
        error: clientStatus.error,
        toolCount: clientStatus.toolCount
      });
    }

    return status;
  }

  private startHealthCheck(): void {
    this.healthCheckInterval = setInterval(async () => {
      for (const [name, client] of this.clients) {
        const status = client.getStatus();
        if (!status.connected) {
          // Attempt reconnection
          try {
            await client.connect();
          } catch (error) {
            this.handleServerError(name, error);
          }
        }
      }
    }, 30000); // Check every 30 seconds
  }

  destroy(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    
    // Disconnect all clients
    Promise.all(
      Array.from(this.clients.values()).map(client => client.disconnect())
    );
    
    this.clients.clear();
    this.tools.clear();
  }
}
```

### 12.3 Integration with Abstraction Layer

#### 12.3.1 MCP Content Provider

```typescript
export class MCPContentProvider implements ContentProvider {
  name = "mcp-tools";
  private mcpConfig: MCPConfig;

  constructor() {
    this.mcpConfig = MCPConfig.getInstance();
  }

  async generateContent(toolName: string, options?: any): Promise<CardContent> {
    const tool = this.mcpConfig.getTool(toolName);
    if (!tool) {
      throw new Error(`MCP tool not found: ${toolName}`);
    }

    const result = await this.mcpConfig.callTool(toolName, options || {});
    
    return {
      id: crypto.randomUUID(),
      title: `${tool.name} Result`,
      sections: [
        {
          id: "tool-output",
          type: "mcp-result",
          title: "Tool Output",
          content: result.content,
          priority: 1,
          metadata: {
            toolName: tool.name,
            serverName: tool.serverName,
            isError: result.isError
          }
        },
        {
          id: "tool-info",
          type: "text",
          title: "Tool Information",
          content: tool.description,
          priority: 2,
          metadata: {}
        }
      ],
      metadata: {
        toolName: tool.name,
        serverName: tool.serverName,
        inputSchema: tool.inputSchema
      },
      createdAt: new Date(),
      lastModified: new Date()
    };
  }

  async generateSection(
    cardId: string,
    sectionType: string,
    context: any
  ): Promise<CardSection> {
    // Generate sections based on MCP tool capabilities
    switch (sectionType) {
      case "available-tools":
        const tools = this.mcpConfig.getAllTools();
        return {
          id: "available-tools",
          type: "list",
          title: "Available MCP Tools",
          content: tools.map(tool => ({
            name: tool.name,
            description: tool.description,
            server: tool.serverName
          })),
          priority: 1,
          metadata: {}
        };
      
      default:
        throw new Error(`Unsupported section type: ${sectionType}`);
    }
  }

  validateContent(content: CardContent): boolean {
    // Validate MCP tool results
    return content.sections.some(section => 
      section.type === "mcp-result" && section.content
    );
  }

  getSupportedSectionTypes(): string[] {
    return ["mcp-result", "tool-info", "available-tools"];
  }
}
```

#### 12.3.2 MCP Tool Card Renderer

```typescript
import React from 'react';
import { CardSection } from '../abstractions/interfaces';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { AlertTriangle, CheckCircle, Tool } from 'lucide-react';

interface MCPToolResultRendererProps {
  section: CardSection;
  onRetry?: () => void;
  onRunTool?: (toolName: string, args: any) => void;
}

export function MCPToolResultRenderer({ 
  section, 
  onRetry, 
  onRunTool 
}: MCPToolResultRendererProps) {
  const { content, metadata } = section;
  const isError = metadata?.isError;

  if (section.type === "mcp-result") {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Tool size={16} />
          <span className="font-medium">{metadata?.toolName}</span>
          <Badge variant="secondary">{metadata?.serverName}</Badge>
          {isError ? (
            <AlertTriangle size={16} className="text-destructive" />
          ) : (
            <CheckCircle size={16} className="text-green-600" />
          )}
        </div>
        
        <div className="border rounded-lg p-4 bg-muted/50">
          {Array.isArray(content) ? (
            content.map((item, index) => (
              <div key={index} className="mb-2">
                {item.type === 'text' && (
                  <pre className="whitespace-pre-wrap font-mono text-sm">
                    {item.text}
                  </pre>
                )}
                {item.type === 'json' && (
                  <pre className="whitespace-pre-wrap font-mono text-sm bg-background p-2 rounded">
                    {JSON.stringify(item.data, null, 2)}
                  </pre>
                )}
              </div>
            ))
          ) : (
            <div>{content}</div>
          )}
        </div>
        
        {isError && onRetry && (
          <Button 
            variant="outline" 
            size="sm" 
            onClick={onRetry}
            className="flex items-center gap-2"
          >
            <RefreshCw size={14} />
            Retry Tool
          </Button>
        )}
      </div>
    );
  }

  if (section.type === "available-tools") {
    return (
      <div className="space-y-2">
        {content.map((tool: any, index: number) => (
          <div 
            key={index}
            className="border rounded-lg p-3 hover:bg-muted/50 cursor-pointer"
            onClick={() => onRunTool?.(tool.name, {})}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">{tool.name}</div>
                <div className="text-sm text-muted-foreground">
                  {tool.description}
                </div>
              </div>
              <Badge variant="outline">{tool.server}</Badge>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return null;
}
```

#### 12.3.3 MCP Integration in Generic Session

```typescript
// Update GenericSession to support MCP tools
export interface GenericSessionProps {
  contentProvider: ContentProvider;
  mcpProvider?: MCPContentProvider; // Optional MCP integration
  initialPrompt?: string;
  sessionConfig: SessionConfiguration;
  onComplete?: (stats: SessionStats) => void;
  onError?: (error: Error) => void;
}

export function GenericSession({ 
  contentProvider, 
  mcpProvider, 
  initialPrompt, 
  sessionConfig,
  onComplete,
  onError 
}: GenericSessionProps) {
  const [availableTools, setAvailableTools] = useState<MCPTool[]>([]);
  
  useEffect(() => {
    if (mcpProvider) {
      // Load available MCP tools
      const tools = MCPConfig.getInstance().getAllTools();
      setAvailableTools(tools);
    }
  }, [mcpProvider]);

  const handleToolExecution = async (toolName: string, args: any) => {
    if (!mcpProvider) return;
    
    try {
      const toolCard = await mcpProvider.generateContent(toolName, args);
      // Add tool result card to session
      addCardToSession(toolCard);
    } catch (error) {
      onError?.(error as Error);
    }
  };

  const renderCustomSection = (section: CardSection) => {
    if (section.type === "mcp-result" || section.type === "available-tools") {
      return (
        <MCPToolResultRenderer
          section={section}
          onRetry={() => {
            // Retry tool execution
            const toolName = section.metadata?.toolName;
            if (toolName) {
              handleToolExecution(toolName, {});
            }
          }}
          onRunTool={handleToolExecution}
        />
      );
    }
    return null;
  };

  return (
    <div className="generic-session">
      {/* Standard session UI */}
      <GenericCard
        content={currentCard}
        actions={cardActions}
        renderCustomSection={renderCustomSection}
        theme={sessionConfig.theme}
      />
      
      {/* MCP Tools Panel */}
      {mcpProvider && availableTools.length > 0 && (
        <div className="mcp-tools-panel">
          <h3>Available Tools</h3>
          {availableTools.map(tool => (
            <Button
              key={tool.name}
              variant="outline"
              onClick={() => handleToolExecution(tool.name, {})}
            >
              {tool.name}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
```

### 12.4 Configuration and Setup

#### 12.4.1 MCP Configuration Interface

```typescript
// MCP configuration types for UI
export interface MCPConfigurationUI {
  servers: Array<{
    name: string;
    type: 'stdio' | 'sse' | 'http-stream';
    enabled: boolean;
    // Type-specific fields
    command?: string;
    args?: string[];
    url?: string;
    headers?: Record<string, string>;
    timeout?: number;
  }>;
}

export const defaultMCPConfig: MCPConfigurationUI = {
  servers: [
    {
      name: "filesystem",
      type: "stdio",
      enabled: true,
      command: "npx",
      args: ["@modelcontextprotocol/server-filesystem", "/path/to/allowed/files"]
    },
    {
      name: "brave-search",
      type: "stdio", 
      enabled: false,
      command: "npx",
      args: ["@modelcontextprotocol/server-brave-search"]
    }
  ]
};
```

#### 12.4.2 Configuration Management Hook

```typescript
export function useMCPConfig() {
  const [config, setConfig] = useState<MCPConfigurationUI>(defaultMCPConfig);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  const updateConfig = async (newConfig: MCPConfigurationUI) => {
    setLoading(true);
    setError('');
    
    try {
      const mcpConfig = MCPConfig.getInstance();
      await mcpConfig.updateConfiguration(JSON.stringify({
        servers: newConfig.servers.filter(s => s.enabled).map(s => ({
          name: s.name,
          type: s.type,
          ...(s.type === 'stdio' ? {
            command: s.command,
            args: s.args
          } : {
            url: s.url,
            headers: s.headers,
            timeout: s.timeout
          })
        }))
      }));
      
      setConfig(newConfig);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Configuration failed');
    } finally {
      setLoading(false);
    }
  };

  const getServerStatus = () => {
    return MCPConfig.getInstance().getServersStatus();
  };

  return {
    config,
    loading,
    error,
    updateConfig,
    getServerStatus
  };
}
```

### 12.5 Example Usage Scenarios

#### 12.5.1 Code Analysis Agent with MCP Tools

```typescript
const codeAnalysisSession = (
  <GenericSession
    contentProvider={new CodeContentProvider()}
    mcpProvider={new MCPContentProvider()}
    initialPrompt="src/components/LearningCard.tsx"
    sessionConfig={{
      name: "Code Analysis with Tools",
      maxCacheSize: 50,
      enableProgressiveLoading: true,
      enableAssetGeneration: false,
      supportedGestures: ["swipe", "doubleTap"],
      theme: codeExplorerTheme
    }}
    onComplete={(stats) => console.log("Analysis complete:", stats)}
  />
);

// With MCP tools configured:
// - filesystem.read_file - Read source files
// - filesystem.search_files - Search codebase
// - brave-search.web_search - Search documentation
// - git.get_diff - Get code changes
```

#### 12.5.2 Research Assistant with Web Search

```typescript
const researchSession = (
  <GenericSession
    contentProvider={new ResearchContentProvider()}
    mcpProvider={new MCPContentProvider()}
    initialPrompt="Quantum computing trends 2025"
    sessionConfig={{
      name: "Research Assistant",
      maxCacheSize: 30,
      enableProgressiveLoading: true,
      enableAssetGeneration: true,
      supportedGestures: ["swipe", "doubleTap", "longPress"],
      theme: researchTheme
    }}
  />
);

// With MCP tools:
// - brave-search.web_search - Web search
// - arxiv.search_papers - Academic papers
// - wikipedia.get_article - Wikipedia articles
// - summarizer.create_summary - Content summarization
```

### 12.6 Migration Integration

The MCP client integration fits into the existing migration phases:

#### Phase 6: MCP Integration (Week 6-7)

**Step 6.1: MCP Client Implementation**
- Implement TypeScript MCP client classes
- Create configuration management system
- Add error handling and health monitoring
- Implement transport layers (stdio, SSE, HTTP)

**Step 6.2: Content Provider Integration**
- Create MCPContentProvider class
- Implement custom section renderers
- Add tool execution capabilities
- Create configuration UI components

**Step 6.3: Session Integration**
- Update GenericSession with MCP support
- Add tool discovery and routing
- Implement tool execution workflow
- Create debugging and monitoring tools

**Files to Create**:
- `src/mcp/MCPClientBase.ts`
- `src/mcp/MCPClientLocal.ts`
- `src/mcp/MCPClientRemote.ts`
- `src/mcp/MCPConfig.ts`
- `src/providers/MCPContentProvider.ts`
- `src/components/mcp/MCPToolResultRenderer.tsx`
- `src/hooks/useMCPConfig.ts`

### 12.7 Benefits of MCP Integration

1. **Dynamic Tool Discovery**: Agents can discover and use external tools without code changes
2. **Extensible Capabilities**: Easy integration with file systems, web APIs, databases
3. **Standardized Protocol**: Uses established MCP standard for tool integration
4. **Security**: Isolated tool execution with proper error handling
5. **Flexibility**: Support for both local and remote tool providers
6. **Scalability**: Can handle multiple tool servers simultaneously

The MCP integration transforms the abstracted UI platform into a powerful agent framework capable of interacting with external systems and tools, significantly expanding the potential use cases beyond content display to active tool usage and automation.

## 13. Agent Implementation Module

### 13.1 Overview

The Agent Implementation Module provides a complete autonomous AI agent system based on Agent Zero architecture, translated to TypeScript and integrated with the UI abstraction layer. This enables the creation of sophisticated AI agents that can reason, use tools, and interact with users through the card-based interface.

### 13.2 Agent Core Architecture (TypeScript Translation)

#### 13.2.1 Core Interfaces and Types

```typescript
// Core agent message types
export interface UserMessage {
  message: string;
  attachments?: string[];
  systemMessage?: string[];
}

export interface AgentResponse {
  message: string;
  breakLoop?: boolean;
  additional?: Record<string, any>;
}

export interface LoopData {
  iteration: number;
  system: string[];
  userMessage?: HistoryMessage;
  historyOutput: OutputMessage[];
  extrasTemporary: Map<string, MessageContent>;
  extrasPersistent: Map<string, MessageContent>;
  lastResponse: string;
  paramsTemporary: Record<string, any>;
  paramsPersistent: Record<string, any>;
}

// Tool system interfaces
export interface ToolRequest {
  toolName: string;
  toolMethod?: string;
  toolArgs: Record<string, any>;
}

export interface ToolResponse {
  message: string;
  breakLoop?: boolean;
  additional?: Record<string, any>;
}

// Extension system
export interface ExtensionPoint {
  name: string;
  phase: 'before' | 'after' | 'during';
  priority: number;
}

export interface AgentConfig {
  chatModel: ModelConfig;
  utilityModel: ModelConfig;
  embeddingsModel: ModelConfig;
  browserModel: ModelConfig;
  mcpServers: string;
  profile?: string;
  memorySubdir?: string;
  knowledgeSubdirs: string[];
  browserHttpHeaders?: Record<string, string>;
  codeExecSshEnabled: boolean;
  additional: Record<string, any>;
}

export interface ModelConfig {
  type: ModelType;
  provider: string;
  name: string;
  apiBase?: string;
  ctxLength?: number;
  vision?: boolean;
  limitRequests?: number;
  kwargs?: Record<string, any>;
}

export enum ModelType {
  CHAT = 'chat',
  UTILITY = 'utility',
  EMBEDDINGS = 'embeddings',
  BROWSER = 'browser'
}
```

#### 13.2.2 Agent Context Management

```typescript
import { EventEmitter } from 'events';

export enum AgentContextType {
  USER = 'user',
  SYSTEM = 'system',
  BACKGROUND = 'background'
}

export class AgentContext extends EventEmitter {
  private static contexts: Map<string, AgentContext> = new Map();
  private static counter: number = 0;

  public readonly id: string;
  public readonly config: AgentConfig;
  public readonly log: AgentLog;
  public agent0: Agent;
  public task?: DeferredTask;
  public paused: boolean = false;
  public streamingAgent?: Agent;
  public type: AgentContextType;

  constructor(
    config: AgentConfig,
    id?: string,
    log?: AgentLog,
    agent0?: Agent,
    type: AgentContextType = AgentContextType.USER
  ) {
    super();
    this.id = id || AgentContext.generateId();
    this.config = config;
    this.log = log || new AgentLog();
    this.agent0 = agent0 || new Agent(0, this.config, this);
    this.type = type;
    
    AgentContext.contexts.set(this.id, this);
  }

  static generateId(): string {
    return `ctx_${++AgentContext.counter}_${Date.now()}`;
  }

  static get(id: string): AgentContext | undefined {
    return AgentContext.contexts.get(id);
  }

  static getAll(): AgentContext[] {
    return Array.from(AgentContext.contexts.values());
  }

  static remove(id: string): AgentContext | undefined {
    const context = AgentContext.contexts.get(id);
    if (context) {
      context.killProcess();
      AgentContext.contexts.delete(id);
    }
    return context;
  }

  async communicate(
    message: UserMessage, 
    broadcastLevel: number = 1
  ): Promise<string> {
    this.paused = false;
    const currentAgent = this.getAgent();
    
    if (this.task && this.task.isAlive()) {
      // Handle intervention during active task
      let interventionAgent = currentAgent;
      while (interventionAgent && broadcastLevel > 0) {
        interventionAgent.intervention = message;
        broadcastLevel--;
        interventionAgent = interventionAgent.getSuperior();
      }
      
      // Wait for current task to handle intervention
      await this.task.waitForIntervention();
    } else {
      // Start new conversation chain
      this.task = this.runTask(
        this.processChain.bind(this),
        currentAgent,
        message
      );
    }

    return this.task.getResult();
  }

  private async processChain(agent: Agent, message: UserMessage): Promise<string> {
    try {
      agent.addUserMessage(message);
      return await agent.monologue();
    } catch (error) {
      this.log.error('Agent chain processing failed', error);
      throw error;
    }
  }

  getAgent(): Agent {
    return this.agent0;
  }

  reset(): void {
    this.killProcess();
    this.log.reset();
    this.agent0 = new Agent(0, this.config, this);
    this.streamingAgent = undefined;
    this.paused = false;
    this.emit('reset');
  }

  killProcess(): void {
    if (this.task) {
      this.task.kill();
      this.task = undefined;
    }
    this.emit('killed');
  }

  pause(): void {
    this.paused = true;
    this.emit('paused');
  }

  resume(): void {
    this.paused = false;
    this.emit('resumed');
  }
}
```

#### 13.2.3 Agent Core Implementation

```typescript
export class Agent extends EventEmitter {
  private static readonly DATA_NAME_SUPERIOR = "_superior";
  private static readonly DATA_NAME_SUBORDINATE = "_subordinate";
  private static readonly DATA_NAME_CTX_WINDOW = "ctx_window";

  public readonly number: number;
  public readonly agentName: string;
  public readonly config: AgentConfig;
  public readonly context: AgentContext;
  public readonly history: AgentHistory;
  public lastUserMessage?: HistoryMessage;
  public intervention?: UserMessage;
  public data: Map<string, any> = new Map();
  public loopData?: LoopData;

  constructor(
    number: number,
    config: AgentConfig,
    context?: AgentContext
  ) {
    super();
    this.number = number;
    this.agentName = `A${this.number}`;
    this.config = config;
    this.context = context || new AgentContext(config);
    this.history = new AgentHistory(this);
  }

  async monologue(): Promise<string> {
    while (true) {
      try {
        this.loopData = new LoopData({
          userMessage: this.lastUserMessage
        });

        await this.callExtensions('monologue_start', {
          loopData: this.loopData
        });

        while (true) { // Message processing loop
          this.context.streamingAgent = this;
          this.loopData.iteration++;

          await this.callExtensions('message_loop_start', {
            loopData: this.loopData
          });

          // Build and execute LLM call
          const prompt = await this.preparePrompt(this.loopData);
          
          await this.callExtensions('before_main_llm_call', {
            loopData: this.loopData,
            prompt
          });

          const { response: agentResponse, reasoning } = await this.callChatModel({
            messages: prompt,
            responseCallback: this.createStreamCallback(),
            reasoningCallback: this.createReasoningCallback()
          });

          await this.handleIntervention(agentResponse);

          // Process agent response and execute tools
          this.addAIResponse(agentResponse);
          const toolsResult = await this.processTools(agentResponse);
          
          if (toolsResult) { // Final response available
            await this.callExtensions('monologue_end', {
              loopData: this.loopData,
              result: toolsResult
            });
            return toolsResult; // Break execution loop
          }
        }
      } catch (error) {
        if (error instanceof InterventionException) {
          continue; // Handle intervention, continue loop
        } else if (error instanceof RepairableException) {
          // Forward to LLM for potential self-repair
          const errorMsg = this.formatError(error);
          this.addWarning(errorMsg);
          continue;
        } else if (error instanceof HandledException) {
          throw error; // End loop
        } else {
          // Critical exception - end loop
          this.handleCriticalException(error);
          throw error;
        }
      }
    }
  }

  private createStreamCallback() {
    return async (chunk: string, full: string) => {
      await this.handleIntervention();

      if (chunk === full) {
        this.emit('responseStart');
      }

      // Pass to extensions for processing/filtering
      const streamData = { chunk, full };
      await this.callExtensions('response_stream_chunk', {
        loopData: this.loopData,
        streamData
      });

      // Stream filtered content
      if (streamData.chunk) {
        this.emit('responseChunk', streamData.chunk);
      }

      await this.handleResponseStream(streamData.full);
    };
  }

  private createReasoningCallback() {
    return async (chunk: string, full: string) => {
      const streamData = { chunk, full };
      await this.callExtensions('reasoning_stream_chunk', {
        loopData: this.loopData,
        streamData
      });
      
      this.emit('reasoningChunk', streamData.chunk);
    };
  }

  async processTools(message: string): Promise<string | null> {
    const toolRequest = this.parseToolRequest(message);
    
    if (!toolRequest) {
      return null; // No tool request found
    }

    const { toolName, toolMethod, toolArgs } = toolRequest;
    let tool: AgentTool | null = null;

    // Try MCP tools first, then local tools
    try {
      const mcpTool = MCPConfig.getInstance().getTool(`${toolName}${toolMethod ? ':' + toolMethod : ''}`);
      if (mcpTool) {
        tool = new MCPAgentTool(this, toolName, toolMethod, toolArgs, message, this.loopData!);
      }
    } catch (error) {
      this.context.log.warn(`Failed to get MCP tool '${toolName}': ${error}`);
    }

    if (!tool) {
      tool = this.getTool(toolName, toolMethod, toolArgs, message, this.loopData!);
    }

    if (tool) {
      await this.handleIntervention();
      
      await this.callExtensions('tool_execute_before', {
        toolArgs,
        toolName: tool.name,
        tool
      });

      await tool.beforeExecution(toolArgs);
      const response = await tool.execute(toolArgs);
      await tool.afterExecution(response, toolArgs);

      await this.callExtensions('tool_execute_after', {
        response,
        toolName: tool.name,
        tool
      });

      if (response.breakLoop) {
        return response.message;
      }
    }

    return null;
  }

  private parseToolRequest(message: string): ToolRequest | null {
    try {
      // Simple JSON extraction pattern - in real implementation would be more robust
      const jsonMatch = message.match(/\{[^}]*"tool_name"[^}]*\}/);
      if (!jsonMatch) return null;

      const parsed = JSON.parse(jsonMatch[0]);
      const rawToolName = parsed.tool_name || '';
      const toolArgs = parsed.tool_args || {};

      let toolName = rawToolName;
      let toolMethod: string | undefined;

      if (rawToolName.includes(':')) {
        [toolName, toolMethod] = rawToolName.split(':', 2);
      }

      return { toolName, toolMethod, toolArgs };
    } catch (error) {
      return null;
    }
  }

  async preparePrompt(loopData: LoopData): Promise<ChatMessage[]> {
    // Build system prompt
    const systemParts: string[] = [...loopData.system];
    
    await this.callExtensions('system_prompt', {
      systemPrompt: systemParts,
      loopData
    });

    const systemText = systemParts.join('\n\n');
    
    // Get history for prompt
    loopData.historyOutput = this.history.getOutput();
    
    // Build full prompt
    const messages: ChatMessage[] = [
      { role: 'system', content: systemText },
      ...this.convertHistoryToMessages(loopData.historyOutput)
    ];

    // Store context window info for monitoring
    const fullText = messages.map(m => m.content).join('\n');
    this.setData(Agent.DATA_NAME_CTX_WINDOW, {
      text: fullText,
      tokens: this.approximateTokens(fullText)
    });

    return messages;
  }

  private convertHistoryToMessages(history: OutputMessage[]): ChatMessage[] {
    return history.map(msg => ({
      role: msg.role as 'user' | 'assistant' | 'system',
      content: msg.content
    }));
  }

  async callChatModel({
    messages,
    responseCallback,
    reasoningCallback
  }: {
    messages: ChatMessage[];
    responseCallback?: (chunk: string, full: string) => Promise<void>;
    reasoningCallback?: (chunk: string, full: string) => Promise<void>;
  }): Promise<{ response: string; reasoning?: string }> {
    const model = this.getChatModel();
    
    return await model.unifiedCall({
      messages,
      responseCallback,
      reasoningCallback,
      rateLimiterCallback: this.rateLimiterCallback.bind(this)
    });
  }

  async callUtilityModel(
    system: string, 
    message: string, 
    callback?: (chunk: string, full: string) => Promise<void>
  ): Promise<string> {
    const model = this.getUtilityModel();
    
    const callData = {
      model,
      system,
      message,
      callback,
      background: false
    };

    await this.callExtensions('util_model_call_before', { callData });

    const { response } = await callData.model.unifiedCall({
      systemMessage: callData.system,
      userMessage: callData.message,
      responseCallback: callData.callback
    });

    return response;
  }

  private getChatModel(): AIModel {
    return ModelFactory.getChatModel(
      this.config.chatModel.provider,
      this.config.chatModel.name,
      this.config.chatModel
    );
  }

  private getUtilityModel(): AIModel {
    return ModelFactory.getUtilityModel(
      this.config.utilityModel.provider,
      this.config.utilityModel.name,
      this.config.utilityModel
    );
  }

  async handleIntervention(progress: string = ''): Promise<void> {
    while (this.context.paused) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    if (this.intervention) {
      const msg = this.intervention;
      this.intervention = undefined;

      if (progress.trim()) {
        this.addAIResponse(progress); // Save current progress
      }

      // Add intervention to history
      this.addUserMessage(msg, true);
      throw new InterventionException(msg);
    }
  }

  async callExtensions(
    extensionPoint: string, 
    data: Record<string, any>
  ): Promise<void> {
    const extensions = await ExtensionLoader.load(extensionPoint, this);
    
    for (const extension of extensions) {
      try {
        await extension.execute(data);
      } catch (error) {
        this.context.log.warn(`Extension ${extension.constructor.name} failed at ${extensionPoint}:`, error);
      }
    }
  }

  // Data management methods
  setData(key: string, value: any): void {
    this.data.set(key, value);
  }

  getData<T = any>(key: string): T | undefined {
    return this.data.get(key);
  }

  // History management methods
  addUserMessage(message: UserMessage, intervention: boolean = false): void {
    this.lastUserMessage = this.history.addMessage(false, {
      content: message.message,
      attachments: message.attachments,
      systemMessage: message.systemMessage,
      intervention
    });
  }

  addAIResponse(content: string, additional?: Record<string, any>): void {
    this.history.addMessage(true, {
      content,
      ...additional
    });
  }

  addToolResult(toolName: string, result: string, additional?: Record<string, any>): void {
    this.history.addToolResult(toolName, result, additional);
  }

  addWarning(warning: string): void {
    this.history.addWarning(warning);
  }

  // Tool management
  getTool(
    name: string,
    method?: string,
    args?: Record<string, any>,
    message?: string,
    loopData?: LoopData
  ): AgentTool | null {
    return ToolRegistry.getTool(this, name, method, args, message, loopData);
  }

  // Utility methods
  private approximateTokens(text: string): number {
    // Simple approximation - in real implementation would use proper tokenizer
    return Math.ceil(text.length / 4);
  }

  private formatError(error: Error): string {
    return `Error: ${error.message}\n\nPlease try a different approach.`;
  }

  private handleCriticalException(error: Error): void {
    this.context.log.error('Critical agent exception:', error);
    this.emit('criticalError', error);
  }

  private async handleResponseStream(full: string): Promise<void> {
    // Process the full response as needed
    this.emit('responseUpdate', full);
  }

  private async rateLimiterCallback(): Promise<void> {
    // Implement rate limiting logic
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  // Agent hierarchy methods
  getSuperior(): Agent | undefined {
    return this.getData(Agent.DATA_NAME_SUPERIOR);
  }

  getSubordinate(): Agent | undefined {
    return this.getData(Agent.DATA_NAME_SUBORDINATE);
  }

  createSubordinate(configOverride?: Partial<AgentConfig>): Agent {
    const subConfig = { ...this.config, ...configOverride };
    const subordinate = new Agent(this.number + 1, subConfig, this.context);
    
    subordinate.setData(Agent.DATA_NAME_SUPERIOR, this);
    this.setData(Agent.DATA_NAME_SUBORDINATE, subordinate);
    
    return subordinate;
  }
}
```

#### 13.2.4 Tool System Implementation

```typescript
export abstract class AgentTool {
  public readonly agent: Agent;
  public readonly name: string;
  public readonly method?: string;
  public readonly args: Record<string, any>;
  public readonly message: string;
  public readonly loopData: LoopData;
  protected log?: any;

  constructor(
    agent: Agent,
    name: string,
    method: string | undefined,
    args: Record<string, any>,
    message: string,
    loopData: LoopData
  ) {
    this.agent = agent;
    this.name = name;
    this.method = method;
    this.args = args;
    this.message = message;
    this.loopData = loopData;
  }

  abstract execute(kwargs: Record<string, any>): Promise<ToolResponse>;

  async beforeExecution(kwargs: Record<string, any>): Promise<void> {
    console.log(`${this.agent.agentName}: Using tool '${this.name}'`);
    this.log = this.getLogObject();
  }

  async afterExecution(
    response: ToolResponse, 
    kwargs: Record<string, any>
  ): Promise<void> {
    const sanitizedText = this.sanitizeString(response.message.trim());
    this.agent.addToolResult(this.name, sanitizedText, response.additional);
    console.log(`Response from tool '${this.name}': ${sanitizedText.slice(0, 100)}...`);
  }

  protected getLogObject(): any {
    // Create log object for this tool execution
    return {
      timestamp: new Date().toISOString(),
      tool: this.name,
      method: this.method,
      args: this.args
    };
  }

  protected sanitizeString(text: string): string {
    // Basic string sanitization
    return text.replace(/[\x00-\x1F\x7F]/g, '');
  }
}

// Tool registry for managing available tools
export class ToolRegistry {
  private static tools: Map<string, typeof AgentTool> = new Map();

  static register(name: string, toolClass: typeof AgentTool): void {
    this.tools.set(name, toolClass);
  }

  static getTool(
    agent: Agent,
    name: string,
    method?: string,
    args?: Record<string, any>,
    message?: string,
    loopData?: LoopData
  ): AgentTool | null {
    const ToolClass = this.tools.get(name);
    if (ToolClass) {
      return new ToolClass(
        agent,
        name,
        method,
        args || {},
        message || '',
        loopData || new LoopData()
      );
    }
    return null;
  }

  static getAvailableTools(): string[] {
    return Array.from(this.tools.keys());
  }
}

// Example tool implementations
export class EchoTool extends AgentTool {
  async execute(kwargs: Record<string, any>): Promise<ToolResponse> {
    const message = kwargs.message || 'No message provided';
    
    return {
      message: `Echo: ${message}`,
      breakLoop: false,
      additional: { originalMessage: message }
    };
  }
}

export class ThinkTool extends AgentTool {
  async execute(kwargs: Record<string, any>): Promise<ToolResponse> {
    const thought = kwargs.thought || 'No thought provided';
    
    // Add thinking to agent's internal state
    this.agent.setData('lastThought', thought);
    
    return {
      message: `I'm thinking: ${thought}`,
      breakLoop: false,
      additional: { thought, timestamp: new Date().toISOString() }
    };
  }
}

export class CompleteTool extends AgentTool {
  async execute(kwargs: Record<string, any>): Promise<ToolResponse> {
    const summary = kwargs.summary || 'Task completed';
    
    return {
      message: summary,
      breakLoop: true, // End the conversation
      additional: { completed: true, summary }
    };
  }
}

// Register default tools
ToolRegistry.register('echo', EchoTool);
ToolRegistry.register('think', ThinkTool);
ToolRegistry.register('complete', CompleteTool);
```

#### 13.2.5 Extension System Implementation

```typescript
export abstract class Extension {
  public readonly agent: Agent;
  public readonly kwargs: Record<string, any>;

  constructor(agent: Agent, kwargs: Record<string, any> = {}) {
    this.agent = agent;
    this.kwargs = kwargs;
  }

  abstract execute(data: Record<string, any>): Promise<void>;
}

export class ExtensionLoader {
  private static extensions: Map<string, typeof Extension[]> = new Map();

  static register(extensionPoint: string, extensionClass: typeof Extension): void {
    const existing = this.extensions.get(extensionPoint) || [];
    existing.push(extensionClass);
    this.extensions.set(extensionPoint, existing);
  }

  static async load(extensionPoint: string, agent: Agent): Promise<Extension[]> {
    const extensionClasses = this.extensions.get(extensionPoint) || [];
    return extensionClasses.map(ExtClass => new ExtClass(agent));
  }
}

// Example extensions
export class SystemPromptExtension extends Extension {
  async execute({ systemPrompt, loopData }: Record<string, any>): Promise<void> {
    if (Array.isArray(systemPrompt)) {
      systemPrompt.push(`You are ${this.agent.agentName}, an AI assistant.`);
      
      if (loopData?.iteration > 0) {
        systemPrompt.push(`This is iteration ${loopData.iteration} of our conversation.`);
      }
    }
  }
}

export class HistoryCompressionExtension extends Extension {
  async execute({ loopData }: Record<string, any>): Promise<void> {
    if (loopData?.iteration > 10) {
      // Compress history if conversation is getting long
      await this.agent.history.compressHistory();
    }
  }
}

export class ContextWindowExtension extends Extension {
  async execute({ loopData }: Record<string, any>): Promise<void> {
    const ctxWindow = this.agent.getData(Agent.DATA_NAME_CTX_WINDOW);
    if (ctxWindow?.tokens > 50000) { // Context getting full
      this.agent.context.log.warn('Context window approaching limit');
      // Could trigger history compression or other mitigation
    }
  }
}

// Register default extensions
ExtensionLoader.register('system_prompt', SystemPromptExtension);
ExtensionLoader.register('message_loop_start', HistoryCompressionExtension);
ExtensionLoader.register('before_main_llm_call', ContextWindowExtension);
```

#### 13.2.6 Exception Classes

```typescript
export class InterventionException extends Error {
  public readonly userMessage: UserMessage;

  constructor(userMessage: UserMessage) {
    super('User intervention');
    this.name = 'InterventionException';
    this.userMessage = userMessage;
  }
}

export class RepairableException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepairableException';
  }
}

export class HandledException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HandledException';
  }
}

export class RateLimitException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitException';
  }
}
```

### 13.3 Integration with Abstraction Layer

#### 13.3.1 Agent Content Provider

```typescript
export class AgentContentProvider implements ContentProvider {
  name = "agent-conversation";
  private agentContext: AgentContext;

  constructor(config: AgentConfig) {
    this.agentContext = new AgentContext(config);
  }

  async generateContent(prompt: string, options?: any): Promise<CardContent> {
    const userMessage: UserMessage = {
      message: prompt,
      attachments: options?.attachments || [],
      systemMessage: options?.systemMessage || []
    };

    try {
      const response = await this.agentContext.communicate(userMessage);
      
      return {
        id: crypto.randomUUID(),
        title: `Agent Response - ${new Date().toLocaleTimeString()}`,
        sections: [
          {
            id: "agent-response",
            type: "agent-conversation",
            title: "Agent Response",
            content: response,
            priority: 1,
            metadata: {
              agentId: this.agentContext.agent0.agentName,
              contextId: this.agentContext.id,
              timestamp: new Date().toISOString()
            }
          },
          {
            id: "conversation-history",
            type: "agent-history",
            title: "Conversation History",
            content: this.agentContext.agent0.history.getRecentMessages(5),
            priority: 2,
            metadata: {
              totalMessages: this.agentContext.agent0.history.getMessageCount()
            }
          }
        ],
        metadata: {
          agentContext: this.agentContext.id,
          prompt: prompt,
          modelConfig: this.agentContext.config.chatModel
        },
        createdAt: new Date(),
        lastModified: new Date()
      };
    } catch (error) {
      throw new Error(`Agent conversation failed: ${error}`);
    }
  }

  async generateSection(
    cardId: string,
    sectionType: string,
    context: any
  ): Promise<CardSection> {
    switch (sectionType) {
      case "agent-status":
        return {
          id: "agent-status",
          type: "agent-info",
          title: "Agent Status",
          content: {
            contextId: this.agentContext.id,
            agentName: this.agentContext.agent0.agentName,
            paused: this.agentContext.paused,
            hasActiveTask: !!this.agentContext.task?.isAlive(),
            messageCount: this.agentContext.agent0.history.getMessageCount()
          },
          priority: 1,
          metadata: {}
        };
        
      case "available-tools":
        return {
          id: "available-tools",
          type: "tool-list",
          title: "Available Tools",
          content: ToolRegistry.getAvailableTools().map(name => ({
            name,
            description: `Tool: ${name}`
          })),
          priority: 2,
          metadata: {}
        };
        
      default:
        throw new Error(`Unsupported section type: ${sectionType}`);
    }
  }

  validateContent(content: CardContent): boolean {
    return content.sections.some(section => 
      section.type === "agent-conversation" && section.content
    );
  }

  getSupportedSectionTypes(): string[] {
    return ["agent-conversation", "agent-history", "agent-status", "tool-list"];
  }

  // Agent-specific methods
  getAgentContext(): AgentContext {
    return this.agentContext;
  }

  pauseAgent(): void {
    this.agentContext.pause();
  }

  resumeAgent(): void {
    this.agentContext.resume();
  }

  resetAgent(): void {
    this.agentContext.reset();
  }

  async interruptAgent(message: UserMessage): Promise<void> {
    await this.agentContext.communicate(message, 1);
  }
}
```

#### 13.3.2 Agent Card Renderers

```typescript
import React, { useState, useRef, useEffect } from 'react';
import { CardSection } from '../abstractions/interfaces';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Textarea } from './ui/textarea';
import { ScrollArea } from './ui/scroll-area';
import { 
  Brain, 
  MessageCircle, 
  Pause, 
  Play, 
  RefreshCw, 
  Send,
  Bot,
  User,
  Zap
} from 'lucide-react';

interface AgentConversationRendererProps {
  section: CardSection;
  onSendMessage?: (message: string) => void;
  onPauseAgent?: () => void;
  onResumeAgent?: () => void;
  onResetAgent?: () => void;
}

export function AgentConversationRenderer({ 
  section, 
  onSendMessage,
  onPauseAgent,
  onResumeAgent,
  onResetAgent
}: AgentConversationRendererProps) {
  const [inputMessage, setInputMessage] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-scroll to bottom when new content arrives
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [section.content]);

  const handleSendMessage = () => {
    if (inputMessage.trim() && onSendMessage) {
      onSendMessage(inputMessage.trim());
      setInputMessage('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (section.type === "agent-conversation") {
    return (
      <div className="space-y-4">
        {/* Agent Response Display */}
        <div className="border rounded-lg bg-muted/30">
          <div className="flex items-center gap-2 p-3 border-b bg-muted/50">
            <Bot size={16} className="text-primary" />
            <span className="font-medium">
              Agent {section.metadata?.agentId}
            </span>
            <Badge variant="outline" className="ml-auto">
              {section.metadata?.timestamp && new Date(section.metadata.timestamp).toLocaleTimeString()}
            </Badge>
          </div>
          
          <ScrollArea className="h-64 p-4" ref={scrollRef}>
            <div className="prose prose-sm max-w-none">
              <pre className="whitespace-pre-wrap font-sans text-sm">
                {section.content}
              </pre>
            </div>
          </ScrollArea>
        </div>

        {/* Agent Controls */}
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onPauseAgent}
            className="flex items-center gap-2"
          >
            <Pause size={14} />
            Pause
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onResumeAgent}
            className="flex items-center gap-2"
          >
            <Play size={14} />
            Resume
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onResetAgent}
            className="flex items-center gap-2"
          >
            <RefreshCw size={14} />
            Reset
          </Button>
        </div>

        {/* Message Input */}
        <div className="space-y-2">
          <Textarea
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type your message to the agent..."
            className="min-h-[80px]"
          />
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">
              Press Enter to send, Shift+Enter for new line
            </span>
            <Button
              onClick={handleSendMessage}
              disabled={!inputMessage.trim() || isStreaming}
              size="sm"
              className="flex items-center gap-2"
            >
              <Send size={14} />
              Send Message
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (section.type === "agent-history") {
    const messages = Array.isArray(section.content) ? section.content : [];
    
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 mb-3">
          <MessageCircle size={16} />
          <span className="font-medium">Conversation History</span>
          <Badge variant="secondary">
            {section.metadata?.totalMessages || messages.length} messages
          </Badge>
        </div>
        
        <ScrollArea className="h-48">
          <div className="space-y-3">
            {messages.map((msg: any, index: number) => (
              <div key={index} className="flex gap-3">
                <div className="flex-shrink-0">
                  {msg.role === 'user' ? (
                    <User size={16} className="text-blue-600" />
                  ) : (
                    <Bot size={16} className="text-green-600" />
                  )}
                </div>
                <div className="flex-1 space-y-1">
                  <div className="text-sm font-medium">
                    {msg.role === 'user' ? 'User' : 'Agent'}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {msg.content}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>
    );
  }

  if (section.type === "agent-info") {
    const info = section.content as any;
    
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Brain size={16} />
          <span className="font-medium">Agent Information</span>
        </div>
        
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="text-sm font-medium">Status</div>
            <Badge variant={info.paused ? "destructive" : "default"}>
              {info.paused ? 'Paused' : 'Active'}
            </Badge>
          </div>
          
          <div className="space-y-1">
            <div className="text-sm font-medium">Agent Name</div>
            <div className="text-sm text-muted-foreground">{info.agentName}</div>
          </div>
          
          <div className="space-y-1">
            <div className="text-sm font-medium">Messages</div>
            <div className="text-sm text-muted-foreground">{info.messageCount}</div>
          </div>
          
          <div className="space-y-1">
            <div className="text-sm font-medium">Task Status</div>
            <Badge variant={info.hasActiveTask ? "default" : "secondary"}>
              {info.hasActiveTask ? 'Running' : 'Idle'}
            </Badge>
          </div>
        </div>
      </div>
    );
  }

  if (section.type === "tool-list") {
    const tools = Array.isArray(section.content) ? section.content : [];
    
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Zap size={16} />
          <span className="font-medium">Available Tools</span>
        </div>
        
        <div className="grid gap-2">
          {tools.map((tool: any, index: number) => (
            <div key={index} className="border rounded p-3 hover:bg-muted/50">
              <div className="font-medium text-sm">{tool.name}</div>
              <div className="text-xs text-muted-foreground">
                {tool.description}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
```

#### 13.3.3 Agent Session Integration

```typescript
// Enhanced Generic Session with Agent support
export interface AgentSessionProps {
  agentConfig: AgentConfig;
  mcpProvider?: MCPContentProvider;
  initialPrompt?: string;
  sessionConfig: SessionConfiguration;
  onComplete?: (stats: SessionStats) => void;
  onError?: (error: Error) => void;
}

export function AgentSession({ 
  agentConfig,
  mcpProvider,
  initialPrompt,
  sessionConfig,
  onComplete,
  onError 
}: AgentSessionProps) {
  const [agentProvider] = useState(() => new AgentContentProvider(agentConfig));
  const [currentCard, setCurrentCard] = useState<CardContent | null>(null);
  const [isAgentActive, setIsAgentActive] = useState(false);

  useEffect(() => {
    if (initialPrompt) {
      handleSendMessage(initialPrompt);
    }
  }, [initialPrompt]);

  const handleSendMessage = async (message: string) => {
    try {
      setIsAgentActive(true);
      const card = await agentProvider.generateContent(message);
      setCurrentCard(card);
    } catch (error) {
      onError?.(error as Error);
    } finally {
      setIsAgentActive(false);
    }
  };

  const handleAgentControl = {
    pause: () => agentProvider.pauseAgent(),
    resume: () => agentProvider.resumeAgent(),
    reset: () => {
      agentProvider.resetAgent();
      setCurrentCard(null);
    },
    interrupt: async (message: string) => {
      await agentProvider.interruptAgent({ message });
    }
  };

  const renderCustomSection = (section: CardSection) => {
    if (section.type.startsWith('agent-')) {
      return (
        <AgentConversationRenderer
          section={section}
          onSendMessage={handleSendMessage}
          onPauseAgent={handleAgentControl.pause}
          onResumeAgent={handleAgentControl.resume}
          onResetAgent={handleAgentControl.reset}
        />
      );
    }
    
    // Handle MCP sections if MCP provider is available
    if (mcpProvider && (section.type === "mcp-result" || section.type === "available-tools")) {
      return (
        <MCPToolResultRenderer
          section={section}
          onRetry={() => {
            const toolName = section.metadata?.toolName;
            if (toolName) {
              handleSendMessage(`Use tool ${toolName} again`);
            }
          }}
          onRunTool={(toolName, args) => {
            handleSendMessage(`Use tool ${toolName} with args: ${JSON.stringify(args)}`);
          }}
        />
      );
    }
    
    return null;
  };

  return (
    <div className="agent-session">
      {currentCard ? (
        <GenericCard
          content={currentCard}
          actions={{
            onSwipeUp: () => handleAgentControl.pause(),
            onSwipeDown: () => handleSendMessage("Continue our conversation"),
            onSwipeLeft: () => handleAgentControl.reset(),
            onSwipeRight: () => handleSendMessage("What can you help me with?"),
            onDoubleTap: (content, location) => {
              handleSendMessage("Tell me more about this");
            }
          }}
          renderCustomSection={renderCustomSection}
          theme={sessionConfig.theme}
        />
      ) : (
        <div className="flex items-center justify-center h-64 text-muted-foreground">
          <div className="text-center">
            <Brain size={48} className="mx-auto mb-4" />
            <div>Agent is ready. Send a message to start the conversation.</div>
          </div>
        </div>
      )}
      
      {/* Agent Status Indicator */}
      <div className="mt-4 flex items-center gap-2">
        <Badge variant={isAgentActive ? "default" : "secondary"}>
          {isAgentActive ? 'Agent Thinking...' : 'Agent Ready'}
        </Badge>
        <Button
          variant="outline"
          size="sm"
          onClick={handleAgentControl.reset}
          className="ml-auto"
        >
          New Conversation
        </Button>
      </div>
    </div>
  );
}
```

### 13.4 Agent Configuration and Setup

#### 13.4.1 Agent Configuration Hook

```typescript
export function useAgentConfig() {
  const [config, setConfig] = useState<AgentConfig>({
    chatModel: {
      type: ModelType.CHAT,
      provider: 'openai',
      name: 'gpt-4',
      ctxLength: 128000,
      vision: true
    },
    utilityModel: {
      type: ModelType.UTILITY,
      provider: 'openai',
      name: 'gpt-3.5-turbo',
      ctxLength: 16000
    },
    embeddingsModel: {
      type: ModelType.EMBEDDINGS,
      provider: 'openai',
      name: 'text-embedding-3-small'
    },
    browserModel: {
      type: ModelType.BROWSER,
      provider: 'openai',
      name: 'gpt-4-vision-preview',
      vision: true
    },
    mcpServers: '[]',
    knowledgeSubdirs: ['default', 'custom'],
    codeExecSshEnabled: true,
    additional: {}
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  const updateConfig = async (newConfig: Partial<AgentConfig>) => {
    setLoading(true);
    setError('');
    
    try {
      const updatedConfig = { ...config, ...newConfig };
      setConfig(updatedConfig);
      
      // Validate configuration
      await validateAgentConfig(updatedConfig);
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Configuration failed');
    } finally {
      setLoading(false);
    }
  };

  return {
    config,
    loading,
    error,
    updateConfig
  };
}

async function validateAgentConfig(config: AgentConfig): Promise<void> {
  // Validate model configurations
  if (!config.chatModel.provider || !config.chatModel.name) {
    throw new Error('Chat model configuration is incomplete');
  }
  
  if (!config.utilityModel.provider || !config.utilityModel.name) {
    throw new Error('Utility model configuration is incomplete');
  }
  
  // Validate MCP servers if provided
  if (config.mcpServers) {
    try {
      JSON.parse(config.mcpServers);
    } catch (error) {
      throw new Error('Invalid MCP servers configuration JSON');
    }
  }
}
```

### 13.5 Example Usage Scenarios

#### 13.5.1 Research Assistant Agent

```typescript
const researchAssistantSession = (
  <AgentSession
    agentConfig={{
      ...defaultAgentConfig,
      profile: "research_assistant",
      chatModel: {
        type: ModelType.CHAT,
        provider: 'anthropic',
        name: 'claude-3-sonnet',
        ctxLength: 200000
      }
    }}
    mcpProvider={new MCPContentProvider()}
    initialPrompt="I need help researching quantum computing applications in machine learning"
    sessionConfig={{
      name: "Research Assistant",
      maxCacheSize: 20,
      enableProgressiveLoading: true,
      enableAssetGeneration: true,
      supportedGestures: ["swipe", "doubleTap"],
      theme: researchTheme
    }}
    onComplete={(stats) => console.log("Research session complete:", stats)}
  />
);
```

#### 13.5.2 Code Review Agent

```typescript
const codeReviewSession = (
  <AgentSession
    agentConfig={{
      ...defaultAgentConfig,
      profile: "code_reviewer",
      chatModel: {
        type: ModelType.CHAT,
        provider: 'openai',
        name: 'gpt-4',
        ctxLength: 128000,
        vision: true
      },
      additional: {
        codeAnalysisEnabled: true,
        supportedLanguages: ['typescript', 'javascript', 'python', 'rust']
      }
    }}
    mcpProvider={new MCPContentProvider()}
    initialPrompt="Please review this TypeScript React component for best practices and potential improvements"
    sessionConfig={{
      name: "Code Reviewer",
      maxCacheSize: 15,
      enableProgressiveLoading: true,
      enableAssetGeneration: false,
      supportedGestures: ["swipe", "doubleTap", "longPress"],
      theme: codeReviewTheme
    }}
  />
);
```

#### 13.5.3 Personal Assistant Agent

```typescript
const personalAssistantSession = (
  <AgentSession
    agentConfig={{
      ...defaultAgentConfig,
      profile: "personal_assistant",
      mcpServers: JSON.stringify([
        {
          name: "calendar",
          type: "stdio",
          command: "npx",
          args: ["@mcp/calendar-server"]
        },
        {
          name: "email",
          type: "sse",
          url: "https://email-mcp.example.com/mcp"
        }
      ])
    }}
    mcpProvider={new MCPContentProvider()}
    initialPrompt="Help me organize my schedule for next week"
    sessionConfig={{
      name: "Personal Assistant",
      maxCacheSize: 25,
      enableProgressiveLoading: true,
      enableAssetGeneration: true,
      supportedGestures: ["swipe", "doubleTap"],
      theme: assistantTheme
    }}
  />
);
```

### 13.6 Migration Integration

The Agent implementation integrates with the existing migration phases:

#### Phase 7: Agent System Integration (Week 7-8)

**Step 7.1: Core Agent Implementation**
- Implement TypeScript agent core classes
- Create agent context management system
- Add tool system and extension architecture
- Implement history management and compression

**Step 7.2: UI Integration**
- Create AgentContentProvider class
- Implement agent-specific card renderers
- Add agent session management components
- Create agent configuration interfaces

**Step 7.3: Advanced Features**
- Add multi-agent support (agent hierarchy)
- Implement real-time intervention system
- Create agent monitoring and debugging tools
- Add agent profile and customization system

**Files to Create**:
- `src/agents/Agent.ts`
- `src/agents/AgentContext.ts`
- `src/agents/AgentHistory.ts`
- `src/agents/tools/AgentTool.ts`
- `src/agents/extensions/Extension.ts`
- `src/providers/AgentContentProvider.ts`
- `src/components/agents/AgentConversationRenderer.tsx`
- `src/components/agents/AgentSession.tsx`
- `src/hooks/useAgentConfig.ts`

### 13.7 Benefits of Agent Integration

1. **Autonomous Reasoning**: Full AI agent capabilities with continuous reasoning loops
2. **Tool Integration**: Seamless integration with both local tools and MCP external tools
3. **Real-time Interaction**: User intervention and guidance during agent execution
4. **Extensible Architecture**: Plugin system for customizing agent behavior
5. **Multi-Modal Support**: Vision and text processing capabilities
6. **Context Management**: Intelligent conversation history and context window management
7. **Error Recovery**: Self-repair capabilities with hierarchical exception handling
8. **Scalable Design**: Support for complex multi-agent workflows

The Agent implementation transforms the platform into a complete autonomous AI agent system while maintaining the intuitive card-based user interface, enabling sophisticated AI interactions through familiar UI patterns.

## Conclusion

The abstraction of UI logic from learning-specific functionality, combined with MCP client integration, represents a significant architectural improvement that enables the creation of multiple specialized agents while maintaining code reusability and consistency. The proposed phased approach ensures minimal disruption to existing functionality while systematically building the foundation for future agent development.

The key success factors are:

1. **Maintaining existing learning functionality** during the migration
2. **Creating clear, well-documented abstractions** that are easy to understand and extend
3. **Implementing comprehensive testing** to ensure reliability across different content types
4. **Following the established patterns** from the card stack refactoring and progressive loading implementations
5. **Seamless MCP integration** enabling dynamic tool discovery and execution

By following this plan, the system will evolve from a learning-specific application to a flexible platform for creating various types of content-driven agents with external tool capabilities, significantly expanding its potential use cases and value proposition.