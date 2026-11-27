import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  MessageSquare,
  Send,
  Bot,
  User,
  Loader2,
  AlertCircle,
  Target,
  Clock,
  CheckCircle,
  Play,
  Lightbulb
} from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  action?: {
    type: string;
    description: string;
    success?: boolean;
  };
}

interface ActionHistoryItem {
  message: string;
  response: any;
  timestamp: number;
}

interface ChatPanelProps {
  sessionActive: boolean;
  agentStatus: 'idle' | 'thinking' | 'acting' | 'waiting' | 'error';
  currentAction: string | null;
  actionHistory: ActionHistoryItem[];
  goal: string;
  onMessage: (message: string) => void;
  onGoalChange: (goal: string) => void;
  isMinimized: boolean;
  error: string | null;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  sessionActive,
  agentStatus,
  currentAction,
  actionHistory,
  goal,
  onMessage,
  onGoalChange,
  isMinimized,
  error
}) => {
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, agentStatus]);

  // Convert action history to chat messages
  useEffect(() => {
    const chatMessages: ChatMessage[] = [];
    
    if (sessionActive) {
      chatMessages.push({
        id: 'session-start',
        role: 'system',
        content: `Session started with goal: "${goal}"`,
        timestamp: new Date()
      });
    }

    actionHistory.forEach((item, index) => {
      // User message
      chatMessages.push({
        id: `user-${index}`,
        role: 'user',
        content: item.message,
        timestamp: new Date(item.timestamp)
      });

      // Assistant response
      if (item.response) {
        chatMessages.push({
          id: `assistant-${index}`,
          role: 'assistant',
          content: item.response.message || 'I\'ll help you with that.',
          timestamp: new Date(item.timestamp + 1000),
          action: item.response.nextAction ? {
            type: item.response.nextAction.type,
            description: item.response.nextAction.description,
            success: item.response.success
          } : undefined
        });
      }
    });

    setMessages(chatMessages);
  }, [actionHistory, sessionActive, goal]);

  const handleSendMessage = () => {
    if (!message.trim()) return;
    
    onMessage(message);
    setMessage('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const getStatusIcon = () => {
    switch (agentStatus) {
      case 'thinking':
        return <Loader2 className="w-4 h-4 animate-spin text-blue-500" />;
      case 'acting':
        return <Play className="w-4 h-4 text-green-500" />;
      case 'error':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      case 'idle':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      default:
        return <Clock className="w-4 h-4 text-gray-500" />;
    }
  };

  if (isMinimized) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <MessageSquare className="w-4 h-4" />
            Chat
            {agentStatus !== 'idle' && getStatusIcon()}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {currentAction && (
            <div className="p-2 rounded-lg bg-muted text-sm">
              <div className="font-medium">Current Action:</div>
              <div className="text-muted-foreground">{currentAction}</div>
            </div>
          )}
          {error && (
            <div className="p-2 rounded-lg bg-destructive/10 text-destructive text-sm">
              {error}
            </div>
          )}
          <Button 
            size="sm" 
            variant="outline" 
            onClick={() => onMessage('Continue with the task')}
            disabled={!sessionActive || agentStatus !== 'idle'}
          >
            Continue
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5" />
            Chat with AI Agent
          </CardTitle>
          <div className="flex items-center gap-2">
            {getStatusIcon()}
            <Badge variant={sessionActive ? 'default' : 'secondary'}>
              {sessionActive ? 'Active' : 'Inactive'}
            </Badge>
          </div>
        </div>
        
        {/* Goal Display */}
        {goal && (
          <div className="mt-2 p-3 rounded-lg bg-muted">
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground mb-1">
              <Target className="w-4 h-4" />
              Current Goal
            </div>
            <div className="text-sm">{goal}</div>
          </div>
        )}

        {/* Current Action Display */}
        <AnimatePresence>
          {currentAction && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-2 p-3 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-blue-700 dark:text-blue-300 mb-1">
                <Play className="w-4 h-4" />
                Agent is working...
              </div>
              <div className="text-sm text-blue-600 dark:text-blue-400">{currentAction}</div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error Display */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-destructive mb-1">
                <AlertCircle className="w-4 h-4" />
                Error
              </div>
              <div className="text-sm text-destructive">{error}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardHeader>

      <Separator />

      {/* Messages Area */}
      <CardContent className="flex-1 p-0">
        <ScrollArea className="h-full">
          <div ref={scrollRef} className="p-4 space-y-4">
            {messages.length === 0 && (
              <div className="text-center text-muted-foreground py-8">
                <Bot className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium mb-2">Ready to help!</p>
                <p className="text-sm">
                  Tell me what you'd like to accomplish on your computer.
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-3 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role !== 'user' && (
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                    {msg.role === 'system' ? (
                      <Target className="w-4 h-4" />
                    ) : (
                      <Bot className="w-4 h-4" />
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[80%] rounded-lg p-3 ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : msg.role === 'system'
                      ? 'bg-muted text-muted-foreground'
                      : 'bg-secondary'
                  }`}
                >
                  <div className="text-sm">{msg.content}</div>
                  
                  {msg.action && (
                    <div className="mt-2 pt-2 border-t border-current/20">
                      <div className="flex items-center gap-2 text-xs opacity-75 mb-1">
                        <Play className="w-3 h-3" />
                        Action: {msg.action.type}
                      </div>
                      <div className="text-xs opacity-90">{msg.action.description}</div>
                    </div>
                  )}
                  
                  <div className="text-xs opacity-50 mt-1">
                    {msg.timestamp.toLocaleTimeString()}
                  </div>
                </div>

                {msg.role === 'user' && (
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </motion.div>
            ))}

            {/* Agent Thinking Indicator */}
            <AnimatePresence>
              {agentStatus === 'thinking' && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex gap-3 justify-start"
                >
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="bg-secondary rounded-lg p-3">
                    <div className="flex items-center gap-2 text-sm">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Thinking...
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </ScrollArea>
      </CardContent>

      <Separator />

      {/* Input Area */}
      <CardContent className="p-4">
        {!sessionActive ? (
          <div className="space-y-3">
            <Textarea
              placeholder="Describe what you want to accomplish (e.g., 'Help me create a presentation in PowerPoint')"
              value={goal}
              onChange={(e) => onGoalChange(e.target.value)}
              className="resize-none"
              rows={2}
            />
            <Button 
              onClick={() => onMessage(goal || 'Help me with computer tasks')}
              className="w-full"
              disabled={!goal.trim()}
            >
              <Play className="w-4 h-4 mr-2" />
              Start Session
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Textarea
              placeholder="Type your message... (Shift+Enter for new line)"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              className="flex-1 resize-none"
              rows={1}
              disabled={agentStatus === 'thinking' || agentStatus === 'acting'}
            />
            <Button
              onClick={handleSendMessage}
              disabled={!message.trim() || agentStatus === 'thinking' || agentStatus === 'acting'}
              size="sm"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* Quick Actions */}
        {sessionActive && agentStatus === 'idle' && (
          <div className="flex flex-wrap gap-2 mt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onMessage('Take a screenshot')}
            >
              <Lightbulb className="w-3 h-3 mr-1" />
              Screenshot
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onMessage('What can you see on the screen?')}
            >
              <Lightbulb className="w-3 h-3 mr-1" />
              Analyze Screen
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onMessage('Continue with the previous task')}
            >
              <Lightbulb className="w-3 h-3 mr-1" />
              Continue
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};