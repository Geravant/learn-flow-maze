#!/usr/bin/env python3
"""
WebRTC Signaling Server for Browser-Desktop Communication

This server facilitates WebRTC connection negotiation between the browser-based
learn-flow-maze application and the desktop computer use backend.
"""

import asyncio
import json
import logging
import os
import sys
from dataclasses import dataclass, asdict
from enum import Enum
from typing import Dict, Set, Optional, Any
import websockets
import websockets.server
import uuid
from datetime import datetime

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

class ClientType(Enum):
    BROWSER = "browser"
    DESKTOP = "desktop"

class MessageType(Enum):
    REGISTER = "register"
    OFFER = "offer" 
    ANSWER = "answer"
    ICE_CANDIDATE = "ice-candidate"
    ERROR = "error"
    HEARTBEAT = "heartbeat"
    CLIENT_LIST = "client-list"

@dataclass
class ConnectedClient:
    id: str
    websocket: Any  # WebSocket connection
    client_type: ClientType
    target_app: Optional[str] = None
    last_heartbeat: datetime = None
    
    def to_dict(self):
        return {
            "id": self.id,
            "client_type": self.client_type.value,
            "target_app": self.target_app,
            "connected_at": self.last_heartbeat.isoformat() if self.last_heartbeat else None
        }

class WebRTCSignalingServer:
    def __init__(self, host: str = "localhost", port: int = 8765):
        self.host = host
        self.port = port
        self.clients: Dict[str, ConnectedClient] = {}
        self.browser_clients: Set[str] = set()
        self.desktop_clients: Set[str] = set()
        self.client_pairs: Dict[str, str] = {}  # browser_id -> desktop_id
        
    async def start_server(self):
        """Start the WebRTC signaling server"""
        logger.info(f"Starting WebRTC signaling server on {self.host}:{self.port}")
        
        async with websockets.serve(
            self.handle_client_connection,
            self.host,
            self.port,
            ping_interval=30,
            ping_timeout=10
        ):
            logger.info("✅ WebRTC signaling server started")
            await asyncio.Future()  # Run forever
    
    async def handle_client_connection(self, websocket):
        """Handle new WebSocket client connections"""
        client_id = str(uuid.uuid4())
        logger.info(f"🔗 New client connection: {client_id}")
        
        try:
            # Wait for registration message
            async for message in websocket:
                try:
                    data = json.loads(message)
                    await self.handle_message(client_id, websocket, data)
                except json.JSONDecodeError:
                    await self.send_error(websocket, "Invalid JSON message")
                except Exception as e:
                    logger.error(f"Error handling message from {client_id}: {e}")
                    await self.send_error(websocket, f"Server error: {str(e)}")
                    
        except websockets.exceptions.ConnectionClosed:
            logger.info(f"🔌 Client {client_id} disconnected")
        except Exception as e:
            logger.error(f"❌ Error with client {client_id}: {e}")
        finally:
            await self.unregister_client(client_id)
    
    async def handle_message(self, client_id: str, websocket: Any, data: dict):
        """Handle incoming messages from clients"""
        message_type = data.get("type")
        
        if message_type == MessageType.REGISTER.value:
            await self.handle_register(client_id, websocket, data)
        elif message_type == MessageType.OFFER.value:
            await self.handle_offer(client_id, data)
        elif message_type == MessageType.ANSWER.value:
            await self.handle_answer(client_id, data)
        elif message_type == MessageType.ICE_CANDIDATE.value:
            await self.handle_ice_candidate(client_id, data)
        elif message_type == MessageType.HEARTBEAT.value:
            await self.handle_heartbeat(client_id)
        else:
            await self.send_error(websocket, f"Unknown message type: {message_type}")
    
    async def handle_register(self, client_id: str, websocket: Any, data: dict):
        """Handle client registration"""
        role = data.get("role")
        target_app = data.get("targetApp")
        
        if role not in [ClientType.BROWSER.value, ClientType.DESKTOP.value]:
            await self.send_error(websocket, "Invalid role. Must be 'browser' or 'desktop'")
            return
            
        client_type = ClientType(role)
        
        # Create client record
        client = ConnectedClient(
            id=client_id,
            websocket=websocket,
            client_type=client_type,
            target_app=target_app,
            last_heartbeat=datetime.now()
        )
        
        self.clients[client_id] = client
        
        if client_type == ClientType.BROWSER:
            self.browser_clients.add(client_id)
        else:
            self.desktop_clients.add(client_id)
            
        logger.info(f"✅ Registered {client_type.value} client: {client_id} (target: {target_app})")
        
        # Send confirmation
        await self.send_message(websocket, {
            "type": "registration-success",
            "client_id": client_id,
            "server_info": {
                "connected_browsers": len(self.browser_clients),
                "connected_desktops": len(self.desktop_clients)
            }
        })
        
        # Try to pair clients
        await self.attempt_client_pairing(client_id)
        
        # Broadcast updated client list
        await self.broadcast_client_list()
    
    async def attempt_client_pairing(self, new_client_id: str):
        """Attempt to pair browser and desktop clients"""
        new_client = self.clients.get(new_client_id)
        if not new_client:
            return
            
        if new_client.client_type == ClientType.BROWSER:
            # Look for compatible desktop client
            for desktop_id in self.desktop_clients:
                desktop_client = self.clients.get(desktop_id)
                if not desktop_client:
                    continue
                    
                # Check if desktop client matches target app
                if (new_client.target_app and 
                    desktop_client.target_app and 
                    new_client.target_app != desktop_client.target_app):
                    continue
                    
                # Check if desktop client is already paired
                if desktop_id in self.client_pairs.values():
                    continue
                    
                # Create pairing
                self.client_pairs[new_client_id] = desktop_id
                logger.info(f"🤝 Paired browser {new_client_id} with desktop {desktop_id}")
                
                # Notify both clients of successful pairing
                await self.send_message(new_client.websocket, {
                    "type": "pairing-success",
                    "paired_with": desktop_id,
                    "peer_type": "desktop"
                })
                
                await self.send_message(desktop_client.websocket, {
                    "type": "pairing-success", 
                    "paired_with": new_client_id,
                    "peer_type": "browser"
                })
                break
        
        elif new_client.client_type == ClientType.DESKTOP:
            # Look for compatible browser client
            for browser_id in self.browser_clients:
                browser_client = self.clients.get(browser_id)
                if not browser_client:
                    continue
                    
                # Check if browser client matches target app
                if (browser_client.target_app and 
                    new_client.target_app and 
                    browser_client.target_app != new_client.target_app):
                    continue
                    
                # Check if browser client is already paired
                if browser_id in self.client_pairs:
                    continue
                    
                # Create pairing
                self.client_pairs[browser_id] = new_client_id
                logger.info(f"🤝 Paired browser {browser_id} with desktop {new_client_id}")
                
                # Notify both clients of successful pairing
                await self.send_message(browser_client.websocket, {
                    "type": "pairing-success",
                    "paired_with": new_client_id,
                    "peer_type": "desktop"
                })
                
                await self.send_message(new_client.websocket, {
                    "type": "pairing-success",
                    "paired_with": browser_id, 
                    "peer_type": "browser"
                })
                break
    
    async def handle_offer(self, client_id: str, data: dict):
        """Handle WebRTC offer from browser to desktop"""
        # Forward offer to paired desktop client
        if client_id not in self.client_pairs:
            await self.send_error(self.clients[client_id].websocket, "No paired client found")
            return
            
        desktop_id = self.client_pairs[client_id]
        desktop_client = self.clients.get(desktop_id)
        
        if not desktop_client:
            await self.send_error(self.clients[client_id].websocket, "Paired client no longer available")
            return
            
        # Forward the offer
        await self.send_message(desktop_client.websocket, {
            "type": "offer",
            "sdp": data["sdp"],
            "from": client_id
        })
        
        logger.info(f"📤 Forwarded offer from browser {client_id} to desktop {desktop_id}")
    
    async def handle_answer(self, client_id: str, data: dict):
        """Handle WebRTC answer from desktop to browser"""
        # Find the browser client that this desktop is paired with
        browser_id = None
        for bid, did in self.client_pairs.items():
            if did == client_id:
                browser_id = bid
                break
                
        if not browser_id:
            await self.send_error(self.clients[client_id].websocket, "No paired browser found")
            return
            
        browser_client = self.clients.get(browser_id)
        if not browser_client:
            await self.send_error(self.clients[client_id].websocket, "Paired browser no longer available")
            return
            
        # Forward the answer
        await self.send_message(browser_client.websocket, {
            "type": "answer",
            "sdp": data["sdp"],
            "from": client_id
        })
        
        logger.info(f"📤 Forwarded answer from desktop {client_id} to browser {browser_id}")
    
    async def handle_ice_candidate(self, client_id: str, data: dict):
        """Handle ICE candidate exchange"""
        # Find the paired client
        peer_id = None
        
        if client_id in self.client_pairs:
            # This is a browser client
            peer_id = self.client_pairs[client_id]
        else:
            # This might be a desktop client, search for browser
            for bid, did in self.client_pairs.items():
                if did == client_id:
                    peer_id = bid
                    break
                    
        if not peer_id or peer_id not in self.clients:
            await self.send_error(self.clients[client_id].websocket, "No paired client available for ICE candidate")
            return
            
        # Forward the ICE candidate
        peer_client = self.clients[peer_id]
        await self.send_message(peer_client.websocket, {
            "type": "ice-candidate",
            "candidate": data["candidate"],
            "from": client_id
        })
        
        logger.debug(f"🧊 Forwarded ICE candidate from {client_id} to {peer_id}")
    
    async def handle_heartbeat(self, client_id: str):
        """Handle heartbeat from client"""
        if client_id in self.clients:
            self.clients[client_id].last_heartbeat = datetime.now()
            await self.send_message(self.clients[client_id].websocket, {
                "type": "heartbeat-ack",
                "timestamp": datetime.now().isoformat()
            })
    
    async def broadcast_client_list(self):
        """Broadcast current client list to all connected clients"""
        client_list = {
            "type": "client-list",
            "browsers": [self.clients[cid].to_dict() for cid in self.browser_clients if cid in self.clients],
            "desktops": [self.clients[cid].to_dict() for cid in self.desktop_clients if cid in self.clients],
            "pairings": [{"browser": bid, "desktop": did} for bid, did in self.client_pairs.items()]
        }
        
        # Send to all clients (create a copy of the values to avoid iteration issues)
        clients_snapshot = list(self.clients.values())
        for client in clients_snapshot:
            try:
                await self.send_message(client.websocket, client_list)
            except Exception as e:
                logger.error(f"Failed to send client list to {client.id}: {e}")
    
    async def unregister_client(self, client_id: str):
        """Clean up when client disconnects"""
        if client_id not in self.clients:
            return
            
        client = self.clients[client_id]
        
        # Remove from type-specific sets
        if client.client_type == ClientType.BROWSER:
            self.browser_clients.discard(client_id)
            # Remove from pairings if paired
            if client_id in self.client_pairs:
                desktop_id = self.client_pairs[client_id]
                del self.client_pairs[client_id]
                logger.info(f"💔 Unpaired browser {client_id} from desktop {desktop_id}")
        else:
            self.desktop_clients.discard(client_id)
            # Remove from pairings if paired
            for bid, did in list(self.client_pairs.items()):
                if did == client_id:
                    del self.client_pairs[bid]
                    logger.info(f"💔 Unpaired desktop {client_id} from browser {bid}")
                    break
        
        # Remove from main client list
        del self.clients[client_id]
        
        logger.info(f"🗑️ Unregistered client: {client_id}")
        
        # Broadcast updated client list
        await self.broadcast_client_list()
    
    async def send_message(self, websocket: Any, message: dict):
        """Send JSON message to websocket"""
        try:
            await websocket.send(json.dumps(message))
        except websockets.exceptions.ConnectionClosed:
            logger.warning("Attempted to send message to closed connection")
        except Exception as e:
            logger.error(f"Error sending message: {e}")
    
    async def send_error(self, websocket: Any, error_message: str):
        """Send error message to client"""
        await self.send_message(websocket, {
            "type": "error",
            "message": error_message,
            "timestamp": datetime.now().isoformat()
        })

def main():
    """Main entry point"""
    host = os.getenv("SIGNALING_HOST", "localhost")
    port = int(os.getenv("SIGNALING_PORT", "8765"))
    
    server = WebRTCSignalingServer(host, port)
    
    try:
        asyncio.run(server.start_server())
    except KeyboardInterrupt:
        logger.info("🛑 Signaling server stopped")
    except Exception as e:
        logger.error(f"❌ Server error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()