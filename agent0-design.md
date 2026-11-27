# Agent Zero Design Document: Basic AI Agent Implementation

## Overview

This document provides a comprehensive blueprint for implementing a basic AI agent system based on the Agent Zero architecture. It covers the core patterns, components, and workflows necessary to build an autonomous AI agent capable of reasoning, tool execution, and continuous interaction.

## Architecture Overview

The Agent Zero system follows a layered, event-driven architecture with clear separation of concerns:

```
┌─────────────────────────────────────────────────────────────────┐
│                     User Interface Layer                       │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │   WebUI / API Endpoints / Communication Interfaces        │ │
│  └─────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────┐
│                   Agent Context Layer                          │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │              AgentContext                                   │ │
│  │  - Session Management    - Task Coordination                │ │
│  │  - Logging System       - Agent Lifecycle                  │ │
│  │  - Context Switching    - Resource Management              │ │
│  └─────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────┐
│                      Agent Core Layer                          │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                    Agent                                    │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │ │
│  │  │  Monologue  │  │   Tool      │  │    Extension        │  │ │
│  │  │   Engine    │  │  System     │  │     System          │  │ │
│  │  └─────────────┘  └─────────────┘  └─────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────┐
│                 Supporting Systems Layer                       │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │   History   │  │    Model    │  │       Utilities         │ │
│  │  Management │  │  Integration │  │  (Files, Tokens, etc.) │ │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## Core Components

### 1. AgentContext - Session Management

**File**: `agent.py:38-223`

The context system manages agent sessions, lifecycle, and cross-session state:

```python
class AgentContext:
    _contexts: dict[str, "AgentContext"] = {}  # Global context registry
    _counter: int = 0
    
    def __init__(self, config: "AgentConfig", id: str = None, ...):
        self.id = id or AgentContext.generate_id()
        self.config = config
        self.log = log or Log.Log()
        self.agent0 = agent0 or Agent(0, self.config, self)
        self.task: DeferredTask = None
        self.paused = False
        
    def communicate(self, msg: "UserMessage", broadcast_level: int = 1):
        # Main entry point for user interactions
        self.paused = False
        current_agent = self.get_agent()
        
        if self.task and self.task.is_alive():
            # Handle intervention during active task
            intervention_agent = current_agent
            while intervention_agent and broadcast_level != 0:
                intervention_agent.intervention = msg
                broadcast_level -= 1
        else:
            # Start new conversation chain
            self.task = self.run_task(self._process_chain, current_agent, msg)
```

**Key Design Patterns:**
- **Registry Pattern**: Global context management
- **Factory Pattern**: Context creation and ID generation
- **Observer Pattern**: Task and lifecycle management
- **Chain of Responsibility**: Message processing chain

### 2. Agent Configuration

**File**: `agent.py:226-242`

Configuration system using dataclasses for type safety and validation:

```python
@dataclass
class AgentConfig:
    chat_model: models.ModelConfig
    utility_model: models.ModelConfig
    embeddings_model: models.ModelConfig
    browser_model: models.ModelConfig
    mcp_servers: str
    profile: str = ""
    memory_subdir: str = ""
    knowledge_subdirs: list[str] = field(default_factory=lambda: ["default", "custom"])
    browser_http_headers: dict[str, str] = field(default_factory=dict)
    code_exec_ssh_enabled: bool = True
    additional: Dict[str, Any] = field(default_factory=dict)
```

**Configuration Loading**: `initialize.py:7-118`

```python
def initialize_agent():
    current_settings = settings.get_settings()
    
    # Model configurations from settings
    chat_llm = models.ModelConfig(
        type=models.ModelType.CHAT,
        provider=current_settings["chat_model_provider"],
        name=current_settings["chat_model_name"],
        api_base=current_settings["chat_model_api_base"],
        ctx_length=current_settings["chat_model_ctx_length"],
        vision=current_settings["chat_model_vision"],
        limit_requests=current_settings["chat_model_rl_requests"],
        kwargs=_normalize_model_kwargs(current_settings["chat_model_kwargs"]),
    )
    
    # Agent configuration assembly
    config = AgentConfig(
        chat_model=chat_llm,
        utility_model=utility_llm,
        embeddings_model=embedding_llm,
        browser_model=browser_llm,
        profile=current_settings["agent_profile"],
        mcp_servers=current_settings["mcp_servers"],
    )
```

### 3. Agent Core - The Reasoning Engine

**File**: `agent.py:281-864`

The main agent class implementing the reasoning and execution loop:

```python
class Agent:
    DATA_NAME_SUPERIOR = "_superior"
    DATA_NAME_SUBORDINATE = "_subordinate"
    DATA_NAME_CTX_WINDOW = "ctx_window"
    
    def __init__(self, number: int, config: AgentConfig, context: AgentContext = None):
        self.number = number
        self.agent_name = f"A{self.number}"
        self.config = config
        self.context = context or AgentContext(config=config, agent0=self)
        self.history = history.History(self)
        self.last_user_message: history.Message = None
        self.intervention: UserMessage = None
        self.data: dict[str, Any] = {}  # Free data object for tools
        
    async def monologue(self):
        """Main reasoning loop - the heart of the agent system"""
        while True:
            try:
                self.loop_data = LoopData(user_message=self.last_user_message)
                await self.call_extensions("monologue_start", loop_data=self.loop_data)
                
                while True:  # Message processing loop
                    self.context.streaming_agent = self
                    self.loop_data.iteration += 1
                    
                    await self.call_extensions("message_loop_start", loop_data=self.loop_data)
                    
                    # Build and execute LLM call
                    prompt = await self.prepare_prompt(loop_data=self.loop_data)
                    await self.call_extensions("before_main_llm_call", loop_data=self.loop_data)
                    
                    agent_response, _reasoning = await self.call_chat_model(
                        messages=prompt,
                        response_callback=stream_callback,
                        reasoning_callback=reasoning_callback,
                    )
                    
                    await self.handle_intervention(agent_response)
                    
                    # Process agent response and execute tools
                    self.hist_add_ai_response(agent_response)
                    tools_result = await self.process_tools(agent_response)
                    if tools_result:  # Final response available
                        return tools_result  # Break execution loop
```

**Key Design Features:**
- **Infinite Loop Architecture**: Continuous reasoning until task completion
- **Intervention Handling**: Real-time user interruption support
- **Streaming Support**: Real-time response streaming to UI
- **Extension Points**: Hooks for customization throughout the loop
- **History Management**: Automatic conversation tracking

### 4. Tool System Architecture

**File**: `python/helpers/tool.py:16-58`

Abstract base class for all agent tools:

```python
class Tool:
    def __init__(self, agent: Agent, name: str, method: str, args: dict, 
                 message: str, loop_data: LoopData, **kwargs):
        self.agent = agent
        self.name = name
        self.method = method  # Optional method within tool
        self.args = args
        self.loop_data = loop_data
        self.message = message

    @abstractmethod
    async def execute(self, **kwargs) -> Response:
        pass

    async def before_execution(self, **kwargs):
        # Logging and preparation
        PrintStyle(...).print(f"{self.agent.agent_name}: Using tool '{self.name}'")
        self.log = self.get_log_object()
        
    async def after_execution(self, response: Response, **kwargs):
        # Result processing and history integration
        text = sanitize_string(response.message.strip())
        self.agent.hist_add_tool_result(self.name, text, **(response.additional or {}))
        PrintStyle(...).print(f"Response from tool '{self.name}'")
```

**Tool Discovery and Execution**: `agent.py:727-807`

```python
async def process_tools(self, msg: str):
    tool_request = extract_tools.json_parse_dirty(msg)
    
    if tool_request is not None:
        raw_tool_name = tool_request.get("tool_name", "")
        tool_args = tool_request.get("tool_args", {})
        
        # Parse tool name and method
        if ":" in raw_tool_name:
            tool_name, tool_method = raw_tool_name.split(":", 1)
        
        # Try MCP tools first, then local tools
        tool = None
        try:
            mcp_tool_candidate = mcp_helper.MCPConfig.get_instance().get_tool(
                self, tool_name
            )
            if mcp_tool_candidate:
                tool = mcp_tool_candidate
        except Exception as e:
            PrintStyle(...).print(f"Failed to get MCP tool '{tool_name}': {e}")
        
        if not tool:
            tool = self.get_tool(
                name=tool_name, method=tool_method, args=tool_args, 
                message=msg, loop_data=self.loop_data
            )
        
        if tool:
            await self.handle_intervention()
            await tool.before_execution(**tool_args)
            await self.call_extensions("tool_execute_before", tool_args=tool_args, tool_name=tool_name)
            
            response = await tool.execute(**tool_args)
            
            await self.call_extensions("tool_execute_after", response=response, tool_name=tool_name)
            await tool.after_execution(response)
            
            if response.break_loop:
                return response.message
```

### 5. Extension System

**File**: `python/helpers/extension.py:8-60`

Plugin architecture for customizing agent behavior:

```python
class Extension:
    def __init__(self, agent: "Agent", **kwargs):
        self.agent = agent
        self.kwargs = kwargs

    @abstractmethod
    async def execute(self, **kwargs) -> Any:
        pass

async def call_extensions(extension_point: str, agent: "Agent" = None, **kwargs):
    # Load default extensions
    defaults = await _get_extensions("python/extensions/" + extension_point)
    classes = defaults
    
    # Load agent-specific extensions if profile is set
    if agent and agent.config.profile:
        agentics = await _get_extensions("agents/" + agent.config.profile + "/extensions/" + extension_point)
        if agentics:
            # Merge, with agent extensions overriding defaults
            unique = {}
            for cls in defaults + agentics:
                unique[_get_file_from_module(cls.__module__)] = cls
            classes = sorted(unique.values(), key=lambda cls: _get_file_from_module(cls.__module__))
    
    # Execute all extensions for this point
    for cls in classes:
        await cls(agent=agent).execute(**kwargs)
```

**Extension Points Available**:
- `agent_init`: Agent initialization
- `monologue_start`: Before reasoning loop begins
- `message_loop_start`: Start of each message iteration
- `before_main_llm_call`: Before LLM invocation
- `reasoning_stream_chunk`: During reasoning stream
- `response_stream_chunk`: During response stream
- `tool_execute_before/after`: Around tool execution
- `hist_add_before`: Before adding to history
- `system_prompt`: System prompt building
- `monologue_end`: After reasoning completes

### 6. History Management System

**File**: `python/helpers/history.py:42-50`

Advanced conversation history with compression and context management:

```python
class History:
    def __init__(self, agent: Agent):
        self.agent = agent
        # Complex history management with topics, compression, and token limits
        
    def add_message(self, ai: bool, content: MessageContent, tokens: int = 0):
        # Add message with automatic topic detection and organization
        
    def output(self) -> list[OutputMessage]:
        # Return formatted history for LLM consumption
        
    def compress_history(self):
        # Intelligent history compression to manage context length
```

**History Features**:
- **Topic Segmentation**: Automatic conversation topic detection
- **Intelligent Compression**: Context-aware history summarization  
- **Token Management**: Automatic token counting and limit enforcement
- **Multi-format Output**: Support for different LLM input formats

### 7. Message Processing Pipeline

**File**: `agent.py:245-267`

Message containers and processing data:

```python
@dataclass
class UserMessage:
    message: str
    attachments: list[str] = field(default_factory=list[str])
    system_message: list[str] = field(default_factory=list[str])

class LoopData:
    def __init__(self, **kwargs):
        self.iteration = -1
        self.system = []  # System prompt components
        self.user_message: history.Message = None
        self.history_output: list[history.OutputMessage] = []
        self.extras_temporary: OrderedDict[str, history.MessageContent] = OrderedDict()
        self.extras_persistent: OrderedDict[str, history.MessageContent] = OrderedDict()
        self.last_response = ""
        self.params_temporary: dict = {}
        self.params_persistent: dict = {}
```

## Key Implementation Patterns

### 1. Async/Await Throughout

All operations are fully asynchronous to support:
- Non-blocking tool execution
- Real-time streaming responses
- Concurrent extension processing
- Intervention handling during long operations

```python
# Example: Tool execution with intervention checking
async def execute_tool(self, tool, **kwargs):
    await self.handle_intervention()  # Check for user interruption
    await tool.before_execution(**kwargs)
    await self.handle_intervention()  # Check again
    
    response = await tool.execute(**kwargs)
    await self.handle_intervention()  # Final check
    
    await tool.after_execution(response)
    return response
```

### 2. Exception Handling Strategy

**File**: `agent.py:269-278, 487-515`

Hierarchical exception handling for different failure modes:

```python
# Exception hierarchy for different agent states
class InterventionException(Exception):
    """Skips rest of message loop iteration"""
    pass

class HandledException(Exception):
    """Not forwarded to LLM, ends message loop"""
    pass

# Exception handling in main loop
try:
    # Agent reasoning and tool execution
    pass
except InterventionException:
    pass  # Handle intervention, continue loop
except RepairableException as e:
    # Forward to LLM for potential self-repair
    msg = {"message": errors.format_error(e)}
    await self.call_extensions("error_format", msg=msg)
    self.hist_add_warning(msg["message"])
except Exception as e:
    # Critical exception - end loop
    self.handle_critical_exception(e)
```

### 3. Streaming and Real-time Updates

**File**: `agent.py:337-366`

Real-time response streaming with extension filtering:

```python
async def stream_callback(chunk: str, full: str):
    await self.handle_intervention()  # Allow real-time interruption
    
    if chunk == full:
        printer.print("Response: ")  # Start of response indicator
    
    # Pass to extensions for processing/filtering
    stream_data = {"chunk": chunk, "full": full}
    await self.call_extensions(
        "response_stream_chunk", loop_data=self.loop_data, stream_data=stream_data
    )
    
    # Stream filtered content
    if stream_data.get("chunk"):
        printer.stream(stream_data["chunk"])
    
    # Use potentially modified full text for processing
    await self.handle_response_stream(stream_data["full"])
```

### 4. Resource Management

**File**: `agent.py:157-204`

Proper lifecycle management for contexts and tasks:

```python
class AgentContext:
    def reset(self):
        self.kill_process()  # Clean up running tasks
        self.log.reset()     # Clear logs
        self.agent0 = Agent(0, self.config, self)  # Fresh agent
        self.streaming_agent = None
        self.paused = False
        
    def kill_process(self):
        if self.task:
            self.task.kill()  # Terminate background tasks
            
    @staticmethod
    def remove(id: str):
        context = AgentContext._contexts.pop(id, None)
        if context and context.task:
            context.task.kill()  # Clean up on removal
        return context
```

## Advanced Features

### 1. Multi-Agent Architecture

**File**: `agent.py:283-285`

Support for hierarchical agent relationships:

```python
class Agent:
    DATA_NAME_SUPERIOR = "_superior"      # Parent agent reference
    DATA_NAME_SUBORDINATE = "_subordinate"  # Child agent reference
    
    # Agent can spawn sub-agents for complex tasks
    def create_subordinate_agent(self, config_override=None):
        sub_config = self.config.copy()
        if config_override:
            sub_config.update(config_override)
        
        subordinate = Agent(self.number + 1, sub_config, self.context)
        subordinate.set_data(Agent.DATA_NAME_SUPERIOR, self)
        self.set_data(Agent.DATA_NAME_SUBORDINATE, subordinate)
        return subordinate
```

### 2. Context Window Management

**File**: `agent.py:476-483`

Automatic context length tracking and management:

```python
async def prepare_prompt(self, loop_data: LoopData):
    # Build full prompt
    full_prompt = [SystemMessage(content=system_text), *history_langchain]
    full_text = ChatPromptTemplate.from_messages(full_prompt).format()
    
    # Store context window info for monitoring
    self.set_data(Agent.DATA_NAME_CTX_WINDOW, {
        "text": full_text,
        "tokens": tokens.approximate_tokens(full_text),
    })
    
    return full_prompt
```

### 3. Intervention System

**File**: `agent.py:709-721`

Real-time user intervention during agent execution:

```python
async def handle_intervention(self, progress: str = ""):
    while self.context.paused:
        await asyncio.sleep(0.1)  # Wait if paused
        
    if self.intervention:  # User sent intervention message
        msg = self.intervention
        self.intervention = None  # Clear intervention
        
        if progress.strip():
            self.hist_add_ai_response(progress)  # Save current progress
            
        # Add intervention to history
        self.hist_add_user_message(msg, intervention=True)
        raise InterventionException(msg)  # Break current loop iteration
```

### 4. Model Integration

**File**: `agent.py:615-700`

Flexible model system supporting multiple providers:

```python
def get_chat_model(self):
    return models.get_chat_model(
        self.config.chat_model.provider,
        self.config.chat_model.name,
        model_config=self.config.chat_model,
        **self.config.chat_model.build_kwargs(),
    )

async def call_chat_model(self, messages, response_callback=None, reasoning_callback=None):
    model = self.get_chat_model()
    
    response, reasoning = await model.unified_call(
        messages=messages,
        reasoning_callback=reasoning_callback,
        response_callback=response_callback,
        rate_limiter_callback=self.rate_limiter_callback,
    )
    
    return response, reasoning

async def call_utility_model(self, system: str, message: str, callback=None):
    """Separate utility model for internal tasks"""
    model = self.get_utility_model()
    
    call_data = {
        "model": model, "system": system, "message": message, 
        "callback": callback, "background": False,
    }
    await self.call_extensions("util_model_call_before", call_data=call_data)
    
    response, _ = await call_data["model"].unified_call(
        system_message=call_data["system"],
        user_message=call_data["message"],
        response_callback=stream_callback,
    )
    
    return response
```

## Implementation Guidelines

### 1. Core Setup Process

```python
# 1. Initialize configuration
def setup_agent():
    config = initialize_agent()  # Load from settings
    
    # 2. Create agent context
    context = AgentContext(config=config, type=AgentContextType.USER)
    
    # 3. Start communication
    user_message = UserMessage(
        message="Hello, I need help with a task",
        attachments=[],
        system_message=[]
    )
    
    # 4. Begin conversation
    task = context.communicate(user_message)
    result = await task.result()
    
    return result
```

### 2. Custom Tool Development

```python
from python.helpers.tool import Tool, Response

class CustomTool(Tool):
    async def execute(self, **kwargs):
        # Access agent state
        agent_data = self.agent.data
        
        # Process tool arguments
        param1 = self.args.get("param1", "default")
        param2 = self.args.get("param2", {})
        
        # Perform tool operation
        result = await self.perform_operation(param1, param2)
        
        # Check for user intervention
        await self.agent.handle_intervention()
        
        # Return result
        return Response(
            message=f"Tool completed: {result}",
            break_loop=False,  # Set True to end conversation
            additional={"metadata": "optional"}
        )
    
    async def perform_operation(self, param1, param2):
        # Tool-specific logic here
        return "operation result"
```

### 3. Extension Development

```python
from python.helpers.extension import Extension

class CustomExtension(Extension):
    async def execute(self, **kwargs):
        # Access extension point context
        loop_data = kwargs.get("loop_data")
        system_prompt = kwargs.get("system_prompt", [])
        
        # Modify agent behavior
        if loop_data and loop_data.iteration > 5:
            system_prompt.append("You are now in extended mode.")
        
        # Store state in agent data
        self.agent.set_data("custom_extension_state", {
            "iterations": loop_data.iteration if loop_data else 0
        })
```

### 4. History Integration

```python
# Add custom entries to conversation history
def log_custom_event(agent, event_type, content):
    # Add to persistent extras (survives loop iterations)
    agent.loop_data.extras_persistent[f"custom_{event_type}"] = {
        "type": event_type,
        "content": content,
        "timestamp": datetime.now().isoformat()
    }
    
    # Or add to temporary extras (cleared each iteration)
    agent.loop_data.extras_temporary[f"temp_{event_type}"] = content
```

### 5. Error Handling Patterns

```python
from python.helpers.errors import RepairableException

async def safe_operation(agent):
    try:
        result = await risky_operation()
        return result
    except SpecificError as e:
        # Repairable error - let agent try to fix it
        raise RepairableException(f"Operation failed: {e}. Please try alternative approach.")
    except CriticalError as e:
        # Critical error - log and terminate
        agent.context.log.log(type="error", content=str(e))
        raise HandledException(e)
```

## Best Practices

### 1. Async Programming

- Always use `await` for potentially blocking operations
- Check for intervention regularly during long operations
- Use proper exception handling for async operations
- Implement timeouts for external service calls

### 2. Resource Management

- Clean up resources in finally blocks
- Use context managers where appropriate
- Monitor memory usage in long-running conversations
- Implement proper logging for debugging

### 3. Extension Design

- Keep extensions focused on single responsibilities
- Use descriptive extension point names
- Handle missing data gracefully
- Document extension interfaces clearly

### 4. Tool Development

- Validate input parameters thoroughly
- Provide meaningful error messages
- Support intervention during execution
- Return structured response data

### 5. Testing Strategies

- Mock external dependencies
- Test intervention scenarios
- Validate conversation flow
- Performance test with long conversations

## Common Patterns

### 1. Stateful Tool Operations

```python
class StatefulTool(Tool):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Initialize tool state
        if not self.agent.get_data(f"{self.name}_state"):
            self.agent.set_data(f"{self.name}_state", {})
    
    async def execute(self, **kwargs):
        state = self.agent.get_data(f"{self.name}_state")
        
        # Use and update state
        state["last_operation"] = kwargs.get("operation")
        state["call_count"] = state.get("call_count", 0) + 1
        
        self.agent.set_data(f"{self.name}_state", state)
        
        return Response(message=f"Operation {state['call_count']} completed")
```

### 2. Multi-step Tool Workflows

```python
class WorkflowTool(Tool):
    async def execute(self, **kwargs):
        step = kwargs.get("step", 1)
        
        if step == 1:
            result = await self.step_one()
            return Response(
                message=f"Step 1 complete. Next: use {self.name} with step=2",
                break_loop=False
            )
        elif step == 2:
            result = await self.step_two()
            return Response(
                message="Workflow completed successfully",
                break_loop=True  # End conversation
            )
```

### 3. Context-aware Extensions

```python
class ContextExtension(Extension):
    async def execute(self, system_prompt=[], loop_data=None, **kwargs):
        # Adapt based on conversation context
        if loop_data and loop_data.iteration > 10:
            system_prompt.append("You are in extended conversation mode.")
        
        # Check for specific conversation patterns
        recent_history = self.agent.history.get_recent(5)
        if self.contains_error_pattern(recent_history):
            system_prompt.append("Focus on error resolution.")
    
    def contains_error_pattern(self, history):
        # Analyze conversation for error patterns
        return any("error" in msg.get("content", "").lower() for msg in history)
```

## Conclusion

The Agent Zero architecture provides a robust foundation for building autonomous AI agents with the following key strengths:

1. **Modular Design**: Clean separation of concerns with well-defined interfaces
2. **Extension System**: Flexible plugin architecture for customization
3. **Async Architecture**: Full support for concurrent operations and real-time interaction
4. **Resource Management**: Proper lifecycle management and cleanup
5. **Tool Integration**: Unified interface for both local and remote tools
6. **History Management**: Intelligent conversation tracking and compression
7. **Multi-Model Support**: Flexible integration with various AI providers
8. **Intervention Support**: Real-time user control and guidance
9. **Error Recovery**: Hierarchical exception handling with self-repair capabilities
10. **Scalable Context**: Support for long-running conversations and complex tasks

This design enables building sophisticated AI agents capable of autonomous reasoning, tool usage, and extended interaction while maintaining transparency and user control throughout the process.