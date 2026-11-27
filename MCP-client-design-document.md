# MCP Client Design Document: Agent Zero Implementation

## Overview

This document provides a comprehensive guide for implementing an MCP (Model Context Protocol) client based on the architecture found in Agent Zero. The MCP client enables AI agents to dynamically connect to external tool providers, extending their capabilities without modifying core code.

## Architecture Overview

The Agent Zero MCP client implementation follows a layered architecture:

```
┌─────────────────────────────────────────────────────────────────┐
│                        Agent Layer                              │
│  ┌─────────────────┐    ┌──────────────────────────────────────┐ │
│  │   agent.py      │────│        process_tools()              │ │
│  │                 │    │   - Tool discovery and routing      │ │
│  └─────────────────┘    └──────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────┐
│                    MCP Handler Layer                            │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │              mcp_handler.py                                 │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │ │
│  │  │  MCPConfig  │  │  MCPTool    │  │   MCPServer*        │  │ │
│  │  │ (Singleton) │  │ (Wrapper)   │  │ (Local/Remote)      │  │ │
│  │  └─────────────┘  └─────────────┘  └─────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────┐
│                   MCP Client Layer                              │
│  ┌─────────────────┐                ┌─────────────────────────┐ │
│  │ MCPClientLocal  │                │   MCPClientRemote       │ │
│  │  - Stdio comms  │                │   - SSE/HTTP comms      │ │
│  │  - Process mgmt │                │   - Network transport   │ │
│  └─────────────────┘                └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────┐
│                  MCP Protocol Layer                             │
│              (External mcp library)                            │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │  ClientSession  │  │ stdio_client    │  │   sse_client    │ │
│  │                 │  │                 │  │                 │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## Core Components

### 1. MCPConfig (Singleton Pattern)

**File**: `python/helpers/mcp_handler.py:373-780`

The central configuration manager that handles multiple MCP servers:

```python
class MCPConfig(BaseModel):
    servers: list[MCPServer] = Field(default_factory=list)
    disconnected_servers: list[dict[str, Any]] = Field(default_factory=list)
    
    @classmethod
    def get_instance(cls) -> "MCPConfig":
        # Singleton implementation
        
    @classmethod
    def update(cls, config_str: str) -> Any:
        # Parse JSON configuration and initialize servers
```

**Key Responsibilities:**
- Singleton management of MCP servers
- Configuration parsing and validation
- Tool discovery and routing
- Server status tracking
- Thread-safe operations using locks

**Implementation Patterns:**
- **Singleton Pattern**: Ensures single instance across application
- **Factory Pattern**: Creates appropriate server types (Local/Remote)
- **Strategy Pattern**: Different server types with unified interface

### 2. MCPServer Hierarchy

**File**: `python/helpers/mcp_handler.py:213-362`

Polymorphic server implementations using Pydantic discriminated unions:

```python
MCPServer = Annotated[
    Union[
        Annotated[MCPServerRemote, Tag("MCPServerRemote")],
        Annotated[MCPServerLocal, Tag("MCPServerLocal")],
    ],
    Discriminator(_determine_server_type),
]
```

#### MCPServerLocal
- **Communication**: Standard I/O with subprocess
- **Use Case**: Local executables (Python scripts, Node.js apps)
- **Configuration**: command, args, env variables
- **Threading**: Thread-safe with locks

#### MCPServerRemote  
- **Communication**: HTTP/SSE or Streaming HTTP
- **Use Case**: Network-based services
- **Configuration**: URL, headers, timeouts, SSL verification
- **Transport Options**: SSE (Server-Sent Events) or Streaming HTTP

**Key Design Patterns:**
- **Template Method**: Unified interface with specialized implementations
- **Adapter Pattern**: Adapts different communication protocols
- **Dependency Injection**: Client instances injected into servers

### 3. MCPClient Base Architecture

**File**: `python/helpers/mcp_handler.py:785-979`

Abstract base class with session management:

```python
class MCPClientBase(ABC):
    def __init__(self, server: Union[MCPServerLocal, MCPServerRemote]):
        self.server = server
        self.tools: List[dict[str, Any]] = []
        self.error: str = ""
        self.log: List[str] = []

    @abstractmethod
    async def _create_stdio_transport(self, current_exit_stack: AsyncExitStack):
        # Transport creation strategy
        
    async def _execute_with_session(self, coro_func: Callable, read_timeout_seconds=60):
        # Session lifecycle management
```

**Key Design Principles:**
- **Resource Management**: AsyncExitStack for proper cleanup
- **Session Isolation**: Each operation creates new session
- **Error Handling**: Comprehensive exception management
- **Timeout Handling**: Configurable timeouts for operations

#### MCPClientLocal Implementation

**File**: `python/helpers/mcp_handler.py:981-1024`

```python
class MCPClientLocal(MCPClientBase):
    async def _create_stdio_transport(self, current_exit_stack):
        server_params = StdioServerParameters(
            command=server.command,
            args=server.args,
            env=server.env,
            encoding=server.encoding,
            encoding_error_handler=server.encoding_error_handler,
        )
        return await current_exit_stack.enter_async_context(
            stdio_client(server_params, errlog=self.log_file)
        )
```

#### MCPClientRemote Implementation

**File**: `python/helpers/mcp_handler.py:1057-1115`

```python
class MCPClientRemote(MCPClientBase):
    async def _create_stdio_transport(self, current_exit_stack):
        client_factory = CustomHTTPClientFactory(verify=server.verify)
        
        if _is_streaming_http_type(server.type):
            return await current_exit_stack.enter_async_context(
                streamablehttp_client(url=server.url, headers=server.headers, ...)
            )
        else:
            return await current_exit_stack.enter_async_context(
                sse_client(url=server.url, headers=server.headers, ...)
            )
```

### 4. MCPTool Wrapper

**File**: `python/helpers/mcp_handler.py:101-211`

Adapter that integrates MCP tools into Agent Zero's tool system:

```python
class MCPTool(Tool):
    async def execute(self, **kwargs: Any):
        response: CallToolResult = await MCPConfig.get_instance().call_tool(
            self.name, kwargs
        )
        # Process response and handle errors
        
    async def before_execution(self, **kwargs: Any):
        # Logging and preparation
        
    async def after_execution(self, response: Response, **kwargs: Any):
        # Result processing and history management
```

**Integration Points:**
- **Tool Discovery**: Tools prefixed with server name (e.g., `server.tool_name`)
- **Error Handling**: Comprehensive error logging and user feedback
- **History Management**: Integration with agent conversation history
- **Async Execution**: Full async/await support

## Configuration Management

### Configuration Structure

**File**: `docs/mcp_setup.md:60-136`

The MCP client supports flexible configuration through JSON:

```json
{
  "mcp_servers": "[
    {
      \"name\": \"local-tools\",
      \"type\": \"stdio\",
      \"command\": \"python3\",
      \"args\": [\"tools/my_server.py\"],
      \"env\": {\"PYTHONPATH\": \".\"},
      \"disabled\": false
    },
    {
      \"name\": \"remote-api\",
      \"type\": \"sse\",
      \"url\": \"https://api.example.com/mcp\",
      \"headers\": {\"Authorization\": \"Bearer TOKEN\"},
      \"timeout\": 30,
      \"disabled\": false
    }
  ]"
}
```

### Server Type Detection

**File**: `python/helpers/mcp_handler.py:56-81`

Automatic server type detection with backward compatibility:

```python
def _determine_server_type(config_dict: dict) -> str:
    # Explicit type specification
    if "type" in config_dict:
        server_type = config_dict["type"].lower()
        if server_type in ["sse", "http-stream", "streaming-http"]:
            return "MCPServerRemote"
        elif server_type == "stdio":
            return "MCPServerLocal"
    
    # Backward compatibility: URL-based detection
    if "url" in config_dict or "serverUrl" in config_dict:
        return "MCPServerRemote"
    else:
        return "MCPServerLocal"
```

## Tool Integration Flow

### 1. Agent Tool Processing

**File**: `agent.py` (process_tools method)

```python
async def process_tools(self, msg: str):
    tool_request = extract_tools.json_parse_dirty(msg)
    
    if tool_request is not None:
        raw_tool_name = tool_request.get("tool_name", "")
        tool_args = tool_request.get("tool_args", {})
        
        # Try MCP tool first
        mcp_tool_candidate = mcp_helper.MCPConfig.get_instance().get_tool(
            self, tool_name
        )
        if mcp_tool_candidate:
            tool = mcp_tool_candidate
        # Fallback to local tools...
```

### 2. Tool Discovery Process

1. **Configuration Loading**: Parse MCP server configurations
2. **Server Initialization**: Create and connect to MCP servers
3. **Tool Enumeration**: Query each server for available tools
4. **Tool Registration**: Register tools with server prefix
5. **Prompt Integration**: Inject tool descriptions into agent prompts

### 3. Tool Execution Pipeline

1. **Tool Request**: Agent LLM requests tool execution
2. **Tool Routing**: MCPConfig routes to appropriate server
3. **Session Creation**: Create temporary MCP session
4. **Tool Invocation**: Execute tool with parameters
5. **Response Processing**: Handle results and errors
6. **Session Cleanup**: Automatic resource cleanup

## Error Handling and Resilience

### Session Management

```python
async def _execute_with_session(self, coro_func, read_timeout_seconds=60):
    try:
        async with AsyncExitStack() as temp_stack:
            stdio, write = await self._create_stdio_transport(temp_stack)
            session = await temp_stack.enter_async_context(
                ClientSession(stdio, write, read_timeout_seconds=...)
            )
            await session.initialize()
            return await coro_func(session)
    except Exception as e:
        # Comprehensive error handling and logging
        raise e
```

### Error Categories

1. **Configuration Errors**: Invalid JSON, missing required fields
2. **Connection Errors**: Network issues, server unavailable
3. **Protocol Errors**: MCP protocol violations
4. **Timeout Errors**: Operations exceeding time limits
5. **Tool Execution Errors**: Tool-specific failures

### Resilience Patterns

- **Graceful Degradation**: Continue with available servers when some fail
- **Automatic Retry**: Retry failed connections with backoff
- **Error Isolation**: Server failures don't affect other servers
- **Resource Cleanup**: Guaranteed cleanup with AsyncExitStack

## UI Integration

### Settings Management

**File**: `webui/components/settings/mcp/client/mcp-servers-store.js`

Real-time configuration interface:

```javascript
const model = {
  servers: [],
  loading: true,
  
  async startStatusCheck() {
    while (this.statusCheck) {
      await this._statusCheck();
      await sleep(3000);
    }
  },
  
  async applyNow() {
    const resp = await API.callJsonApi("mcp_servers_apply", {
      mcp_servers: this.getEditorValue(),
    });
  }
};
```

### API Endpoints

**File**: `python/api/mcp_servers_status.py`

REST API for MCP management:

```python
class McpServersStatuss(ApiHandler):
    async def process(self, input: dict[Any, Any], request: Request):
        status = MCPConfig.get_instance().get_servers_status()
        return {"success": True, "status": status}
```

## Implementation Guidelines

### 1. Core Design Principles

1. **Separation of Concerns**: Clear layer separation
2. **Dependency Injection**: Loosely coupled components
3. **Resource Management**: Proper async resource handling
4. **Error Isolation**: Failures contained per server
5. **Thread Safety**: Concurrent access protection

### 2. Threading and Async Patterns

```python
# Thread-safe singleton
__lock: ClassVar[threading.Lock] = threading.Lock()

# Async context management
async with AsyncExitStack() as temp_stack:
    # Resource setup and cleanup

# Proper async tool execution
async def call_tool(self, tool_name: str, input_data: Dict[str, Any]):
    return await self._execute_with_session(call_tool_op)
```

### 3. Configuration Best Practices

1. **Validation**: Comprehensive input validation
2. **Defaults**: Sensible default values
3. **Backward Compatibility**: Support legacy configurations
4. **Type Safety**: Pydantic models for type checking
5. **Documentation**: Clear configuration examples

### 4. Error Handling Strategy

```python
try:
    # MCP operation
    response = await server.call_tool(tool_name, input_data)
except Exception as e:
    # Log error
    PrintStyle.error(f"MCP Tool {tool_name} failed: {e}")
    # Store error state
    self.error = f"Failed: {str(e)[:200]}"
    # Return graceful failure
    raise ConnectionError(f"Tool execution failed: {e}")
```

### 5. Testing Considerations

1. **Mock Servers**: Create test MCP servers
2. **Error Simulation**: Test failure scenarios
3. **Concurrency Testing**: Multiple simultaneous operations
4. **Resource Leak Testing**: Verify proper cleanup
5. **Integration Testing**: End-to-end tool execution

## Advanced Features

### 1. Server Management

- **Dynamic Reconfiguration**: Live server updates
- **Health Monitoring**: Continuous server status checks
- **Load Balancing**: Multiple servers for same tool type
- **Failover**: Automatic fallback to backup servers

### 2. Security Considerations

- **Authentication**: Token-based auth for remote servers
- **SSL Verification**: Configurable certificate validation
- **Input Sanitization**: Safe parameter passing
- **Resource Limits**: Prevent resource exhaustion

### 3. Performance Optimization

- **Connection Pooling**: Reuse connections where possible
- **Caching**: Cache tool definitions and responses
- **Lazy Loading**: Load servers on demand
- **Async Optimization**: Non-blocking operations

### 4. Monitoring and Logging

- **Structured Logging**: JSON-formatted logs
- **Metrics Collection**: Performance and error metrics
- **Health Checks**: Regular server availability checks
- **Debug Mode**: Detailed operation tracing

## Future Enhancements

1. **Plugin System**: Dynamic tool loading
2. **Tool Composition**: Combine multiple tools
3. **Workflow Engine**: Sequential tool execution
4. **Distributed Tools**: Cross-server tool coordination
5. **AI Tool Selection**: Intelligent tool routing

## Conclusion

The Agent Zero MCP client implementation provides a robust, scalable foundation for integrating external tool providers. Key strengths include:

- **Modular Architecture**: Clean separation of concerns
- **Multiple Transport Types**: Support for various connection methods
- **Comprehensive Error Handling**: Graceful failure management
- **Thread Safety**: Safe concurrent operations
- **Resource Management**: Proper cleanup and lifecycle management
- **Extensibility**: Easy addition of new server types

This design serves as a comprehensive blueprint for implementing MCP clients in AI agent systems, balancing functionality, reliability, and maintainability.