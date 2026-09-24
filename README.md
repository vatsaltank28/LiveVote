# LiveVote

<div align="center">

### Real-Time Classroom Presentation Scoring Platform

A mobile-first web application for conducting **live presentation evaluations with real-time scoring, participant presence, dynamic leaderboards, podium visualization, and Excel reporting.**

<br/>

<img src="https://img.shields.io/badge/React-18%2B-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React"/>
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
<img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite"/>
<img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS"/>
<img src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase"/>
<img src="https://img.shields.io/badge/Framer_Motion-EF008F?style=for-the-badge&logo=framer&logoColor=white" alt="Framer Motion"/>

<br/><br/>

**Live Voting · Realtime Synchronization · Presence · Leaderboards · Excel Export**

</div>

---

## Overview

**LiveVote** is a real-time classroom presentation scoring system designed to simplify the process of evaluating student presentations.

Traditional classroom scoring often involves paper forms, manually collecting scores, calculating averages, and manually creating rankings.

LiveVote turns that process into a single realtime workflow.

A host creates a voting room and receives a unique **join code**. Students join the room using the code and a display name. Once the host reveals a presenter and opens voting, participants submit a score from **1–10**.

The host can then lock voting and view the calculated results through a **live leaderboard and podium interface**.

The system also handles participant presence and provides **Excel export functionality** for keeping a permanent record of the evaluation.

---

## The Problem

Classroom presentation evaluation can become difficult when:

* Many students need to evaluate simultaneously
* Scores have to be collected manually
* Participants join or leave during the session
* The host needs to know who is currently present
* Vote counts need to update immediately
* Results need to be calculated and ranked
* Presentation order needs to be maintained
* Final results need to be exported for records

LiveVote addresses these problems through a **centralized realtime scoring workflow**.

---

## How LiveVote Works

```text
                    HOST
                     │
                     ▼
              Create Voting Room
                     │
                     ▼
                Join Code
                     │
          ┌──────────┴──────────┐
          │                     │
          ▼                     ▼
      STUDENT 1             STUDENT 2
          │                     │
          └──────────┬──────────┘
                     │
                     ▼
              Join Classroom
                     │
                     ▼
              Host Reveals
               Presenter
                     │
                     ▼
              Voting Opens
                     │
          ┌──────────┴──────────┐
          │                     │
          ▼                     ▼
       Score 1–10            Score 1–10
          │                     │
          └──────────┬──────────┘
                     │
                     ▼
               Supabase
               Realtime
                     │
                     ▼
              Vote Locking
                     │
                     ▼
             Results Calculated
                     │
          ┌──────────┴──────────┐
          │                     │
          ▼                     ▼
      Leaderboard             Podium
          │
          ▼
       Excel Export
```

---

# Key Features

## Host-Controlled Voting

The host controls the entire evaluation lifecycle.

The host can:

* Create a voting room
* Generate a join code
* Manage presenters
* Reveal the current presenter
* Open voting
* Lock voting
* View vote counts
* View live participant roster
* View the final leaderboard
* Export results

---

## Student / Participant Joining

Participants do not need traditional accounts to participate.

They can:

1. Open the LiveVote application
2. Enter the room code
3. Enter a display name
4. Join the classroom
5. Wait for voting to open
6. Submit a score

This keeps the joining process fast enough for a classroom environment.

---

## Real-Time Scoring

Participants score presentations on a scale of:

```text
1 ───────────────────── 10
Low                    High
```

Votes are stored in the database and synchronized through Supabase's realtime infrastructure.

The host can see the voting state update without manually refreshing the page.

---

## Vote Locking

The host controls when voting ends.

Once voting is locked:

* New votes are prevented
* The current results are finalized
* The leaderboard can be calculated
* Participants cannot continue modifying the current voting round

This separates the **voting phase** from the **results phase**.

---

# Realtime Participant Presence

One of the important engineering aspects of LiveVote is handling participants who join or leave while a room is already active.

The application uses realtime presence/state mechanisms so the host can keep track of the current participant roster.

The system is designed to handle:

```text
Participant joins
      ↓
Roster updates
      ↓
Participant disconnects
      ↓
Presence changes
      ↓
Roster recalculates
      ↓
Host receives updated state
```

This is particularly important because the number of eligible voters affects the interpretation of vote progress.

---

# Dynamic Leaderboard

After voting is completed, LiveVote calculates the presentation results and displays them through a leaderboard.

The interface supports different ordering strategies, including:

* Leaderboard ranking
* Presentation order
* Alphabetical order

This allows the host to switch between **result-oriented** and **classroom-oriented** views.

---

# Podium Visualization

The top three presenters receive a dedicated podium-style visualization.

```text
             🥇
          1st Place

     🥈              🥉
  2nd Place        3rd Place
```

The podium interface provides a more visual way to present final results to the class instead of displaying only a traditional table.

---

# Excel Export

LiveVote includes Excel export functionality for preserving evaluation results.

Export options include:

### Full Class Report

Contains the complete evaluation data.

Useful for:

* Faculty records
* Class reports
* Post-event analysis

### Leaderboard Only

Exports the ranked results.

Useful for:

* Final result sheets
* Announcements
* Quick reference

### Presenter Scores

Exports the scoring information associated with presentations.

Useful for:

* Individual analysis
* Score breakdowns
* Evaluation records

---

# Technology Stack

## Frontend

| Technology        | Purpose                              |
| :---------------- | :----------------------------------- |
| **React**         | UI development                       |
| **TypeScript**    | Type-safe application development    |
| **Vite**          | Development server and build tooling |
| **Tailwind CSS**  | Responsive UI styling                |
| **Framer Motion** | UI animations and transitions        |

## Backend / Data

| Technology            | Purpose                       |
| :-------------------- | :---------------------------- |
| **Supabase**          | Backend platform              |
| **PostgreSQL**        | Persistent application data   |
| **Supabase Realtime** | Live state synchronization    |
| **Supabase Presence** | Participant presence tracking |

## Data Export

| Technology         | Purpose                   |
| :----------------- | :------------------------ |
| **SheetJS / XLSX** | Excel workbook generation |

---

# Architecture

LiveVote follows a frontend + Supabase architecture.

```text
┌──────────────────────────────────────────────┐
│                  React App                   │
│                                              │
│  Host UI                 Participant UI      │
│     │                         │              │
└─────┼─────────────────────────┼──────────────┘
      │                         │
      └─────────────┬───────────┘
                    │
                    ▼
             Supabase Client
                    │
       ┌────────────┼────────────┐
       │            │            │
       ▼            ▼            ▼
   Database      Realtime      Presence
       │            │            │
       └────────────┼────────────┘
                    │
                    ▼
             Application State
                    │
                    ▼
             Leaderboard / UI
```

---

# Application Flow

## 1. Room Creation

The host creates a new room.

The system generates a unique room identifier / join code that participants can use to enter the session.

---

## 2. Participant Registration

Participants enter:

```text
Room Code
Display Name
```

The application registers the participant with the current room.

---

## 3. Presenter Selection

The host manages the presentation sequence and identifies the presenter currently being evaluated.

---

## 4. Voting

The host opens voting.

Participants submit one score from:

```text
1 → 10
```

The application records the vote and updates the room state.

---

## 5. Vote Lock

The host closes the voting phase.

Once locked, the application moves from collection to result processing.

---

## 6. Results

The system calculates the relevant scoring data and updates the leaderboard.

The host can view:

* Rankings
* Presenter scores
* Vote counts
* Participant-related information
* Podium results

---

## 7. Export

The host can export the results to Excel for later use.

---

# Database Concept

The application uses Supabase as its backend platform.

At a conceptual level, the system manages entities such as:

```text
Room
 │
 ├── Participants
 │
 ├── Presenters
 │
 └── Votes
```

A simplified relationship looks like:

```text
ROOM
 │
 ├───────────────┐
 │               │
 ▼               ▼
PARTICIPANTS   PRESENTERS
 │               │
 │               │
 └───────┬───────┘
         │
         ▼
       VOTES
```

The actual database schema and Row Level Security policies should be configured according to the deployment environment.

---

# Realtime Architecture

Realtime functionality is one of the core engineering components of LiveVote.

Instead of relying exclusively on repeated page refreshes, the application uses Supabase realtime capabilities to synchronize relevant application state.

Conceptually:

```text
                    Supabase
                       │
            ┌──────────┴──────────┐
            │                     │
            ▼                     ▼
        Database              Presence
            │                     │
            ▼                     ▼
       Vote Changes         Join / Leave
            │                     │
            └──────────┬──────────┘
                       │
                       ▼
                Realtime Client
                       │
                       ▼
                 React State
                       │
                       ▼
                      UI
```

This architecture allows the host and participants to receive state changes without manually refreshing the application.

---

# Important Engineering Challenges

## 1. Keeping Participant Counts Accurate

A participant may close a browser tab, navigate away, lose connectivity, or disconnect unexpectedly.

Simply storing a participant in a database is not enough to determine whether they are currently active.

LiveVote therefore uses realtime presence/state handling to improve roster accuracy.

---

## 2. Synchronizing Voting State

The host and participants must agree on the current state of the voting process.

Important states include:

```text
WAITING
   ↓
PRESENTER_REVEALED
   ↓
VOTING_OPEN
   ↓
VOTING_LOCKED
   ↓
RESULTS
```

The UI needs to respond correctly when these states change.

---

## 3. Preventing Invalid Voting

The application needs to distinguish between:

* A participant who is eligible to vote
* A participant who has already voted
* A participant who joined after voting started
* A participant attempting to vote after locking
* A participant disconnecting during the session

These cases make realtime classroom applications more complex than a simple form submission system.

---

## 4. Live Leaderboard Updates

The leaderboard depends on the current set of valid votes.

When vote state changes, the relevant result information needs to be recalculated and reflected in the interface.

---

# User Roles

## Host

The host controls the session.

```text
Create Room
     ↓
Manage Presenters
     ↓
Reveal Presenter
     ↓
Open Voting
     ↓
Monitor Voting
     ↓
Lock Voting
     ↓
View Results
     ↓
Export Results
```

## Participant

Participants have a simplified workflow:

```text
Enter Room Code
      ↓
Enter Display Name
      ↓
Join Room
      ↓
Wait
      ↓
Presenter Revealed
      ↓
Voting Opens
      ↓
Submit Score
      ↓
Wait for Results
```

---

# Project Structure

A simplified project structure is:

```text
LiveVote/
│
├── public/
│
├── src/
│   ├── components/
│   ├── lib/
│   │   ├── supabase.ts
│   │   └── db.ts
│   │
│   ├── pages/
│   ├── types/
│   ├── App.tsx
│   └── main.tsx
│
├── .env
├── .env.example
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

> The exact structure may differ depending on the current version of the project.

---

# Getting Started

## Prerequisites

Make sure you have installed:

* Node.js
* npm
* A Supabase project
* Git

Check Node.js:

```bash
node --version
```

Check npm:

```bash
npm --version
```

---

# Installation

Clone the repository:

```bash
git clone YOUR_REPOSITORY_URL
```

Move into the project:

```bash
cd LiveVote
```

Install dependencies:

```bash
npm install
```

---

# Environment Variables

Create a `.env` file in the project root.

```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

If your project version still uses the legacy Supabase anonymous key, the application may use:

```env
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

The application should prioritize the publishable key where supported.

---

# Supabase Setup

Create a Supabase project and configure the database required by the application.

The project uses Supabase for:

* Database persistence
* Authentication-independent participant workflows
* Realtime updates
* Presence
* Room state
* Participant state
* Presenter state
* Voting data

Make sure the required database tables, policies and realtime configuration are enabled before running the application.

---

# Running Locally

Start the development server:

```bash
npm run dev
```

Vite will provide a local development URL, typically:

```text
http://localhost:5173
```

The exact port may differ depending on the project's Vite configuration.

---

# Production Build

Create a production build:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

---

# Deployment

LiveVote can be deployed using platforms that support Vite applications.

A typical deployment flow is:

```text
GitHub
   ↓
Vercel / Hosting Platform
   ↓
Build
   ↓
Environment Variables
   ↓
Production Application
   ↓
Supabase
```

When deploying, make sure the required `VITE_` environment variables are configured in the deployment platform.

---

# Security Considerations

LiveVote is designed around temporary classroom participation rather than traditional user accounts.

Important security considerations include:

* Supabase Row Level Security
* Vote validation
* Room access
* Participant identity handling
* Preventing unauthorized state changes
* Protecting server-side credentials
* Never exposing Supabase service-role keys in frontend code

Only public client-side Supabase credentials should be included in Vite environment variables.

Never expose:

```text
SUPABASE_SERVICE_ROLE_KEY
```

in client-side code.

---

# Design Principles

LiveVote follows several interface principles.

### Mobile First

Participants are likely to use phones while the host may use a laptop or desktop.

Therefore:

```text
Participant UI → Mobile First
Host UI        → Desktop Friendly
```

### Minimal Interaction

The participant workflow intentionally minimizes the number of actions required:

```text
Join → Wait → Score
```

### Clear State Communication

The interface should always communicate whether the user is:

```text
Waiting
Voting
Submitted
Locked
Results
```

### Visual Feedback

Animations and transitions are used to make changes in state easier to understand.

---

# Future Improvements

Potential future improvements include:

* Anonymous room analytics
* Multiple scoring criteria
* Weighted scoring
* Judge-specific scoring
* Configurable score ranges
* Presentation timers
* QR-code room joining
* Automatic presenter rotation
* Custom scoring formulas
* Advanced analytics
* PDF report generation
* CSV export
* Session history
* Teacher / administrator accounts
* Persistent class management
* Accessibility improvements

---

# What This Project Demonstrates

LiveVote demonstrates practical experience with:

* React application architecture
* TypeScript
* Vite
* Tailwind CSS
* Supabase
* PostgreSQL-backed applications
* Realtime data synchronization
* Presence systems
* Event-driven UI state
* Database integration
* Interactive dashboards
* Data visualization
* Excel generation
* Responsive UI development
* Animation
* Client-side application architecture

More importantly, the project explores the challenges of building an application where **multiple users interact with the same state simultaneously**.

---

# Engineering Highlights

```text
┌────────────────────────────────────────────┐
│                 LiveVote                   │
├────────────────────────────────────────────┤
│                                            │
│  ⚡ Realtime State Synchronization         │
│  👥 Participant Presence                   │
│  🗳️ Host-Controlled Voting                │
│  📊 Dynamic Leaderboards                   │
│  🏆 Podium Visualization                  │
│  📱 Mobile-First Participant UI            │
│  📑 Excel Reporting                       │
│  🎞️ Animated UI                           │
│  🗄️ Supabase Database                     │
│                                            │
└────────────────────────────────────────────┘
```

---

# Project Status

**Active / Development Project**

The application has been developed around the core classroom scoring workflow and continues to be refined around realtime synchronization, participant presence, reporting and user experience.

---

# Author

<div align="center">

### Vatsal Tank

Computer Engineering Student · Software Developer

<a href="https://github.com/vatsaltank28">
<img src="https://img.shields.io/badge/GitHub-vatsaltank28-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub"/>
</a>

<a href="https://www.linkedin.com/in/vatsal-tank-979a4328b/">
<img src="https://img.shields.io/badge/LinkedIn-Vatsal%20Tank-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn"/>
</a>

<a href="https://vatsaltank28.github.io/vatsal-portfolio/">
<img src="https://img.shields.io/badge/Portfolio-7C3AED?style=for-the-badge&logo=vercel&logoColor=white" alt="Portfolio"/>
</a>

</div>

---

<div align="center">

**Built to make classroom evaluation realtime, simple, and transparent.**

`React` · `TypeScript` · `Supabase` · `Realtime` · `Vite`

</div>
