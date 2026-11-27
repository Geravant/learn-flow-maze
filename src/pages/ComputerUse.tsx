import React from 'react';
import { ComputerUsePanel } from '@/components/ComputerUsePanel';
import { Button } from '@/components/ui/button';
import { ArrowLeft, BookOpen } from 'lucide-react';

const ComputerUse: React.FC = () => {
  return (
    <div className="w-full h-screen flex flex-col">
      {/* Navigation Header */}
      <div className="flex items-center gap-3 px-4 py-2 border-b bg-card">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => window.location.href = '/'}
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <BookOpen className="w-4 h-4" />
          Back to Learning
        </Button>
        <div className="text-sm text-muted-foreground">
          Computer Use Mode - AI-powered desktop automation
        </div>
      </div>
      
      {/* Computer Use Panel */}
      <div className="flex-1">
        <ComputerUsePanel />
      </div>
    </div>
  );
};

export default ComputerUse;