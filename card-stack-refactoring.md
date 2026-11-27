# Card Stack Refactoring Guide

## Current Implementation Analysis

### Overview
The current system maintains two separate views of cached cards: "Next Topics" (unvisited) and "History" (visited). This creates a logical separation but results in code duplication and complexity. This document outlines how to refactor these into a unified card stack with position-based segmentation.

## Current Architecture

### Data Structure: `CachedCard`
```typescript
export interface CachedCard {
  id: string;
  card: LearningCard;
  progressiveCard?: ProgressiveCard;
  generatedImage?: string;
  isFullyLoaded: boolean;
  loadingProgress: number; // 0-100
  topic: string;
  difficulty: number;
  createdAt: Date;
  lastAccessed: Date;
  visitedAt?: Date; // KEY FIELD: When this card was visited (moved to history)
}
```

### Current Methods in `CardCacheService`

#### 1. **getNextTopics()**
- **Location**: `src/services/cardCacheService.ts:67`
- **Purpose**: Returns unvisited cached cards
- **Logic**: 
  ```typescript
  return Array.from(this.cache.values())
    .filter(card => !card.visitedAt) // Only cards that haven't been visited
    .sort((a, b) => b.lastAccessed.getTime() - a.lastAccessed.getTime());
  ```
- **Sorting**: By `lastAccessed` (most recent first)

#### 2. **getHistory()**
- **Location**: `src/services/cardCacheService.ts:74`
- **Purpose**: Returns visited cached cards in visit order
- **Logic**:
  ```typescript
  return Array.from(this.cache.values())
    .filter(card => card.visitedAt) // Only cards that have been visited
    .sort((a, b) => (b.visitedAt?.getTime() || 0) - (a.visitedAt?.getTime() || 0));
  ```
- **Sorting**: By `visitedAt` (most recent visit first)

#### 3. **markCardAsVisited()**
- **Location**: `src/services/cardCacheService.ts:81`
- **Purpose**: Move card from Next Topics to History
- **Logic**:
  ```typescript
  const cachedCard = this.cache.get(topic);
  if (cachedCard) {
    cachedCard.visitedAt = new Date();
    cachedCard.lastAccessed = new Date();
  }
  ```

## Current Usage Analysis

### File: `src/components/LearnSession.tsx`

#### Usage Locations:
1. **Line 558**: `cardCacheService.markCardAsVisited(cachedCard.topic)` - When selecting cached card
2. **Line 605**: `cardCacheService.getNextTopics()` - For navigation to next topic
3. **Line 630**: `cardCacheService.markCardAsVisited(activeCard.topic)` - For history navigation
4. **Line 635**: `cardCacheService.getHistory()` - For history navigation
5. **Line 656-657**: Both methods for cached card navigation
6. **Lines 1073-1074**: Passing both arrays to NavigationPanel

#### Navigation Functions:
- **handleNavigateToNextTopic()**: Uses `getNextTopics()[0]`
- **handleNavigateToHistory()**: Uses `getHistory()[0]` after marking current as visited
- **handleNavigateToCachedCard()**: Uses `[...nextTopics, ...history]` with priority

### File: `src/components/LearningCard.tsx`

#### Usage Locations:
1. **Line 452**: `cardCacheService.getHistory().length > 0` - For swipe hints
2. **Line 460**: `cardCacheService.getNextTopics().length > 0` - For swipe hints

### File: `src/components/NavigationPanel.tsx`

#### Usage:
- **Props**: Receives separate `nextTopics` and `history` arrays
- **Display**: Shows two distinct sections with different styling
- **Next Topics**: Blue theme, shows 3 cards max
- **History**: Amber theme, shows 2 cards max

## Proposed Unified Card Stack Architecture

### Core Concept: Position-Based Stack
Instead of filtering by `visitedAt`, maintain a single ordered stack where:
- **Current Position**: Tracks the user's current location in the stack
- **History**: Cards before current position
- **Next Topics**: Cards after current position

### New Data Structure

```typescript
export interface CardStack {
  cards: CachedCard[];           // Single ordered array
  currentPosition: number;       // Index of current card (-1 if not in stack)
  maxHistoryDisplay: number;     // How many history items to show
  maxNextTopicsDisplay: number;  // How many next topics to show
}

export interface CachedCard {
  // Remove: visitedAt?: Date;  // No longer needed
  id: string;
  card: LearningCard;
  progressiveCard?: ProgressiveCard;
  generatedImage?: string;
  isFullyLoaded: boolean;
  loadingProgress: number;
  topic: string;
  difficulty: number;
  createdAt: Date;
  lastAccessed: Date;
  stackPosition?: number;        // Position in the unified stack
}
```

### New Methods for Unified Stack

```typescript
class CardCacheService {
  private cardStack: CardStack = {
    cards: [],
    currentPosition: -1,
    maxHistoryDisplay: 2,
    maxNextTopicsDisplay: 3
  };

  // Get history cards (before current position)
  getHistory(): CachedCard[] {
    if (this.cardStack.currentPosition <= 0) return [];
    
    const startIndex = Math.max(0, this.cardStack.currentPosition - this.cardStack.maxHistoryDisplay);
    return this.cardStack.cards
      .slice(startIndex, this.cardStack.currentPosition)
      .reverse(); // Most recent first
  }

  // Get next topics (after current position)
  getNextTopics(): CachedCard[] {
    const startIndex = this.cardStack.currentPosition + 1;
    return this.cardStack.cards
      .slice(startIndex, startIndex + this.cardStack.maxNextTopicsDisplay);
  }

  // Navigate to next card in stack
  navigateToNext(): CachedCard | null {
    if (this.cardStack.currentPosition + 1 < this.cardStack.cards.length) {
      this.cardStack.currentPosition++;
      return this.cardStack.cards[this.cardStack.currentPosition];
    }
    return null;
  }

  // Navigate to previous card in stack
  navigateToPrevious(): CachedCard | null {
    if (this.cardStack.currentPosition > 0) {
      this.cardStack.currentPosition--;
      return this.cardStack.cards[this.cardStack.currentPosition];
    }
    return null;
  }

  // Add card to end of stack
  addCardToStack(card: CachedCard): void {
    // Remove if already exists
    this.removeCardFromStack(card.topic);
    
    // Add to end
    card.stackPosition = this.cardStack.cards.length;
    this.cardStack.cards.push(card);
    
    // If this is first card, set as current
    if (this.cardStack.currentPosition === -1) {
      this.cardStack.currentPosition = 0;
    }
  }

  // Insert card at current position + 1 (next up)
  insertCardAsNext(card: CachedCard): void {
    const insertIndex = this.cardStack.currentPosition + 1;
    this.cardStack.cards.splice(insertIndex, 0, card);
    
    // Update positions for cards after insertion
    for (let i = insertIndex; i < this.cardStack.cards.length; i++) {
      this.cardStack.cards[i].stackPosition = i;
    }
  }

  // Jump to specific card in stack
  jumpToCard(topic: string): CachedCard | null {
    const index = this.cardStack.cards.findIndex(card => card.topic === topic);
    if (index !== -1) {
      this.cardStack.currentPosition = index;
      return this.cardStack.cards[index];
    }
    return null;
  }
}
```

## Migration Strategy

### Phase 1: Add Stack Structure
1. Add `CardStack` interface and `stackPosition` field to `CachedCard`
2. Initialize empty stack in `CardCacheService`
3. Keep existing methods working alongside new stack methods

### Phase 2: Update Card Addition Logic
1. Modify `preloadCards()` to use `addCardToStack()`
2. Update cache warming to use stack-based insertion
3. Ensure new cards are added in logical order

### Phase 3: Update Navigation Logic
1. Replace `getNextTopics()` calls with new stack-based method
2. Replace `getHistory()` calls with new stack-based method
3. Replace `markCardAsVisited()` with stack navigation
4. Update all navigation functions in `LearnSession.tsx`

### Phase 4: Update UI Components
1. Modify `NavigationPanel` to use stack-based data
2. Update `LearningCard` swipe hints to use stack methods
3. Test all navigation scenarios

### Phase 5: Cleanup
1. Remove old `visitedAt` field from `CachedCard`
2. Remove old filter-based methods
3. Remove redundant code

## Benefits of Unified Stack

### 1. **Simplified Logic**
- Single source of truth for card order
- No more filtering and re-sorting
- Clear navigation semantics

### 2. **Better Performance**
- O(1) navigation operations
- No repeated array filtering
- Efficient memory usage

### 3. **Enhanced Features**
- Easy to implement "jump to position X"
- Support for infinite history/next topics
- Simple undo/redo navigation

### 4. **Improved UX**
- Consistent card ordering
- Predictable navigation behavior
- Better stack visualization potential

### 5. **Maintainability**
- Less duplicate code
- Clearer data flow
- Easier to extend with new features

## Implementation Considerations

### 1. **Current Position Tracking**
- Handle edge cases when stack is empty
- Manage position when cards are removed
- Persist position across sessions if needed

### 2. **Stack Size Management**
- Implement maximum stack size
- Strategy for removing old cards
- Balance between memory usage and navigation history

### 3. **Card Insertion Strategy**
- Where to insert new related cards
- How to handle duplicate topics
- Maintaining logical flow

### 4. **Migration Compatibility**
- Ensure gradual migration is possible
- Maintain existing API during transition
- Provide fallback behaviors

## Testing Strategy

### 1. **Unit Tests**
- Test all stack operations
- Verify position tracking
- Test edge cases (empty stack, single card, etc.)

### 2. **Integration Tests**
- Test navigation scenarios
- Verify UI updates correctly
- Test cache warming integration

### 3. **User Experience Tests**
- Verify navigation feels natural
- Test with various card loading scenarios
- Ensure history/next topics display correctly

## Conclusion

The unified card stack approach provides a cleaner, more maintainable architecture while enabling better user experience features. The position-based system is more intuitive than the current filter-based approach and opens up possibilities for advanced navigation features.

The migration can be done incrementally, allowing for thorough testing at each phase while maintaining system stability.