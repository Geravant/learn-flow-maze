#!/usr/bin/env python3
"""
Desktop WebRTC Bridge for Computer Use Integration

This bridge connects the WebRTC data channel communication with the 
anthropic-quickstarts computer use tool functionality, enabling browser-based
control of the desktop environment.
"""

import asyncio
import json
import logging
import os
import sys
import traceback
from dataclasses import dataclass, asdict
from datetime import datetime
from typing import Dict, Optional, Any, List, Union
import websockets
from websockets.client import WebSocketClientProtocol
import uuid
from pathlib import Path

# Add the computer use demo to Python path
sys.path.insert(0, "/Users/Igor.Gerasimov/IdeaProjects/anthropic-quickstarts/computer-use-demo")

try:
    from computer_use_demo.tools.computer import ComputerTool20250124, ToolResult
    from computer_use_demo.tools.base import ToolError
except ImportError as e:
    logging.error(f"Failed to import computer use demo tools: {e}")
    logging.error("Make sure the anthropic-quickstarts computer-use-demo is available")
    sys.exit(1)

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@dataclass
class DesktopCommand:
    id: str
    type: str
    timestamp: int
    payload: Optional[Dict[str, Any]] = None

@dataclass 
class DesktopResponse:
    id: str
    commandId: str
    type: str
    timestamp: int
    payload: Optional[Dict[str, Any]] = None

class DesktopWebRTCBridge:
    def __init__(
        self, 
        signaling_url: str = "ws://localhost:8765",
        app_id: str = "computer-use-desktop-app"
    ):
        self.signaling_url = signaling_url
        self.app_id = app_id
        self.websocket: Optional[WebSocketClientProtocol] = None
        self.client_id: Optional[str] = None
        self.is_connected = False
        self.is_running = False
        
        # Initialize computer use tool
        try:
            self.computer_tool = ComputerTool20250124()
            logger.info("✅ Computer use tool initialized")
        except Exception as e:
            logger.error(f"❌ Failed to initialize computer tool: {e}")
            raise
            
        # Command handlers mapping
        self.command_handlers = {
            "screenshot": self.handle_screenshot,
            "click": self.handle_click,
            "key": self.handle_key,
            "type": self.handle_type,
            "drag": self.handle_drag,
            "scroll": self.handle_scroll,
            "mouse-move": self.handle_mouse_move,
        }
        
    async def start(self):
        """Start the desktop bridge"""
        logger.info("🚀 Starting Desktop WebRTC Bridge...")
        self.is_running = True
        
        while self.is_running:
            try:
                await self.connect_to_signaling_server()
                await self.handle_signaling_messages()
            except websockets.exceptions.ConnectionClosed:
                logger.warning("🔌 Signaling server connection closed")
                if self.is_running:
                    logger.info("🔄 Attempting to reconnect in 5 seconds...")
                    await asyncio.sleep(5)
            except Exception as e:
                logger.error(f"❌ Error in bridge main loop: {e}")
                if self.is_running:
                    await asyncio.sleep(5)
                    
        logger.info("🛑 Desktop bridge stopped")
    
    async def connect_to_signaling_server(self):
        """Connect to the WebRTC signaling server"""
        logger.info(f"🔗 Connecting to signaling server: {self.signaling_url}")
        
        self.websocket = await websockets.connect(
            self.signaling_url,
            ping_interval=30,
            ping_timeout=10
        )
        
        # Register as desktop client
        await self.send_signaling_message({
            "type": "register",
            "role": "desktop", 
            "targetApp": self.app_id
        })
        
        logger.info("✅ Connected to signaling server")
        self.is_connected = True
    
    async def handle_signaling_messages(self):
        """Handle messages from signaling server"""
        async for message in self.websocket:
            try:
                data = json.loads(message)
                await self.process_signaling_message(data)
            except json.JSONDecodeError as e:
                logger.error(f"Invalid JSON from signaling server: {e}")
            except Exception as e:
                logger.error(f"Error processing signaling message: {e}")
                traceback.print_exc()
    
    async def process_signaling_message(self, data: dict):
        """Process different types of signaling messages"""
        message_type = data.get("type")
        
        if message_type == "registration-success":
            self.client_id = data.get("client_id")
            logger.info(f"✅ Successfully registered as desktop client: {self.client_id}")
            
        elif message_type == "pairing-success":
            peer_id = data.get("paired_with")
            peer_type = data.get("peer_type")
            logger.info(f"🤝 Successfully paired with {peer_type} client: {peer_id}")
            
        elif message_type == "offer":
            # This is a WebRTC offer from browser - we would handle WebRTC negotiation here
            # For now, we'll simulate the process since we're focusing on the command handling
            logger.info("📥 Received WebRTC offer from browser")
            await self.send_mock_webrtc_answer(data)
            
        elif message_type == "ice-candidate":
            # Handle ICE candidates
            logger.debug("🧊 Received ICE candidate")
            
        elif message_type == "client-list":
            browsers = data.get("browsers", [])
            desktops = data.get("desktops", [])
            logger.info(f"👥 Client list: {len(browsers)} browsers, {len(desktops)} desktops")
            
        elif message_type == "error":
            logger.error(f"❌ Signaling server error: {data.get('message')}")
            
        elif message_type == "heartbeat-ack":
            logger.debug("💓 Heartbeat acknowledged")
            
        # Handle desktop commands (simulated data channel messages)
        elif message_type == "desktop-command":
            await self.handle_desktop_command(data.get("command"))
            
    async def send_mock_webrtc_answer(self, offer_data: dict):
        """Send a mock WebRTC answer (in real implementation would use actual WebRTC)"""
        # In a real implementation, this would:
        # 1. Create RTCPeerConnection
        # 2. Set remote description with the offer
        # 3. Create answer
        # 4. Set local description
        # 5. Send answer back through signaling
        
        # For now, send mock answer to complete the handshake
        await self.send_signaling_message({
            "type": "answer",
            "sdp": {
                "type": "answer",
                "sdp": "mock-answer-sdp-for-development"
            }
        })
        
        logger.info("📤 Sent mock WebRTC answer")
        
        # Start simulated data channel for command handling
        asyncio.create_task(self.simulate_data_channel())
    
    async def simulate_data_channel(self):
        """Simulate WebRTC data channel for development/testing"""
        logger.info("📡 Simulated data channel established")
        
        # In real implementation, this would handle actual WebRTC data channel messages
        # For now, we'll create a mock command processor
        while self.is_running and self.is_connected:
            try:
                # Simulate periodic status updates
                await asyncio.sleep(10)
                await self.send_desktop_response({
                    "id": str(uuid.uuid4()),
                    "commandId": "heartbeat",
                    "type": "status",
                    "timestamp": int(datetime.now().timestamp() * 1000),
                    "payload": {
                        "status": "ready",
                        "desktop_resolution": f"{self.computer_tool.width}x{self.computer_tool.height}"
                    }
                })
            except Exception as e:
                logger.error(f"Error in simulated data channel: {e}")
                break
    
    async def handle_desktop_command(self, command_data: dict):
        """Handle desktop automation commands"""
        try:
            command = DesktopCommand(**command_data)
            logger.info(f"📥 Received command: {command.type} ({command.id})")
            
            # Get command handler
            handler = self.command_handlers.get(command.type)
            if not handler:
                await self.send_error_response(
                    command.id, 
                    f"Unknown command type: {command.type}"
                )
                return
            
            # Execute command
            result = await handler(command)
            
            # Send successful response
            await self.send_desktop_response({
                "id": str(uuid.uuid4()),
                "commandId": command.id,
                "type": "success",
                "timestamp": int(datetime.now().timestamp() * 1000),
                "payload": result
            })
            
        except Exception as e:
            logger.error(f"❌ Error handling command: {e}")
            await self.send_error_response(
                command_data.get("id", "unknown"),
                str(e)
            )
    
    async def handle_screenshot(self, command: DesktopCommand) -> dict:
        """Take a screenshot of the desktop"""
        try:
            tool_result = await self.computer_tool.screenshot()
            
            return {
                "screenshot": {
                    "base64": tool_result.base64_image,
                    "width": self.computer_tool.width,
                    "height": self.computer_tool.height,
                    "format": "png"
                },
                "executionTime": 0  # Would measure actual execution time
            }
        except Exception as e:
            raise Exception(f"Screenshot failed: {str(e)}")
    
    async def handle_click(self, command: DesktopCommand) -> dict:
        """Handle mouse click commands"""
        payload = command.payload or {}
        x = payload.get("x")
        y = payload.get("y") 
        button = payload.get("button", "left")
        
        if x is None or y is None:
            raise ValueError("Click command requires x and y coordinates")
        
        try:
            # Map button names to computer tool actions
            action_map = {
                "left": "left_click",
                "right": "right_click", 
                "middle": "middle_click"
            }
            
            action = action_map.get(button, "left_click")
            
            tool_result = await self.computer_tool(
                action=action,
                coordinate=(x, y)
            )
            
            return {
                "executionTime": 0,
                "screenshot": tool_result.base64_image if tool_result.base64_image else None
            }
            
        except Exception as e:
            raise Exception(f"Click failed: {str(e)}")
    
    async def handle_key(self, command: DesktopCommand) -> dict:
        """Handle key press commands"""
        payload = command.payload or {}
        key = payload.get("key")
        modifiers = payload.get("modifiers", [])
        
        if not key:
            raise ValueError("Key command requires key parameter")
            
        try:
            # Format key with modifiers for computer tool
            key_combination = key
            if modifiers:
                key_combination = "+".join(modifiers + [key])
            
            tool_result = await self.computer_tool(
                action="key",
                text=key_combination
            )
            
            return {
                "executionTime": 0,
                "screenshot": tool_result.base64_image if tool_result.base64_image else None
            }
            
        except Exception as e:
            raise Exception(f"Key press failed: {str(e)}")
    
    async def handle_type(self, command: DesktopCommand) -> dict:
        """Handle text typing commands"""
        payload = command.payload or {}
        text = payload.get("text")
        
        if not text:
            raise ValueError("Type command requires text parameter")
            
        try:
            tool_result = await self.computer_tool(
                action="type", 
                text=text
            )
            
            return {
                "executionTime": 0,
                "screenshot": tool_result.base64_image if tool_result.base64_image else None
            }
            
        except Exception as e:
            raise Exception(f"Type failed: {str(e)}")
    
    async def handle_mouse_move(self, command: DesktopCommand) -> dict:
        """Handle mouse movement commands"""
        payload = command.payload or {}
        x = payload.get("x")
        y = payload.get("y")
        
        if x is None or y is None:
            raise ValueError("Mouse move command requires x and y coordinates")
            
        try:
            tool_result = await self.computer_tool(
                action="mouse_move",
                coordinate=(x, y)
            )
            
            return {
                "executionTime": 0,
                "screenshot": tool_result.base64_image if tool_result.base64_image else None
            }
            
        except Exception as e:
            raise Exception(f"Mouse move failed: {str(e)}")
    
    async def handle_drag(self, command: DesktopCommand) -> dict:
        """Handle drag operations"""
        payload = command.payload or {}
        x = payload.get("x")
        y = payload.get("y")
        deltaX = payload.get("deltaX")
        deltaY = payload.get("deltaY")
        
        if x is None or y is None or deltaX is None or deltaY is None:
            raise ValueError("Drag command requires x, y, deltaX, and deltaY parameters")
            
        try:
            # Start drag from initial position
            await self.computer_tool(action="left_mouse_down")
            
            # Move to target position
            target_x = x + deltaX
            target_y = y + deltaY
            
            tool_result = await self.computer_tool(
                action="mouse_move",
                coordinate=(target_x, target_y)
            )
            
            # Release mouse button
            await self.computer_tool(action="left_mouse_up")
            
            return {
                "executionTime": 0,
                "screenshot": tool_result.base64_image if tool_result.base64_image else None
            }
            
        except Exception as e:
            raise Exception(f"Drag failed: {str(e)}")
    
    async def handle_scroll(self, command: DesktopCommand) -> dict:
        """Handle scroll commands"""
        payload = command.payload or {}
        x = payload.get("x")
        y = payload.get("y") 
        deltaX = payload.get("deltaX", 0)
        deltaY = payload.get("deltaY", 0)
        
        if x is None or y is None:
            raise ValueError("Scroll command requires x and y coordinates")
            
        try:
            # Determine scroll direction and amount
            scroll_direction = "down" if deltaY > 0 else "up" if deltaY < 0 else None
            if deltaX != 0:
                scroll_direction = "right" if deltaX > 0 else "left"
            
            if not scroll_direction:
                raise ValueError("Scroll command requires non-zero deltaX or deltaY")
            
            scroll_amount = max(1, abs(deltaY) // 10)  # Convert delta to scroll steps
            
            tool_result = await self.computer_tool(
                action="scroll",
                coordinate=(x, y),
                scroll_direction=scroll_direction,
                scroll_amount=scroll_amount
            )
            
            return {
                "executionTime": 0,
                "screenshot": tool_result.base64_image if tool_result.base64_image else None
            }
            
        except Exception as e:
            raise Exception(f"Scroll failed: {str(e)}")
    
    async def send_desktop_response(self, response_data: dict):
        """Send response back through signaling server (simulated data channel)"""
        if not self.is_connected or not self.websocket:
            logger.warning("Cannot send response - not connected")
            return
            
        # In real implementation, this would go through WebRTC data channel
        # For now, send through signaling server with special message type
        await self.send_signaling_message({
            "type": "desktop-response",
            "response": response_data
        })
    
    async def send_error_response(self, command_id: str, error_message: str):
        """Send error response for a failed command"""
        await self.send_desktop_response({
            "id": str(uuid.uuid4()),
            "commandId": command_id,
            "type": "error",
            "timestamp": int(datetime.now().timestamp() * 1000),
            "payload": {
                "error": error_message
            }
        })
    
    async def send_signaling_message(self, message: dict):
        """Send message to signaling server"""
        if self.websocket:
            try:
                await self.websocket.send(json.dumps(message))
            except Exception as e:
                logger.error(f"Failed to send signaling message: {e}")
    
    async def stop(self):
        """Stop the bridge"""
        logger.info("🛑 Stopping Desktop WebRTC Bridge...")
        self.is_running = False
        self.is_connected = False
        
        if self.websocket:
            await self.websocket.close()
        
        logger.info("✅ Desktop bridge stopped")

def main():
    """Main entry point"""
    signaling_url = os.getenv("SIGNALING_URL", "ws://localhost:8765") 
    app_id = os.getenv("DESKTOP_APP_ID", "computer-use-desktop-app")
    
    # Verify required environment variables for computer tool
    if not os.getenv("WIDTH") or not os.getenv("HEIGHT"):
        logger.error("❌ WIDTH and HEIGHT environment variables must be set for computer tool")
        sys.exit(1)
    
    bridge = DesktopWebRTCBridge(signaling_url, app_id)
    
    try:
        asyncio.run(bridge.start())
    except KeyboardInterrupt:
        logger.info("🛑 Bridge stopped by user")
    except Exception as e:
        logger.error(f"❌ Bridge error: {e}")
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()