# Project: Indian Housewife Life Simulator

## Overview
A web-based life simulator tracing the journey of an Indian housewife from the beginning of married life through various life stages. Choice-based narrative with stat tracking.

## Tech Stack
- **Frontend:** React + Vite + Tailwind CSS
- **State:** React useState/useReducer (localStorage for persistence)
- **Data:** JSON files in `src/data/` for events, stages, and choices
- **No backend** for v1

## Project Structure
```
src/
  components/
    StatsBar.jsx        # Happiness, Stress, Family Harmony progress bars
    EventCard.jsx       # Scenario text + choice buttons
    Calendar.jsx        # Festivals & important dates
    GameHeader.jsx      # Day/week counter, current life stage
    Layout.jsx          # Main wrapper with sidebar + content
  data/
    events.json         # Life events by stage with choices & stat effects
    stages.json         # Life phase definitions (newlywed, early marriage, etc.)
    initialState.js     # Default starting stats & state
  App.jsx               # Game loop: current week, current event, stat updates
  main.jsx
  index.css
```

## Core Mechanics
- **Weekly turns:** Player chooses how to spend time each week
- **Stats:** Happiness (0-100), Stress (0-100), Family Harmony (0-100)
- **Events:** Triggered by week number, life stage, or stat thresholds
- **Choices:** Each option modifies stats and may unlock future events
- **Life stages:** Newlywed → Early marriage → Raising children → Middle years → Later life

## Conventions
- Use functional components with hooks only
- Tailwind for all styling (no custom CSS unless necessary)
- Warm Indian color palette: saffron (#FF9933), teal (#008080), maroon (#800000), cream (#FFFDD0)
- All event text and choices in `src/data/events.json` — components should be data-driven
- Component names: PascalCase, file names: camelCase
- Event IDs: `event_<stage>_<number>` (e.g., `event_newlywed_01`)

## Example Event Format (events.json)
```json
{
  "id": "event_newlywed_01",
  "stage": "newlywed",
  "minWeek": 1,
  "text": "Your mother-in-law visits unexpectedly on a Sunday. How do you handle it?",
  "choices": [
    { "id": "welcome_warmly", "text": "Welcome her warmly and cook her favorite dishes", "stats": { "familyHarmony": +10, "stress": +5, "happiness": +5 } },
    { "id": "politely_decline", "text": "Politely explain you need time to adjust", "stats": { "familyHarmony": -5, "stress": -5, "happiness": 0 } },
    { "id": "ask_spouse_help", "text": "Ask your spouse to help host and manage", "stats": { "familyHarmony": +5, "stress": 0, "happiness": +10 } }
  ]
}
```

## What "Done" Looks Like for v1
- React app runs with `npm run dev`
- Stats bar displays and updates
- Event card shows scenario + 2-3 choices
- Clicking a choice updates stats and advances to next week
- At least 5 events in `events.json` for the newlywed stage
- LocalStorage persists game state on refresh