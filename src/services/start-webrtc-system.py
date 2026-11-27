#!/usr/bin/env python3
"""
WebRTC Desktop Integration System Startup Script

This script orchestrates the startup of the complete WebRTC desktop integration:
1. WebRTC signaling server
2. Desktop WebRTC bridge
3. Optional: Computer use demo environment setup

Usage:
    python start-webrtc-system.py [--signaling-only] [--bridge-only] [--setup-env]
"""

import argparse
import asyncio
import logging
import os
import subprocess
import sys
import time
from pathlib import Path

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class WebRTCSystemManager:
    def __init__(self):
        self.current_dir = Path(__file__).parent
        self.project_root = self.current_dir.parent.parent
        self.processes = {}
        
    async def start_signaling_server(self):
        """Start the WebRTC signaling server"""
        logger.info("🚀 Starting WebRTC signaling server...")
        
        signaling_script = self.current_dir / "webrtc-signaling-server.py"
        if not signaling_script.exists():
            raise FileNotFoundError(f"Signaling server script not found: {signaling_script}")
        
        try:
            process = await asyncio.create_subprocess_exec(
                sys.executable, str(signaling_script),
                env={**os.environ, "PYTHONPATH": str(self.current_dir)},
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            self.processes['signaling'] = process
            logger.info("✅ WebRTC signaling server started")
            
            # Give the server time to start
            await asyncio.sleep(2)
            return process
            
        except Exception as e:
            logger.error(f"❌ Failed to start signaling server: {e}")
            raise
    
    async def start_desktop_bridge(self, width=1024, height=768):
        """Start the desktop WebRTC bridge"""
        logger.info("🔗 Starting desktop WebRTC bridge...")
        
        bridge_script = self.current_dir / "desktop-webrtc-bridge.py"
        if not bridge_script.exists():
            raise FileNotFoundError(f"Desktop bridge script not found: {bridge_script}")
        
        # Check if anthropic-quickstarts is available
        quickstarts_path = "/Users/Igor.Gerasimov/IdeaProjects/anthropic-quickstarts/computer-use-demo"
        if not Path(quickstarts_path).exists():
            logger.warning(f"⚠️ Anthropic quickstarts not found at {quickstarts_path}")
            logger.warning("Desktop bridge may not work without computer use demo tools")
        
        try:
            env = {
                **os.environ,
                "WIDTH": str(width),
                "HEIGHT": str(height),
                "DISPLAY": ":99",  # Virtual display for testing
                "PYTHONPATH": f"{self.current_dir}:{quickstarts_path}"
            }
            
            process = await asyncio.create_subprocess_exec(
                sys.executable, str(bridge_script),
                env=env,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            self.processes['bridge'] = process
            logger.info("✅ Desktop WebRTC bridge started")
            return process
            
        except Exception as e:
            logger.error(f"❌ Failed to start desktop bridge: {e}")
            raise
    
    def setup_virtual_display(self, width=1024, height=768):
        """Setup virtual display for testing"""
        logger.info(f"🖥️ Setting up virtual display {width}x{height}...")
        
        try:
            # Check if Xvfb is available
            if subprocess.run(["which", "Xvfb"], capture_output=True).returncode != 0:
                logger.warning("⚠️ Xvfb not found. Install with: sudo apt-get install xvfb")
                return False
            
            # Start virtual display
            subprocess.run([
                "Xvfb", ":99", "-screen", "0", f"{width}x{height}x24", "-ac", "-nolisten", "tcp"
            ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            
            logger.info("✅ Virtual display setup complete")
            return True
            
        except subprocess.CalledProcessError as e:
            logger.error(f"❌ Failed to setup virtual display: {e}")
            return False
        except FileNotFoundError:
            logger.warning("⚠️ Xvfb not available - running without virtual display")
            return False
    
    def check_dependencies(self):
        """Check if required dependencies are available"""
        logger.info("🔍 Checking dependencies...")
        
        missing_deps = []
        
        # Check Python packages
        try:
            import websockets
            logger.info("✅ websockets package available")
        except ImportError:
            missing_deps.append("websockets (install with: pip install websockets)")
        
        # Check anthropic-quickstarts
        quickstarts_path = "/Users/Igor.Gerasimov/IdeaProjects/anthropic-quickstarts/computer-use-demo"
        if not Path(quickstarts_path).exists():
            missing_deps.append(f"anthropic-quickstarts computer-use-demo at {quickstarts_path}")
        
        if missing_deps:
            logger.error("❌ Missing dependencies:")
            for dep in missing_deps:
                logger.error(f"   - {dep}")
            return False
        
        logger.info("✅ All dependencies available")
        return True
    
    async def monitor_processes(self):
        """Monitor running processes and handle failures"""
        while self.processes:
            for name, process in list(self.processes.items()):
                if process.returncode is not None:
                    logger.warning(f"⚠️ Process {name} exited with code {process.returncode}")
                    # Read any remaining output
                    try:
                        stdout, stderr = await process.communicate()
                        if stdout:
                            logger.info(f"{name} stdout: {stdout.decode()}")
                        if stderr:
                            logger.error(f"{name} stderr: {stderr.decode()}")
                    except:
                        pass
                    
                    del self.processes[name]
            
            await asyncio.sleep(1)
    
    async def stop_all(self):
        """Stop all running processes"""
        logger.info("🛑 Stopping all processes...")
        
        for name, process in self.processes.items():
            try:
                process.terminate()
                await asyncio.wait_for(process.wait(), timeout=5)
                logger.info(f"✅ Stopped {name}")
            except asyncio.TimeoutError:
                logger.warning(f"⚠️ Force killing {name}")
                process.kill()
                await process.wait()
            except Exception as e:
                logger.error(f"❌ Error stopping {name}: {e}")
        
        self.processes.clear()
        logger.info("🛑 All processes stopped")

async def main():
    parser = argparse.ArgumentParser(description="Start WebRTC desktop integration system")
    parser.add_argument("--signaling-only", action="store_true", 
                       help="Start only the signaling server")
    parser.add_argument("--bridge-only", action="store_true",
                       help="Start only the desktop bridge (requires signaling server)")
    parser.add_argument("--setup-env", action="store_true",
                       help="Setup virtual display environment")
    parser.add_argument("--width", type=int, default=1024,
                       help="Display width (default: 1024)")
    parser.add_argument("--height", type=int, default=768,
                       help="Display height (default: 768)")
    
    args = parser.parse_args()
    
    manager = WebRTCSystemManager()
    
    # Check dependencies
    if not manager.check_dependencies():
        logger.error("❌ Cannot start system due to missing dependencies")
        return 1
    
    try:
        # Setup environment if requested
        if args.setup_env:
            manager.setup_virtual_display(args.width, args.height)
        
        # Start components
        if args.signaling_only:
            await manager.start_signaling_server()
        elif args.bridge_only:
            await manager.start_desktop_bridge(args.width, args.height)
        else:
            # Start both
            await manager.start_signaling_server()
            await manager.start_desktop_bridge(args.width, args.height)
        
        logger.info("🎉 WebRTC system started successfully!")
        logger.info("📋 Running processes:")
        for name in manager.processes:
            logger.info(f"   - {name}")
        
        logger.info("\n🌐 System URLs:")
        logger.info("   - Browser app: http://localhost:3000 (or your dev server)")
        logger.info("   - Signaling server: ws://localhost:8765")
        
        logger.info("\n⌨️ Press Ctrl+C to stop all processes")
        
        # Monitor processes
        await manager.monitor_processes()
        
    except KeyboardInterrupt:
        logger.info("👋 Received interrupt signal")
    except Exception as e:
        logger.error(f"❌ System error: {e}")
        return 1
    finally:
        await manager.stop_all()
    
    return 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))