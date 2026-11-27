import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Slider } from '@/components/ui/slider';
import {
  Monitor,
  Camera,
  Video,
  Square,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Move,
  MousePointer,
  Eye,
  Download,
  Maximize2,
  AlertCircle,
  CheckCircle,
  Loader2
} from 'lucide-react';

interface ROI {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'click-target' | 'text-region' | 'change-area' | 'element';
  confidence: number;
  description?: string;
}

interface DesktopPanelProps {
  sessionActive: boolean;
  desktopStatus: 'disconnected' | 'connected' | 'recording' | 'error';
  currentScreenshot: string | null;
  highlightedRegions: ROI[];
  currentAction: string | null;
  onAction: (action: { type: string; [key: string]: any }) => void;
  isMinimized: boolean;
}

export const DesktopPanel: React.FC<DesktopPanelProps> = ({
  sessionActive,
  desktopStatus,
  currentScreenshot,
  highlightedRegions = [],
  currentAction,
  onAction,
  isMinimized
}) => {
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [lastPanPoint, setLastPanPoint] = useState({ x: 0, y: 0 });
  const [selectedRegion, setSelectedRegion] = useState<ROI | null>(null);
  const [showRegions, setShowRegions] = useState(true);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // Handle mouse wheel for zooming
  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      const newZoom = Math.max(0.25, Math.min(4, zoomLevel + delta));
      setZoomLevel(newZoom);
    }
  };

  // Handle mouse events for panning
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1) { // Middle mouse button
      setIsPanning(true);
      setLastPanPoint({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      const deltaX = e.clientX - lastPanPoint.x;
      const deltaY = e.clientY - lastPanPoint.y;
      
      setPanOffset(prev => ({
        x: prev.x + deltaX,
        y: prev.y + deltaY
      }));
      
      setLastPanPoint({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  // Handle region click
  const handleRegionClick = (region: ROI) => {
    setSelectedRegion(region);
    onAction({
      type: 'click-region',
      region,
      coordinates: [region.x + region.width / 2, region.y + region.height / 2]
    });
  };

  // Reset view
  const resetView = () => {
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
    setSelectedRegion(null);
  };

  // Get status icon
  const getStatusIcon = () => {
    switch (desktopStatus) {
      case 'connected':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'recording':
        return <Video className="w-4 h-4 text-red-500 animate-pulse" />;
      case 'error':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      default:
        return <Monitor className="w-4 h-4 text-gray-500" />;
    }
  };

  // Get region color based on type
  const getRegionColor = (type: ROI['type']) => {
    switch (type) {
      case 'click-target':
        return 'border-blue-500 bg-blue-500/20';
      case 'text-region':
        return 'border-green-500 bg-green-500/20';
      case 'change-area':
        return 'border-yellow-500 bg-yellow-500/20';
      case 'element':
        return 'border-purple-500 bg-purple-500/20';
      default:
        return 'border-gray-500 bg-gray-500/20';
    }
  };

  if (isMinimized) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Monitor className="w-4 h-4" />
            Desktop View
            {getStatusIcon()}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {currentScreenshot && (
            <div className="relative rounded-lg overflow-hidden border">
              <img
                src={`data:image/png;base64,${currentScreenshot}`}
                alt="Desktop Screenshot"
                className="w-full h-32 object-cover"
              />
              {currentAction && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <div className="text-white text-xs text-center">
                    <Loader2 className="w-4 h-4 mx-auto mb-1 animate-spin" />
                    {currentAction}
                  </div>
                </div>
              )}
            </div>
          )}
          
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAction({ type: 'take-screenshot' })}
              disabled={!sessionActive}
            >
              <Camera className="w-3 h-3" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAction({ type: desktopStatus === 'recording' ? 'stop-recording' : 'start-recording' })}
              disabled={!sessionActive}
            >
              {desktopStatus === 'recording' ? <Square className="w-3 h-3" /> : <Video className="w-3 h-3" />}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Monitor className="w-5 h-5" />
            Desktop View
          </CardTitle>
          <div className="flex items-center gap-2">
            {getStatusIcon()}
            <Badge variant={desktopStatus === 'connected' || desktopStatus === 'recording' ? 'default' : 'secondary'}>
              {desktopStatus.charAt(0).toUpperCase() + desktopStatus.slice(1)}
            </Badge>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-between gap-4 mt-3">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAction({ type: 'take-screenshot' })}
              disabled={!sessionActive || currentAction !== null}
            >
              <Camera className="w-4 h-4 mr-1" />
              Screenshot
            </Button>
            
            <Button
              size="sm"
              variant={desktopStatus === 'recording' ? 'destructive' : 'outline'}
              onClick={() => onAction({ 
                type: desktopStatus === 'recording' ? 'stop-recording' : 'start-recording' 
              })}
              disabled={!sessionActive}
            >
              {desktopStatus === 'recording' ? (
                <>
                  <Square className="w-4 h-4 mr-1" />
                  Stop
                </>
              ) : (
                <>
                  <Video className="w-4 h-4 mr-1" />
                  Record
                </>
              )}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={showRegions ? 'default' : 'outline'}
              onClick={() => setShowRegions(!showRegions)}
            >
              <Eye className="w-4 h-4" />
            </Button>
            
            <Button
              size="sm"
              variant="outline"
              onClick={resetView}
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-3 mt-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setZoomLevel(Math.max(0.25, zoomLevel - 0.25))}
          >
            <ZoomOut className="w-4 h-4" />
          </Button>
          
          <div className="flex-1 flex items-center gap-2">
            <span className="text-sm text-muted-foreground min-w-[3rem]">
              {Math.round(zoomLevel * 100)}%
            </span>
            <Slider
              value={[zoomLevel]}
              onValueChange={(value) => setZoomLevel(value[0])}
              min={0.25}
              max={4}
              step={0.25}
              className="flex-1"
            />
          </div>
          
          <Button
            size="sm"
            variant="outline"
            onClick={() => setZoomLevel(Math.min(4, zoomLevel + 0.25))}
          >
            <ZoomIn className="w-4 h-4" />
          </Button>
        </div>

        {/* Current Action Indicator */}
        <AnimatePresence>
          {currentAction && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-2 p-2 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800"
            >
              <div className="flex items-center gap-2 text-sm text-blue-700 dark:text-blue-300">
                <Loader2 className="w-4 h-4 animate-spin" />
                Executing: {currentAction}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardHeader>

      <Separator />

      {/* Screenshot Display Area */}
      <CardContent className="flex-1 p-0 overflow-hidden">
        <div
          ref={containerRef}
          className="relative h-full w-full cursor-move"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {currentScreenshot ? (
            <div
              className="relative"
              style={{
                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
                transformOrigin: 'center',
                transition: isPanning ? 'none' : 'transform 0.1s ease-out'
              }}
            >
              <img
                ref={imageRef}
                src={`data:image/png;base64,${currentScreenshot}`}
                alt="Desktop Screenshot"
                className="max-w-none h-auto border rounded-lg shadow-lg"
                draggable={false}
              />

              {/* Highlighted Regions */}
              {showRegions && highlightedRegions.map((region) => (
                <motion.div
                  key={region.id}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={`absolute border-2 rounded cursor-pointer transition-all hover:scale-105 ${
                    getRegionColor(region.type)
                  } ${selectedRegion?.id === region.id ? 'ring-2 ring-primary' : ''}`}
                  style={{
                    left: region.x,
                    top: region.y,
                    width: region.width,
                    height: region.height
                  }}
                  onClick={() => handleRegionClick(region)}
                  title={region.description || `${region.type} (${Math.round(region.confidence * 100)}% confidence)`}
                >
                  <div className="absolute -top-6 left-0 bg-black/75 text-white text-xs px-1 py-0.5 rounded whitespace-nowrap">
                    {region.type} ({Math.round(region.confidence * 100)}%)
                  </div>
                </motion.div>
              ))}

              {/* Click indicator for current action */}
              <AnimatePresence>
                {currentAction && currentAction.includes('click') && (
                  <motion.div
                    initial={{ scale: 0, opacity: 1 }}
                    animate={{ scale: 1.5, opacity: 0 }}
                    exit={{ scale: 2, opacity: 0 }}
                    transition={{ duration: 0.6 }}
                    className="absolute w-4 h-4 bg-red-500 rounded-full pointer-events-none"
                    style={{
                      left: '50%',
                      top: '50%',
                      transform: 'translate(-50%, -50%)'
                    }}
                  />
                )}
              </AnimatePresence>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
              <Monitor className="w-16 h-16 mb-4 opacity-50" />
              <p className="text-lg font-medium mb-2">No Screenshot Available</p>
              <p className="text-sm mb-4">Take a screenshot to see the desktop</p>
              <Button
                onClick={() => onAction({ type: 'take-screenshot' })}
                disabled={!sessionActive}
              >
                <Camera className="w-4 h-4 mr-2" />
                Take Screenshot
              </Button>
            </div>
          )}
        </div>
      </CardContent>

      {/* Region Details Panel */}
      <AnimatePresence>
        {selectedRegion && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <Separator />
            <CardContent className="p-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium">Selected Region</h4>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedRegion(null)}
                  >
                    ×
                  </Button>
                </div>
                
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Type:</span>
                    <Badge variant="outline" className="ml-2">
                      {selectedRegion.type}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Confidence:</span>
                    <span className="ml-2">{Math.round(selectedRegion.confidence * 100)}%</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Position:</span>
                    <span className="ml-2">{selectedRegion.x}, {selectedRegion.y}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Size:</span>
                    <span className="ml-2">{selectedRegion.width} × {selectedRegion.height}</span>
                  </div>
                </div>
                
                {selectedRegion.description && (
                  <div className="text-sm">
                    <span className="text-muted-foreground">Description:</span>
                    <p className="mt-1">{selectedRegion.description}</p>
                  </div>
                )}
                
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    onClick={() => handleRegionClick(selectedRegion)}
                    disabled={!sessionActive || currentAction !== null}
                  >
                    <MousePointer className="w-4 h-4 mr-1" />
                    Click Here
                  </Button>
                </div>
              </div>
            </CardContent>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
};